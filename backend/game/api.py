import json
from uuid import UUID
from django.db import DatabaseError
from .events import changed
from .locking import Conflict,exclusive
from .policy import writable,KINDS,PLAYER_CREATE

from django.conf import settings
from django.http import Http404
from drf_spectacular.utils import OpenApiParameter, OpenApiTypes, extend_schema
from jsonschema import Draft7Validator
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.generics import GenericAPIView
from rest_framework.response import Response

from . import maps, automations
from django.utils.timezone import now
from .models import Record

schemas = {
    p.stem: json.loads(p.read_text())["properties"]
    for p in (settings.BASE_DIR.parent / "base44/entities").glob("*.jsonc")
    if p.stem in KINDS
}
independent = {"GameSystem", "GameTable", "ContentItem"}


def live(kind):
    if kind not in schemas:
        raise Http404
    return Record.objects.filter(kind=kind, deleted=False)


def find(kind, uid):
    try:
        return live(kind).get(uid=UUID(str(uid)))
    except (ValueError, Record.DoesNotExist):
        raise Http404


def member(user, table):
    return table.owner_id == user.pk or str(user.pk) in table.data.get("members", [])


def allowed(user, row, tables, write=False):
    if user.is_superuser:
        return True
    own = row.owner_id == user.pk
    if row.kind == "GameTable":
        return own if write else member(user, row)
    if row.kind in independent:
        return own or (
            not write and row.kind == "GameSystem" and row.data.get("scope") == "global"
        )
    table = tables.get(row.table)
    if not table or not member(user, table):
        return False
    if row.kind=="DiceRoll" and row.data.get("visibility")=="private":
        return own and not write
    if user.pk == table.owner_id:
        return True
    if row.kind == "Character":
        return own
    if write:
        return False
    if row.kind == "DiceRoll":
        return own or row.data.get("visibility") == "public"
    if row.kind in ("JournalEntry", "NarrativeState"):
        return row.data.get("visibility") == "players"
    return row.kind in ("GameSession", "Combat")


def save(row, data, user):
    if not isinstance(data, dict):
        raise ValidationError("Objeto esperado.")
    schema = schemas[row.kind]
    if row._state.adding:
        row.data = {k: v["default"] for k, v in schema.items() if "default" in v}
        if "archived" in schema:
            row.data.setdefault("archived", False)
    for key, value in data.items():
        if key in schema:
            row.data[key] = value
    errors = Draft7Validator({"type": "object", "properties": schema}).iter_errors(
        row.data
    )
    error = next(errors, None)
    if error:
        raise ValidationError({".".join(map(str, error.path)): "Formato inválido."})
    if row.kind == "GameTable":
        members = row.data.get("members", [])
        if not isinstance(members, list) or not all(
            isinstance(x, str) for x in members
        ):
            raise ValidationError("Participantes inválidos.")
    row._history_user=user
    adding=row._state.adding
    old={}
    if not adding:
        old=Record.objects.filter(pk=row.pk).values_list("data",flat=True).first() or {}
        row._expected=row.version
    row.version+=1
    try:row.save(force_update=not adding)
    except DatabaseError as exc:
        if not adding and not Record.objects.filter(pk=row.pk,version=row._expected).exists():raise Conflict() from exc
        raise
    changed(row,old,user)
    return row.export()


class Document(serializers.Serializer):
    def to_internal_value(self, data):
        return serializers.DictField().run_validation(data)


class Records(GenericAPIView):
    serializer_class = Document

    def tables(self):
        return {
            str(t.uid): t
            for t in live("GameTable")
            if member(self.request.user, t) or self.request.user.is_superuser
        }

    @extend_schema(
        operation_id="list_records",
        parameters=[
            OpenApiParameter("kind", str, OpenApiParameter.PATH, enum=sorted(schemas)),
            OpenApiParameter(
                "filter", str, description='JSON, por exemplo {"table_id":"uuid"}'
            ),
            OpenApiParameter("sort", str),
            OpenApiParameter("limit", int),
        ],
        responses=OpenApiTypes.ANY,
    )
    def get(self, request, kind, uid=None):
        tables = self.tables()
        if uid:
            row = find(kind, uid)
            if not allowed(request.user, row, tables):
                raise Http404
            return Response(row.export())
        params = request.query_params
        try:
            fields = json.loads(params.get("filter", "{}"))
            limit = max(1, min(500, int(params.get("limit", 100))))
        except ValueError:
            raise ValidationError("Consulta inválida.")
        if not isinstance(fields, dict):
            raise ValidationError("Filtro inválido.")
        rows = live(kind)
        if kind not in independent and not request.user.is_superuser:
            rows=rows.filter(table__in=list(tables))
        if fields.get("table_id") and kind not in independent:
            rows = rows.filter(table=str(fields["table_id"]))
        sort = params.get("sort", "-created_date")
        order = "updated" if "updated" in sort else "created"
        result = []
        for row in rows.order_by(("-" if sort.startswith("-") else "") + order):
            if allowed(request.user, row, tables) and all(
                row.data.get(k) == v for k, v in fields.items()
            ):
                result.append(row.export())
                if len(result) >= limit and sort != "-priority":
                    break
        if sort == "-priority":
            result.sort(key=lambda x: x.get("priority") or 0, reverse=True)
        return Response(result[:limit])

    @extend_schema(
        request=OpenApiTypes.OBJECT,
        responses={201: OpenApiTypes.OBJECT},
        parameters=[
            OpenApiParameter("kind", str, OpenApiParameter.PATH, enum=sorted(schemas))
        ],
    )
    def post(self, request, kind):
        live(kind)
        data = Document(data=request.data)
        data.is_valid(raise_exception=True)
        values = data.validated_data
        user = request.user
        row = Record(owner=user, kind=kind)
        table=None
        if kind not in independent:
            table = find("GameTable", values.get("table_id"))
            if not member(user, table) or (
                user.pk != table.owner_id
                and kind not in PLAYER_CREATE
            ):
                raise PermissionDenied
            if (
                kind == "Character"
                and values.get("status") == "approved"
                and user.pk != table.owner_id
            ):
                raise PermissionDenied
            row.table = str(table.uid)
        values=writable(row,values,user,table,True)
        if table:
            values.update(table_id=row.table,gm_id=str(table.owner_id),member_ids=table.data.get("members",[]))
        if kind=="DiceRoll":
            from .rolling import official
            values.update(official(values,user))
        if (
            kind == "GameSystem"
            and values.get("scope") == "global"
            and not user.has_perm("game.publish_system")
        ):
            raise PermissionDenied
        return Response(save(row, values, user), 201)


class Detail(Records):
    @extend_schema(operation_id="record_detail", responses=OpenApiTypes.OBJECT)
    def get(self, request, kind, uid):
        return super().get(request, kind, uid)

    post = None
    http_method_names = ["get", "patch", "delete", "options", "head"]

    @extend_schema(request=OpenApiTypes.OBJECT, responses=OpenApiTypes.OBJECT)
    def patch(self,request,kind,uid):
        return self._write(request,kind,uid,False)

    def delete(self,request,kind,uid):
        return self._write(request,kind,uid,True)

    def _write(self,request,kind,uid,deleting):
        current=find(kind,uid)
        with exclusive(current.table or uid):
            return self._locked(request,kind,uid,deleting)

    def _locked(self,request,kind,uid,deleting):
        row = find(kind, uid)
        if not allowed(request.user, row, self.tables(), True):
            raise PermissionDenied
        expected=request.headers.get("If-Match")
        if expected and expected.strip('"')!=str(row.version):raise Conflict()
        if kind=="DiceRoll" and not deleting:raise PermissionDenied
        if deleting:
            if row.data.get("pending_transfer"):raise Conflict()
            row.deleted=True
            save(row,{},request.user)
            return Response({})
        values=writable(row,request.data,request.user,self.tables().get(row.table),False)
        if (
            kind == "GameSystem"
            and values.get("scope") == "global"
            and not request.user.has_perm("game.publish_system")
        ):
            raise PermissionDenied
        return Response(save(row, values, request.user))

class Action(GenericAPIView):
    serializer_class = Document

    @extend_schema(request=OpenApiTypes.OBJECT, responses=OpenApiTypes.OBJECT)
    def post(self, request, action):
        if action not in (
            "joinTableByCode","useMapObject","detectTrap","disarmTrap","triggerTrap","tickTerrain","recoverTransfer",
            "moveMapToken",
            "getTableMap",
            "toggleMapDoor",
            "travelThroughConnection",
            "runTableAutomations",
        ):
            raise Http404
        data = request.data
        if not isinstance(data, dict):
            raise ValidationError()
        if action == "joinTableByCode":
            code = str(data.get("code", "")).strip().upper()
            table = (
                live("GameTable").filter(data__invite_code=code).first()
                if 3 <= len(code) <= 24
                else None
            )
            if not table:
                return Response(dict(ok=False, error="Código de convite inválido."))
        else:
            table = find("GameTable", data.get("tableId"))
            if not member(request.user, table):
                raise PermissionDenied
        with exclusive(table.uid):
            table=find("GameTable",table.uid)
            if action!="joinTableByCode" and not member(request.user,table):raise PermissionDenied
            if action=="joinTableByCode" and table.data.get("invite_code")!=code:raise PermissionDenied
            return self.execute(request.user,table,data,action)

    def execute(self,user,table,data,action):
        uid = str(user.pk)
        tid = str(table.uid)
        if action == "joinTableByCode":
            already = member(user, table)
            if not already:
                table.data.setdefault("members", []).append(uid)
                table.data.setdefault("member_info", []).append(
                    dict(
                        user_id=uid,
                        name=user.first_name or user.email,
                        email=user.email,
                        role="player",
                    )
                )
                save(table, {}, user)
                for row in Record.objects.filter(table=tid, deleted=False):
                    if "member_ids" in schemas.get(row.kind,{}):
                        save(row, {"member_ids": table.data["members"]}, user)
            return Response(
                dict(ok=True, tableId=tid, name=table.data.get("name"), already=already)
            )
        for key in (
            "characterId",
            "mapId",
            "tokenId",
            "connectionId",
            "wallId",
            "onlyId",
        ):
            if key in data and not isinstance(data[key], str):
                raise ValidationError("Identificador inválido.")

        def records(kind):
            return {
                str(r.uid): r for r in live(kind).filter(table=tid).order_by("created")
            }

        def journal(author, title, body):
            row = Record(kind="JournalEntry", owner=user, table=tid)
            save(
                row,
                dict(
                    table_id=tid,
                    gm_id=str(table.owner_id),
                    member_ids=table.data.get("members", []),
                    title=title,
                    body=body,
                    kind="event",
                    visibility="players",
                    author_name=author,
                    occurred_at=now().isoformat(),
                ),
                user,
            )

        if action == "runTableAutomations":
            return Response(automations.run(table, user, data, records, save, journal))
        characters = records("Character") if action not in ("getTableMap","toggleMapDoor") else {}
        return Response(
            maps.interact(
                action,
                table,
                user,
                data,
                records("BattleMap"),
                characters,
                save,
                journal,
            )
        )
