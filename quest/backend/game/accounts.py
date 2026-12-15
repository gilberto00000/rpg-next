from io import BytesIO
from uuid import uuid4

from django.conf import settings
from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.middleware.csrf import get_token
from PIL import Image
from rest_framework import serializers
from rest_framework.authentication import SessionAuthentication
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.tokens import RefreshToken, TokenError


def identity(user):
    return dict(
        id=str(user.pk),
        full_name=user.first_name,
        email=user.email,
        avatar_url=user.profile.avatar_url,
        bio=user.profile.bio,
        mfa=bool(user.profile.mfa_secret),
        role="admin" if user.is_superuser else "user",
    )


class Credentials(serializers.Serializer):
    code = serializers.RegexField(r"^[0-9]{6}$", required=False)
    email = serializers.EmailField(max_length=150)
    password = serializers.CharField(
        max_length=256, trim_whitespace=False, write_only=True
    )
    full_name = serializers.CharField(max_length=150, required=False)


class EmptyBody(serializers.Serializer):
    pass


class Public(GenericAPIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    serializer_class = EmptyBody

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        SessionAuthentication().enforce_csrf(request)


class CSRF(Public):
    def get(self, request):
        return Response({"token": get_token(request)})


def issue(user, refresh=None):
    response = Response(identity(user))
    new = refresh is None
    if new:
        refresh = RefreshToken.for_user(user)
        refresh["version"] = user.profile.session_version
    for key, token in [
        ("access", refresh.access_token),
        ("refresh", refresh if new else None),
    ]:
        if token:
            response.set_cookie(
                key,
                str(token),
                max_age=int(token.lifetime.total_seconds()),
                httponly=True,
                secure=settings.CSRF_COOKIE_SECURE,
                samesite="Lax",
                path="/api/",
            )
    return response


class Login(Public):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "security"
    serializer_class = Credentials
    register = False

    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        email = data["email"].lower()
        password = data["password"]
        if self.register:
            if User.objects.filter(username=email).exists():
                raise serializers.ValidationError("E-mail já cadastrado.")
            user = User(
                username=email, email=email, first_name=data.get("full_name", "")
            )
            try:
                validate_password(password, user)
            except ValidationError as error:
                raise serializers.ValidationError(error.messages)
            user.set_password(password)
            user.save()
        else:
            user = authenticate(username=email, password=password)
            if user and user.profile.mfa_secret:
                from .security import check_code

                if not data.get("code"):
                    return Response({"mfa_required": True}, 202)
                check_code(user.profile, data["code"])
        return (
            issue(user) if user else Response({"detail": "Credenciais inválidas."}, 401)
        )


class Refresh(Public):
    logout = False

    def post(self, request):
        try:
            token = RefreshToken(request.COOKIES.get("refresh", ""))
            user = User.objects.get(pk=token["user_id"], is_active=True)
            if token["version"] == user.profile.session_version:
                if not self.logout:
                    return issue(user, token)
                user.profile.session_version += 1
                user.profile.save()
        except (TokenError, User.DoesNotExist, KeyError):
            pass
        response = Response({}, 200 if self.logout else 401)
        for name in ("access", "refresh"):
            response.delete_cookie(name, path="/api/")
        return response


class Personal(serializers.Serializer):
    full_name = serializers.CharField(max_length=150, allow_blank=True)
    bio = serializers.CharField(max_length=3000, allow_blank=True)
    avatar_url = serializers.CharField(max_length=2048, allow_blank=True)


class Me(GenericAPIView):
    serializer_class = Personal

    def get(self, request):
        return Response(identity(request.user))

    def patch(self, request):
        form = self.get_serializer(data=request.data, partial=True)
        form.is_valid(raise_exception=True)
        user = request.user
        for key, value in form.validated_data.items():
            if key == "full_name":
                user.first_name = value
            else:
                setattr(user.profile, key, value)
        user.save()
        user.profile.save()
        return self.get(request)


class UploadForm(serializers.Serializer):
    file = serializers.ImageField()


class Upload(GenericAPIView):
    serializer_class = UploadForm

    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        file = form.validated_data["file"]
        image = Image.open(file)
        if file.size > 8000000 or image.width * image.height > 20000000:
            raise serializers.ValidationError("Imagem muito grande.")
        stream = BytesIO()
        image.convert("RGBA").save(stream, format="WEBP")
        name = default_storage.save(f"{uuid4()}.webp", ContentFile(stream.getvalue()))
        return Response({"file_url": default_storage.url(name)})
