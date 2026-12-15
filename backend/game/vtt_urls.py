from uuid import uuid4
import wave
from time import time
from django.core.files.storage import default_storage
from django.http import FileResponse, Http404
from django.urls import path
from rest_framework.generics import GenericAPIView
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from drf_spectacular.utils import extend_schema, OpenApiTypes
from .api import find, member, Document
from .events import broadcast
from .locking import exclusive
from .models import Record


def load(uid, user, writing=False):
    table = find("GameTable", uid)
    if not member(user, table) or (writing and table.owner_id != user.pk):
        raise PermissionDenied
    return Record.objects.filter(kind="Soundscape", table=str(uid)).first() or Record(
        kind="Soundscape", table=str(uid), owner=user, data={"tracks": []}
    )


def state(row):
    return {"tracks": row.data["tracks"], "serverTime": time()}


class Audio(GenericAPIView):
    serializer_class = Document

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request, uid):
        return Response(state(load(uid, request.user)))

    @extend_schema(request=OpenApiTypes.OBJECT, responses=OpenApiTypes.OBJECT)
    def post(self, request, uid):
        with exclusive(uid):
            row = load(uid, request.user, True)
            tracks = row.data["tracks"]
            if "file" in request.FILES:
                file = request.FILES["file"]
                if file.size > 16 * 1024**2 or len(tracks) >= 60:
                    raise ValidationError("Limite de 16 MB ou 60 faixas.")
                try:
                    with wave.open(file, "rb") as wav:
                        if (
                            wav.getnchannels() > 2
                            or wav.getsampwidth() != 2
                            or not wav.getnframes()
                            or not 8000 <= wav.getframerate() <= 96000
                        ):
                            raise wave.Error
                        duration = wav.getnframes() / wav.getframerate()
                        if duration > 600:
                            raise wave.Error
                except (wave.Error, EOFError, ValueError, OverflowError):
                    raise ValidationError(
                        "Use WAV PCM 16 bits, mono ou estéreo, até 10 minutos."
                    )
                file.seek(0)
                key = uuid4().hex
                default_storage.save("sound/" + key + ".wav", file)
                tracks.append(
                    dict(
                        id=key,
                        name=file.name[:100],
                        playlist=str(request.data.get("playlist", "Ambiente"))[:48],
                        duration=duration,
                        playing=False,
                        offset=0,
                        loop=True,
                    )
                )
            else:
                track = next(
                    (t for t in tracks if t["id"] == request.data.get("id")), None
                )
                if not track:
                    raise Http404
                action = request.data.get("action")
                if action == "play":
                    track.update(playing=True, start=time())
                elif action == "pause" and track["playing"]:
                    track.update(
                        playing=False,
                        offset=(time() - track["start"] + track["offset"])
                        % track["duration"],
                    )
                elif action == "loop":
                    track["loop"] = not track["loop"]
                elif action == "stop":
                    track.update(playing=False, offset=0)
                else:
                    raise ValidationError("Ação inválida.")
            row._history_user = request.user
            row.save()
            broadcast(uid, "audio.updated")
            return Response(state(row))


class Stream(GenericAPIView):
    serializer_class = Document

    @extend_schema(responses=OpenApiTypes.BINARY)
    def get(self, request, uid, track):
        if not any(t["id"] == track for t in load(uid, request.user).data["tracks"]):
            raise Http404
        result = FileResponse(
            default_storage.open("sound/" + track + ".wav"), content_type="audio/wav"
        )
        result["Cache-Control"] = "private, no-store"
        return result


urlpatterns = [
    path("<uuid:uid>/audio/", Audio.as_view()),
    path("<uuid:uid>/audio/<str:track>/", Stream.as_view()),
]
