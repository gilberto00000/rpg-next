import base64
import hashlib
import secrets
import time

import pyotp
from bson import ObjectId
from cryptography.fernet import Fernet, InvalidToken
from django.conf import settings
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core import signing
from django.core.exceptions import ValidationError
from django.utils.crypto import salted_hmac
from django.utils.timezone import now
from rest_framework import serializers
from rest_framework.generics import GenericAPIView
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from .accounts import Public, issue, queue_confirmation
from .models import Profile
from .security_models import DeviceSession, SecurityEvent
from .tasks import security_alert, send_reset


def cipher():
    key = hashlib.sha256(("mfa:" + settings.SECRET_KEY).encode()).digest()
    return Fernet(base64.urlsafe_b64encode(key))


def digest(code):
    return salted_hmac("recovery-code", code.lower(), algorithm="sha256").hexdigest()


def check_code(profile, code):
    if len(code) == 16:
        hashed = digest(code)
        if hashed not in profile.recovery:
            raise serializers.ValidationError("Código inválido.")
        remaining = [item for item in profile.recovery if item != hashed]
        if not Profile.objects.filter(
            pk=profile.pk, recovery_version=profile.recovery_version
        ).update(recovery=remaining, recovery_version=profile.recovery_version + 1):
            raise serializers.ValidationError("Código já utilizado.")
        profile.recovery = remaining
        profile.recovery_version += 1
        SecurityEvent.objects.create(
            user=profile.user, action="Código de recuperação utilizado"
        )
        security_alert.delay(str(profile.user.pk))
        return
    step = int(time.time()) // 30
    secret = cipher().decrypt(profile.mfa_secret.encode()).decode()
    if not pyotp.TOTP(secret).verify(code):
        raise serializers.ValidationError("Código inválido ou expirado.")
    if (
        not type(profile)
        .objects.filter(pk=profile.pk, last_step__lt=step)
        .update(last_step=step)
    ):
        raise serializers.ValidationError("Aguarde o próximo código.")
    profile.last_step = step


class MFAForm(serializers.Serializer):
    action = serializers.ChoiceField(
        choices=["start", "confirm", "disable", "regenerate"]
    )
    password = serializers.CharField(
        max_length=256, trim_whitespace=False, write_only=True
    )
    code = serializers.RegexField(r"^[0-9]{6}$", required=False)
    challenge = serializers.CharField(max_length=512, required=False)


class MFA(GenericAPIView):
    serializer_class = MFAForm
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "security"

    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        user = request.user
        profile = user.profile
        if not user.check_password(data["password"]):
            raise serializers.ValidationError("Senha incorreta.")
        action = data["action"]
        code = data.get("code", "")
        if profile.mfa_secret:
            if action not in ("disable", "regenerate"):
                raise serializers.ValidationError("Segundo fator já ativo.")
            check_code(profile, code)
            if action == "disable":
                profile.mfa_secret = ""
                profile.last_step = 0
        elif action == "start":
            secret = pyotp.random_base32()
            payload = f"{user.pk}:{profile.session_version}:{secret}"
            return Response(
                {
                    "secret": secret,
                    "challenge": cipher().encrypt(payload.encode()).decode(),
                }
            )
        elif action == "confirm":
            try:
                uid, version, secret = (
                    cipher()
                    .decrypt(data.get("challenge", "").encode(), ttl=300)
                    .decode()
                    .split(":")
                )
            except InvalidToken:
                raise serializers.ValidationError("Configuração expirada.")
            if (
                uid != str(user.pk)
                or version != str(profile.session_version)
                or not pyotp.TOTP(secret).verify(code)
            ):
                raise serializers.ValidationError("Código inválido.")
            profile.mfa_secret = cipher().encrypt(secret.encode()).decode()
            profile.last_step = int(time.time()) // 30
        else:
            raise serializers.ValidationError("Segundo fator inativo.")
        codes = [secrets.token_hex(8) for _ in range(8)] if profile.mfa_secret else []
        profile.recovery = [digest(code) for code in codes]
        profile.recovery_version += 1
        profile.session_version += 1
        fields = [
            "mfa_secret",
            "last_step",
            "session_version",
            "recovery",
            "recovery_version",
        ]
        if not Profile.objects.filter(
            pk=profile.pk,
            session_version=profile.session_version - 1,
            recovery_version=profile.recovery_version - 1,
        ).update(**{f: getattr(profile, f) for f in fields}):
            raise serializers.ValidationError("Configuração alterada. Entre novamente.")
        SecurityEvent.objects.create(
            user=user,
            action="Códigos de recuperação gerados" if codes else "MFA desativado",
        )
        result = issue(user, request)
        result.data["recovery_codes"] = codes
        result["Cache-Control"] = "no-store"
        return result


class EmailForm(serializers.Serializer):
    email = serializers.EmailField(max_length=150)


class Forgot(Public):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "recovery"
    serializer_class = EmailForm

    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        send_reset.delay(form.validated_data["email"].lower())
        return Response(
            {"detail": "Se a conta existir, você receberá um link por e-mail."}
        )


class ResetForm(serializers.Serializer):
    uid = serializers.CharField(max_length=24)
    token = serializers.CharField(max_length=128)
    password = serializers.CharField(
        max_length=256, trim_whitespace=False, write_only=True
    )


class Reset(Public):
    serializer_class = ResetForm
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "security"

    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        uid = data["uid"]
        user = (
            User.objects.filter(pk=uid, is_active=True).first()
            if ObjectId.is_valid(uid)
            else None
        )
        if not user or not default_token_generator.check_token(user, data["token"]):
            raise serializers.ValidationError("Link inválido ou expirado.")
        try:
            validate_password(data["password"], user)
        except ValidationError as exc:
            raise serializers.ValidationError(exc.messages)
        previous = user.password
        user.set_password(data["password"])
        if not User.objects.filter(pk=user.pk, password=previous).update(
            password=user.password
        ):
            raise serializers.ValidationError("Link inválido ou expirado.")
        SecurityEvent.objects.create(user=user, action="Senha redefinida")
        profile = user.profile
        profile.session_version += 1
        profile.save(update_fields=["session_version"])
        return Response({"detail": "Senha alterada. Entre com a nova senha."})


class Resend(Forgot):
    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        user = User.objects.filter(
            username=form.validated_data["email"].lower(), is_active=True
        ).first()
        if user and not user.profile.confirmed:
            queue_confirmation(user)
        return Response(
            {
                "confirmation_required": True,
                "detail": "Se houver um cadastro pendente, enviaremos um novo link.",
            },
            202,
        )


class ConfirmForm(serializers.Serializer):
    token = serializers.CharField(max_length=1024)


class Confirm(Public):
    serializer_class = ConfirmForm
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "security"

    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        invalid = serializers.ValidationError(
            "Link inválido ou expirado. Solicite outro."
        )
        try:
            uid, nonce, email = signing.loads(
                form.validated_data["token"], salt="email-confirmation", max_age=3600
            )
        except signing.BadSignature:
            raise invalid
        user = User.objects.filter(pk=uid, email=email, is_active=True).first()
        if not user or not Profile.objects.filter(
            user=user, confirmed=False, confirmation=nonce
        ).update(confirmed=True, confirmation=""):
            raise invalid
        SecurityEvent.objects.create(user=user, action="E-mail confirmado")
        return Response({"detail": "E-mail confirmado. Entre com sua senha."})


class RevokeForm(serializers.Serializer):
    sid = serializers.UUIDField(required=False)
    others = serializers.BooleanField(default=False)


class Sessions(GenericAPIView):
    serializer_class = RevokeForm

    def active(self, request):
        return DeviceSession.objects.filter(
            user=request.user,
            version=request.auth["version"],
            expires__gt=now(),
            revoked=False,
        )

    def get(self, request):
        return Response(
            dict(
                sessions=[
                    dict(
                        sid=str(row.sid),
                        browser=row.browser,
                        created=row.created,
                        active_at=row.active_at,
                        current=str(row.sid) == request.auth["sid"],
                    )
                    for row in self.active(request).order_by("-active_at")
                ],
                events=list(
                    SecurityEvent.objects.filter(user=request.user)
                    .order_by("-created")
                    .values("action", "created")[:25]
                ),
            )
        )

    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        rows = self.active(request)
        if data.get("others"):
            rows = rows.exclude(sid=request.auth["sid"])
        elif data.get("sid"):
            rows = rows.filter(sid=data["sid"])
        else:
            raise serializers.ValidationError("Informe a sessão.")
        count = rows.update(revoked=True)
        SecurityEvent.objects.create(
            user=request.user, action=f"Sessões revogadas: {count}"
        )
        return Response({"revoked": count})
