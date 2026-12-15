from uuid import UUID
from django.db import IntegrityError
from django.http import Http404
from django.utils.dateparse import parse_datetime
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied,ValidationError
from rest_framework.generics import GenericAPIView
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from drf_spectacular.utils import extend_schema,OpenApiTypes
from .api import find,member
from .events import notify,broadcast
from .models import Message,Notice,Preferences
from .locking import exclusive

CHANNELS=["geral","narrativa","fora","combate","mestre","privado"]
TYPES=["texto","imagem","dados","ficha","habilidade","item","condição","cenário","narrativa"]

class ChatLimit(UserRateThrottle):
    rate="90/min"

class ChatInput(serializers.Serializer):
    nonce=serializers.UUIDField()
    channel=serializers.CharField(max_length=60,default="geral")
    recipients=serializers.ListField(child=serializers.CharField(max_length=30),max_length=40,default=list)
    body=serializers.CharField(max_length=3000)
    kind=serializers.ChoiceField(choices=TYPES,default="texto")
    reply=serializers.UUIDField(required=False)
    mentions=serializers.ListField(child=serializers.CharField(max_length=30),max_length=40,default=list)

def visible(msg,uid):
    return not msg.deleted and (not msg.audience or uid in msg.audience)

def document(msg):
    return dict(id=str(msg.uid),sender=msg.sender,author=msg.author,channel=msg.channel,
        recipients=msg.audience,kind=msg.kind,body=msg.body,reply=msg.reply,pinned=msg.pinned,
        created=msg.created.isoformat(),updated=msg.updated.isoformat())

def emit(msg,verb):
    broadcast(msg.table,"chat."+verb,users=msg.audience or None,record=msg.uid,channel=msg.channel)

def access(user,table_id):
    table=find("GameTable",table_id)
    if not member(user,table):raise PermissionDenied
    return table

class Chat(GenericAPIView):
    serializer_class=ChatInput
    throttle_classes=[ChatLimit]
    def get(self,request,table_id):
        access(request.user,table_id)
        params=request.query_params
        uid=str(request.user.pk)
        rows=Message.objects.filter(table=str(table_id),deleted=False)
        if channel:=params.get("channel"): rows=rows.filter(channel=channel)
        if params.get("pinned")=="1":rows=rows.filter(pinned=True)
        if before:=params.get("before"):
            try:cursor=parse_datetime(before)
            except ValueError:cursor=None
            if not cursor:raise ValidationError("Data inválida.")
            rows=rows.filter(created__lt=cursor)
        term=params.get("q","")[:100].casefold()
        result=[]
        for row in rows.order_by("-created","-id"):
            if visible(row,uid) and term in row.body.casefold():
                result.append(document(row))
                if len(result)>=40:break
        return Response(result)

    def post(self,request,table_id):
        table=access(request.user,table_id)
        tid=str(table.uid)
        form=self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data=form.validated_data
        uid,gm=str(request.user.pk),str(table.owner_id)
        members={gm,*table.data.get("members",[])}
        channel=data["channel"]
        targets=set(data["recipients"])
        if not targets<=members:raise PermissionDenied
        if channel=="privado":
            if not targets-{uid}:raise ValidationError("Selecione ao menos um destinatário.")
            audience=sorted(targets|{uid})
        elif channel=="mestre":audience=sorted({gm,uid})
        elif channel not in CHANNELS and channel.startswith("#") and len(channel)>1:
            audience=sorted(targets|{uid}) if targets else []
        elif channel in CHANNELS:audience=[]
        else:raise ValidationError("Canal desconhecido.")
        if data["kind"]=="imagem" and not data["body"].startswith("/media/"):
            raise ValidationError("Use uma imagem enviada pela aplicação.")
        if data.get("reply"):
            parent=Message.objects.filter(table=tid,uid=data["reply"]).first()
            if not parent or not visible(parent,uid) or parent.channel!=channel or parent.audience!=audience:raise PermissionDenied
        nonce=f"{tid}:{uid}:{data['nonce']}"
        existing=Message.objects.filter(nonce=nonce).first()
        if existing:
            if existing.deleted:raise Http404
            return Response(document(existing))
        try:
            msg=Message.objects.create(nonce=nonce,table=tid,channel=channel,sender=uid,
                author=request.user.first_name or "Participante",audience=audience,body=data["body"],
                reply=str(data.get("reply","")),kind=data["kind"])
        except IntegrityError:
            existing=Message.objects.get(nonce=nonce)
            if existing.deleted:raise Http404
            return Response(document(existing))
        emit(msg,"message_created")
        mentions=set(data["mentions"]) & (set(audience) or members)
        for rid in (set(audience)|mentions)-{uid}:
            label="Você foi mencionado" if rid in mentions else "Mensagem privada"
            notify(rid,tid,"mention" if rid in mentions else "private",label+" na mesa "+table.data.get("name",""))
        return Response(document(msg),201)

class EditChat(GenericAPIView):
    serializer_class=ChatInput
    @extend_schema(request=OpenApiTypes.OBJECT,responses=OpenApiTypes.OBJECT)
    def patch(self,request,table_id,uid):
        table=access(request.user,table_id)
        with exclusive("msg:"+str(uid)):
            msg=Message.objects.filter(table=str(table_id),uid=uid).first()
            actor=str(request.user.pk)
            if not msg or not visible(msg,actor):raise Http404
            gm=table.owner_id==request.user.pk
            if not isinstance(request.data,dict):raise ValidationError()
            if set(request.data)=={"pinned"} and gm and isinstance(request.data["pinned"],bool):
                msg.pinned=request.data["pinned"]
            elif set(request.data)=={"body"} and actor==msg.sender and msg.kind=="texto":
                msg.body=serializers.CharField(max_length=3000).run_validation(request.data["body"])
            elif request.data=={"deleted":True} and (gm or actor==msg.sender):
                msg.deleted=True
                msg.body=""
            else:raise PermissionDenied
            msg.save()
            emit(msg,"message_updated")
            return Response({} if msg.deleted else document(msg))

class Notices(GenericAPIView):
    serializer_class=serializers.DictField
    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self,request):
        rows=Notice.objects.filter(recipient=str(request.user.pk))
        prefs=Preferences.objects.filter(user=request.user).first()
        return Response(dict(unread=rows.filter(read=False).count(),muted=prefs.muted if prefs else [],items=[
          dict(id=str(r.uid),category=r.category,label=r.label,read=r.read,link=r.link,created=r.created.isoformat())
          for r in rows.order_by("-created")[:100]]))
    @extend_schema(request=OpenApiTypes.OBJECT,responses=OpenApiTypes.OBJECT)
    def patch(self,request):
        rows=Notice.objects.filter(recipient=str(request.user.pk))
        data=request.data
        if not isinstance(data,dict):raise ValidationError()
        if "muted" in data:
            muted=serializers.ListField(child=serializers.CharField(max_length=35),max_length=30).run_validation(data["muted"])
            pref,_=Preferences.objects.get_or_create(user=request.user)
            pref.muted=muted
            pref.save()
        elif data=={"all":True}:rows.update(read=True)
        else:
            rows=rows.filter(uid=serializers.UUIDField().run_validation(data.get("id")))
            if data.get("delete"):rows.delete()
            else:rows.update(read=True)
        broadcast("","notice.updated",users=[str(request.user.pk)])
        return self.get(request)
