import os
from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE","config.settings")
http=get_asgi_application()
from channels.routing import ProtocolTypeRouter, URLRouter
from channels.security.websocket import OriginValidator
from channels.sessions import CookieMiddleware
from django.conf import settings
from django.urls import re_path
from game.consumers import Campaign

application=ProtocolTypeRouter({
 "http":http,
 "websocket":OriginValidator(CookieMiddleware(URLRouter([
   re_path(r"^api/ws/(?P<table>me|[a-f0-9-]{36})/?$", Campaign.as_asgi())
 ])),settings.CORS_ALLOWED_ORIGINS)
})
