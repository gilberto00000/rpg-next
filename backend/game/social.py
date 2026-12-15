"""Social sign-in for explicitly linked local accounts. No email-based linking."""

import base64
import hashlib
import json
import secrets
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from cryptography.fernet import InvalidToken
from django.conf import settings
from django.db import IntegrityError
from django.http import Http404
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from .accounts import Public, issue
from .authentication import access_user
from .security import check_code, cipher
from .security_models import LinkedAccount, SecurityEvent

PROVIDERS = {
    "google": (
        "https://accounts.google.com/o/oauth2/v2/auth",
        "https://oauth2.googleapis.com/token",
        "https://openidconnect.googleapis.com/v1/userinfo",
        "openid email",
    ),
    "discord": (
        "https://discord.com/oauth2/authorize",
        "https://discord.com/api/oauth2/token",
        "https://discord.com/api/users/@me",
        "identify email",
    ),
}


def providers():
    return {
        name: (
            getattr(settings, name.upper() + "_CLIENT_ID"),
            getattr(settings, name.upper() + "_CLIENT_SECRET"),
        )
        for name in PROVIDERS
        if all(
            getattr(settings, name.upper() + "_" + key, "")
            for key in ("CLIENT_ID", "CLIENT_SECRET")
        )
    }


def stage(data, **body):
    response = Response(body)
    response.set_cookie(
        "oauth",
        cipher().encrypt(json.dumps(data).encode()).decode(),
        max_age=300,
        path="/api/oauth/",
        httponly=True,
        samesite="Lax",
        secure=settings.CSRF_COOKIE_SECURE,
    )
    return response


class OAuthForm(serializers.Serializer):
    provider = serializers.ChoiceField(choices=list(PROVIDERS))
    action = serializers.ChoiceField(
        choices=["login", "link", "unlink", "callback", "verify"]
    )
    password = serializers.CharField(
        required=False, write_only=True, trim_whitespace=False, max_length=256
    )
    code = serializers.CharField(required=False, max_length=2048)
    state = serializers.CharField(required=False, max_length=128)


class OAuth(Public):
    serializer_class = OAuthForm
    throttle_scope = "security"
    throttle_classes = [ScopedRateThrottle]

    def get(self, request):
        return Response({"providers": list(providers())})

    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        name = data["provider"]
        action = data["action"]
        if name not in providers():
            raise Http404
        client, secret = providers()[name]
        start, exchange, info, scope = PROVIDERS[name]
        uri = settings.PUBLIC_URL + "/oauth/" + name
        code = data.get("code", "")
        invalid = serializers.ValidationError(
            "Autorização inválida ou expirada. Entre por e-mail e verifique os vínculos."
        )
        if action in ("login", "link", "unlink"):
            sid = None
            if action != "login":
                user, access = access_user(request.COOKIES.get("access", ""))
                if not user.check_password(data.get("password", "")):
                    raise invalid
                if user.profile.mfa_secret:
                    check_code(user.profile, code)
                sid = access["sid"]
                if action == "unlink":
                    LinkedAccount.objects.filter(user=user, provider=name).delete()
                    SecurityEvent.objects.create(
                        user=user, action=f"{name} desvinculado"
                    )
                    return Response({"done": True})
            verifier = secrets.token_urlsafe(48)
            state = secrets.token_urlsafe(32)
            challenge = (
                base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest())
                .decode()
                .rstrip("=")
            )
            url = (
                start
                + "?"
                + urlencode(
                    dict(
                        client_id=client,
                        response_type="code",
                        scope=scope,
                        redirect_uri=uri,
                        state=state,
                        code_challenge=challenge,
                        code_challenge_method="S256",
                    )
                )
            )
            return stage(
                dict(provider=name, sid=sid, state=state, verifier=verifier), url=url
            )
        try:
            pending = json.loads(
                cipher().decrypt(request.COOKIES.get("oauth", "").encode(), ttl=300)
            )
        except InvalidToken:
            raise invalid
        if pending["provider"] != name:
            raise invalid
        if action == "callback":
            if not pending.get("state") or not secrets.compare_digest(
                pending["state"], data.get("state", "")
            ):
                raise invalid
            payload = urlencode(
                dict(
                    client_id=client,
                    client_secret=secret,
                    code_verifier=pending["verifier"],
                    grant_type="authorization_code",
                    code=code,
                    redirect_uri=uri,
                )
            ).encode()
            try:
                with urlopen(exchange, data=payload, timeout=6) as resp:
                    token = json.load(resp)["access_token"]
                with urlopen(
                    Request(info, headers={"Authorization": "Bearer " + token}),
                    timeout=6,
                ) as resp:
                    profile = json.load(resp)
                subject = name + ":" + str(profile["sub" if name == "google" else "id"])
            except (OSError, ValueError, KeyError, TypeError):
                raise invalid
            if pending["sid"]:
                user, access = access_user(request.COOKIES.get("access", ""))
                if access["sid"] != pending["sid"]:
                    raise invalid
                if (
                    LinkedAccount.objects.filter(subject=subject).exists()
                    or LinkedAccount.objects.filter(user=user, provider=name).exists()
                ):
                    raise invalid
                try:
                    LinkedAccount.objects.create(
                        user=user, provider=name, subject=subject
                    )
                except IntegrityError:
                    raise invalid
                SecurityEvent.objects.create(user=user, action=f"{name} vinculado")
                result = Response({"linked": True})
            else:
                account = LinkedAccount.objects.filter(subject=subject).first()
                if (
                    not account
                    or not account.user.is_active
                    or not account.user.profile.confirmed
                ):
                    raise invalid
                if account.user.profile.mfa_secret:
                    return stage(
                        dict(
                            provider=name,
                            subject=subject,
                            version=account.user.profile.session_version,
                        ),
                        mfa_required=True,
                    )
                result = issue(account.user, request)
        else:
            account = LinkedAccount.objects.filter(
                subject=pending.get("subject", "")
            ).first()
            if (
                not account
                or not account.user.is_active
                or not account.user.profile.confirmed
                or pending["version"] != account.user.profile.session_version
            ):
                raise invalid
            check_code(account.user.profile, code)
            result = issue(account.user, request)
        result.delete_cookie("oauth", path="/api/oauth/")
        return result
