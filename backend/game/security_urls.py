from django.urls import path

from .operations import File, Files, Operations, Status
from .security import Confirm, Resend, Sessions
from .social import OAuth

urlpatterns = [
    path("files/", Files.as_view()),
    path("files/<uuid:uid>/", File.as_view()),
    path("status/", Status.as_view()),
    path("operations/", Operations.as_view()),
    path("oauth/", OAuth.as_view()),
    path("confirm-email/", Confirm.as_view()),
    path("resend-confirmation/", Resend.as_view()),
    path("sessions/", Sessions.as_view()),
]
