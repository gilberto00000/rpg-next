from datetime import timedelta

from django.utils.timezone import now
from drf_spectacular.extensions import OpenApiAuthenticationExtension
from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication

from .security_models import DeviceSession


def validate_session(user, token):
    if (
        not user.profile.confirmed
        or token.get("version") != user.profile.session_version
        or not token.get("sid")
    ):
        raise AuthenticationFailed("Sessão inválida.")
    rows = DeviceSession.objects.filter(
        user=user,
        sid=token["sid"],
        revoked=False,
        expires__gt=now(),
        version=token["version"],
    )
    if not rows.exists():
        raise AuthenticationFailed("Sessão encerrada.")
    rows.filter(active_at__lt=now() - timedelta(minutes=2)).update(active_at=now())
    return rows


def access_user(raw):
    auth = JWTAuthentication()
    token = auth.get_validated_token(raw)
    user = auth.get_user(token)
    validate_session(user, token)
    return user, token


class CookieJWT(JWTAuthentication):
    def authenticate(self, request):
        SessionAuthentication().enforce_csrf(request)
        raw = request.COOKIES.get("access")
        return access_user(raw) if raw else None


class CookieSchema(OpenApiAuthenticationExtension):
    target_class = CookieJWT
    name = "cookieJWT"

    def get_security_definition(self, auto_schema):
        return {"type": "apiKey", "in": "cookie", "name": "access"}
