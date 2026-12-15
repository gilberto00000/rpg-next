import base64
import hashlib
import time
from bson import ObjectId
import pyotp
from cryptography.fernet import Fernet, InvalidToken
from django.conf import settings
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError
from rest_framework import serializers
from rest_framework.generics import GenericAPIView
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from .accounts import Public, issue
from .tasks import send_reset


def cipher():
    key = hashlib.sha256(("mfa:" + settings.SECRET_KEY).encode()).digest()
    return Fernet(base64.urlsafe_b64encode(key))


def check_code(profile, code):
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
    action = serializers.ChoiceField(choices=["start", "confirm", "disable"])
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
            if action != "disable":
                raise serializers.ValidationError("Segundo fator já ativo.")
            check_code(profile, code)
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
        profile.session_version += 1
        profile.save()
        return issue(user)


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
        user.set_password(data["password"])
        user.save(update_fields=["password"])
        profile = user.profile
        profile.session_version += 1
        profile.save(update_fields=["session_version"])
        return Response({"detail": "Senha alterada. Entre com a nova senha."})
