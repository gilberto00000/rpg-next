from game.communication import Chat,EditChat,Notices
from game.security import Forgot, Reset, MFA
from django.conf import settings
from django.urls import path, include
from game.operations import public_media
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from game.accounts import CSRF, Login, Me, Refresh, Upload

urlpatterns = [
    path("api/chat/<uuid:table_id>/", Chat.as_view()),
    path("api/chat/<uuid:table_id>/<uuid:uid>/", EditChat.as_view()),
    path("api/notices/",Notices.as_view()),
    path("api/world/",include("game.world_urls")),
    path("api/",include("game.security_urls")),
    path("api/forgot-password/", Forgot.as_view()),
    path("api/reset-password/", Reset.as_view()),
    path("api/mfa/", MFA.as_view()),
    path("api/csrf/", CSRF.as_view()),
    path("api/login/", Login.as_view()),
    path("api/register/", Login.as_view(register=True)),
    path("api/refresh/", Refresh.as_view()),
    path("api/logout/", Refresh.as_view(logout=True)),
    path("api/me/", Me.as_view()),
    path("api/upload/", Upload.as_view()),
    path("media/<str:path>", public_media),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema")),
]

from game.api import Action, Detail, Records

urlpatterns += [
    path("api/records/<str:kind>/", Records.as_view()),
    path("api/records/<str:kind>/<uuid:uid>/", Detail.as_view()),
    path("api/actions/<str:action>/", Action.as_view()),
]

from django.urls import include
urlpatterns.append(path("api/vtt/",include("game.vtt_urls")))
