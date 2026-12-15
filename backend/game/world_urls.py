import json
from copy import deepcopy

from django.http import Http404
from django.urls import path
from django.utils.timezone import now
from drf_spectacular.utils import OpenApiTypes, extend_schema
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.generics import GenericAPIView
from rest_framework.response import Response

from .api import find, member
from .world import apply, initial, price
from .world_map import Preview
from .world_packs import seed
from .world_models import World


class Command(serializers.Serializer):
    revision = serializers.IntegerField(min_value=0)
    action = serializers.ChoiceField(
        choices="pack add advance calendar deposit start pause resume cancel finish fail connect choose objective buy sell score roll attempt move repair impact".split()
    )
    kind = serializers.ChoiceField(
        choices="quest dialogue faction link weather travel shop recipe event random vehicle challenge form generator scene".split(),
        required=False,
    )
    name = serializers.CharField(max_length=90, required=False)
    secret = serializers.BooleanField(default=False)
    dynamic = serializers.BooleanField(default=False)
    hours = serializers.IntegerField(min_value=1, max_value=744, default=1)
    duration = serializers.IntegerField(min_value=0, max_value=1000000, default=0)
    repeat = serializers.IntegerField(min_value=0, max_value=1000000, default=0)
    quantity = serializers.IntegerField(min_value=1, max_value=10000, default=1)
    price = serializers.IntegerField(min_value=0, max_value=100000, default=0)
    reward = serializers.IntegerField(min_value=-100000, max_value=100000, default=0)
    index = serializers.IntegerField(min_value=0, max_value=2000, default=0)
    delta = serializers.IntegerField(min_value=-100, max_value=100, default=0)
    dayLength = serializers.IntegerField(min_value=1, max_value=100, default=24)
    monthLength = serializers.IntegerField(min_value=1, max_value=100, default=30)
    months = serializers.IntegerField(min_value=1, max_value=100, default=12)
    description = serializers.CharField(max_length=2000, allow_blank=True, default="")
    lines = serializers.CharField(max_length=1500, allow_blank=True, default="")

    def get_fields(self):
        fields = super().get_fields()
        for key in ("item", "id", "category", "target", "requires", "faction", "quest"):
            fields[key] = serializers.CharField(
                max_length=90, allow_blank=True, default=""
            )
        return fields

    def validate(self, data):
        if data["action"] == "add" and not data.get("kind"):
            raise serializers.ValidationError("Informe o módulo.")
        if data["action"] in ("add", "calendar") and not data.get("name"):
            raise serializers.ValidationError("Informe o nome.")
        return data


def serialize(state, revision, gm):
    result = deepcopy(state)
    for row in result["entries"]:
        if row["kind"] == "shop":
            row["cost"] = price(state, row)
    if not gm:
        result["history"] = []
        result["entries"] = [
            row
            for row in result["entries"]
            if not row["secret"] and row["kind"] != "scene"
        ]
    return Response({"revision": revision, **result})


class CampaignWorld(GenericAPIView):
    serializer_class = Command

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request, table_id):
        table = find("GameTable", table_id)
        if not member(request.user, table):
            raise Http404
        world = World.objects.filter(table=str(table_id)).first()
        return serialize(
            world.state if world else initial(),
            world.revision if world else 0,
            request.user.pk == table.owner_id,
        )

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def post(self, request, table_id):
        from .events import broadcast

        table = find("GameTable", table_id)
        if request.user.pk != table.owner_id:
            raise PermissionDenied
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        command = form.validated_data
        world, _ = World.objects.get_or_create(
            table=str(table_id), defaults={"state": initial()}
        )
        conflict = Response(
            {"detail": "O mundo mudou. Revise os dados e tente novamente."}, 409
        )
        if world.revision != command["revision"]:
            return conflict
        state = world.state
        if command["action"] == "pack":
            seed(state, table.data.get("genre"), Command)
        else:
            apply(state, command)
        if len(state["entries"]) > 500 or len(json.dumps(state).encode()) > 3000000:
            raise ValidationError("Limite de armazenamento do mundo atingido.")
        version = world.revision + 1
        if not World.objects.filter(pk=world.pk, revision=world.revision).update(
            revision=version, state=state, updated=now()
        ):
            return conflict
        broadcast(str(table_id), "world.updated", version=version)
        return serialize(state, version, True)


urlpatterns = [
    path("<uuid:table_id>/preview/", Preview.as_view()),
    path("<uuid:table_id>/", CampaignWorld.as_view()),
]
