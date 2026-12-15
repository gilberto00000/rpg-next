import os
import re

from django.conf import settings
from django.contrib.auth.models import User
from django.core.files.storage import default_storage
from django.db import connection
from django.db.models import Sum
from django.http import FileResponse, Http404, HttpResponseRedirect
from django.shortcuts import get_object_or_404
from django.utils.timezone import now
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import BasePermission
from rest_framework.response import Response

from .accounts import EmptyBody, Public, Upload
from .backup import vault
from .models import Notice, Record
from .security_models import DeviceSession, ManagedFile, SecurityEvent
from .tasks import backup_database


def deliver(name):
    if not default_storage.exists(name):
        raise Http404
    if getattr(settings, "S3_PRIVATE", False):
        response = HttpResponseRedirect(default_storage.url(name, expire=90))
    else:
        response = FileResponse(default_storage.open(name), content_type="image/webp")
    response["Cache-Control"] = "private, no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response


def public_media(request, path):
    if not re.fullmatch(r"[0-9a-f-]{36}\.webp", path):
        raise Http404
    return deliver(path)


class Files(Upload):
    private = True

    def get(self, request):
        return Response(
            list(
                ManagedFile.objects.filter(user=request.user, private=True)
                .order_by("-created")
                .values("uid", "size", "created")[:100]
            )
        )


class File(GenericAPIView):
    serializer_class = EmptyBody

    @extend_schema(operation_id="private_file_download")
    def get(self, request, uid):
        row = get_object_or_404(ManagedFile, user=request.user, private=True, uid=uid)
        return deliver(row.name)

    def delete(self, request, uid):
        row = get_object_or_404(ManagedFile, user=request.user, private=True, uid=uid)
        default_storage.delete(row.name)
        row.delete()
        return Response({})


class Status(Public):
    def get(self, request):
        try:
            connection.database.command("ping")
            if os.getenv("REDIS_URL"):
                from redis import Redis

                with Redis.from_url(
                    settings.CELERY_BROKER_URL,
                    socket_connect_timeout=2,
                    socket_timeout=2,
                ) as client:
                    client.ping()
        except Exception:
            return Response({"available": False}, 503)
        return Response({"available": True})


class Staff(BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.is_staff


class OperationForm(serializers.Serializer):
    action = serializers.ChoiceField(
        choices=["backup", "revoke", "suspend", "activate", "notice"]
    )
    user = serializers.RegexField("^[a-f0-9]{24}$", required=False)
    text = serializers.CharField(max_length=180, required=False)


class Operations(GenericAPIView):
    permission_classes = [Staff]
    serializer_class = OperationForm

    def get(self, request):
        from redis import Redis

        db = Record.objects.filter(deleted=False)
        result = dict(
            users=User.objects.count(),
            active=User.objects.filter(is_active=True).count(),
            tables=db.filter(kind="GameTable").count(),
            sessions=db.filter(kind="GameSession").count(),
            files=ManagedFile.objects.count(),
            bytes=ManagedFile.objects.aggregate(total=Sum("size"))["total"] or 0,
            devices=DeviceSession.objects.filter(
                revoked=False, expires__gt=now()
            ).count(),
            notifications=Notice.objects.count(),
            admin=request.user.is_superuser,
        )
        if os.getenv("REDIS_URL"):
            with Redis.from_url(settings.CELERY_BROKER_URL) as client:
                result.update(queued=client.llen("celery"))
        if request.user.is_superuser or request.user.has_perm("auth.view_user"):
            result["accounts"] = [
                dict(id=str(u.pk), email=u.email, active=u.is_active, staff=u.is_staff)
                for u in User.objects.order_by("-date_joined")[:100]
            ]
        if request.user.is_superuser:
            result["events"] = list(
                SecurityEvent.objects.order_by("-created").values("action", "created")[
                    :30
                ]
            )
            result["backups"] = sorted(
                [p.name for p in vault().glob("*.quest")], reverse=True
            )[:10]
            result["backup_enabled"] = bool(os.getenv("BACKUP_KEY"))
        return Response(result)

    def post(self, request):
        from rest_framework.exceptions import PermissionDenied

        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        action = data["action"]
        actor = request.user
        if action == "backup":
            if not actor.is_superuser:
                raise PermissionDenied
            if not os.getenv("BACKUP_KEY"):
                raise serializers.ValidationError("Backup desabilitado.")
            backup_database.delay()
        else:
            if not actor.has_perm("auth.change_user"):
                raise PermissionDenied
            user = get_object_or_404(
                User, pk=data.get("user"), is_staff=False, is_superuser=False
            )
            if action == "notice":
                if not data.get("text"):
                    raise serializers.ValidationError("Mensagem vazia.")
                Notice.objects.create(
                    recipient=str(user.pk),
                    category="admin",
                    label=data["text"],
                    link="/settings",
                )
            else:
                if action != "revoke":
                    user.is_active = action == "activate"
                    user.save(update_fields=["is_active"])
                DeviceSession.objects.filter(user=user).update(revoked=True)
                SecurityEvent.objects.create(
                    user=user, action="Intervenção administrativa " + action
                )
        SecurityEvent.objects.create(
            user=actor, action=f"Admin {action} {data.get('user', '')}"
        )
        return Response({"done": True})
