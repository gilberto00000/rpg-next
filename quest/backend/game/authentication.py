from drf_spectacular.extensions import OpenApiAuthenticationExtension
from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication


class CookieJWT(JWTAuthentication):
    def authenticate(self, request):
        SessionAuthentication().enforce_csrf(request)
        raw = request.COOKIES.get("access")
        if not raw:
            return None
        token = self.get_validated_token(raw)
        user = self.get_user(token)
        if token.get("version") != user.profile.session_version:
            raise AuthenticationFailed()
        return user, token


class CookieSchema(OpenApiAuthenticationExtension):
    target_class = CookieJWT
    name = "cookieJWT"

    def get_security_definition(self, auto_schema):
        return {"type": "apiKey", "in": "cookie", "name": "access"}
