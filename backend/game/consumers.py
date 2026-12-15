import asyncio
import json
import time
from uuid import uuid4
from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.conf import settings
from django.http import Http404
from rest_framework.exceptions import APIException
from redis.asyncio import Redis
from .authentication import access_user
from .api import member,find,live

class Campaign(AsyncJsonWebsocketConsumer):
    @database_sync_to_async
    def authorize(self):
        try:
            user,token=access_user(self.raw)
            if self.tid:
                table=find("GameTable",self.tid)
                if not member(user,table): return False
                self.gm=table.owner_id==user.pk
                self.session=bool(table.data.get("active_session_id"))
                self.active_map=table.data.get("active_map_id")
            self.uid=str(user.pk)
            self.name=user.first_name or "Participante"
            self.exp=token["exp"]
            return True
        except (Http404,APIException,ValueError,KeyError):return False

    async def connect(self):
        self.tid=self.scope["url_route"]["kwargs"]["table"].replace("me","")
        self.raw=self.scope["cookies"].get("access")
        self.rooms=[]
        if not self.raw or not await self.authorize():
            await self.close(code=4403)
            return
        self.rooms=[f"user.{self.uid}"]
        self.character=""
        self.away=False
        self.last=int(time.time())
        self.last_input=0
        self.typing=0
        if self.tid:
            self.rooms.append(f"table.{self.tid}")
            if self.active_map and len(str(self.active_map))==36 and all(c in "abcdef0123456789-" for c in str(self.active_map)):
                self.rooms.append(f"map.{self.active_map}")
            self.redis=Redis.from_url(settings.CELERY_BROKER_URL,decode_responses=True)
            self.key="presence:"+self.tid
            self.tab=str(uuid4())
        for group in self.rooms: await self.channel_layer.group_add(group,self.channel_name)
        await self.accept()
        await self.send_json({"event":"ready","id":str(uuid4()),"user":self.uid})
        if self.tid:await self.presence("player.connected")
        self.timer=asyncio.create_task(self.monitor())

    async def presence(self,event):
        now=int(time.time())
        pipe=self.redis.pipeline()
        if event=="player.disconnected":pipe.hdel(self.key,self.tab)
        else:
            payload=dict(uid=self.uid,name=self.name,gm=self.gm,character=self.character,last=self.last,typing=self.typing,expires=now+42,state="Ausente" if self.away else "Em sessão" if self.session else "Online")
            pipe.hset(self.key,self.tab,json.dumps(payload))
            pipe.set(f"{self.key}:last:{self.uid}",self.last,ex=86400)
        pipe.expire(self.key,60)
        pipe.hgetall(self.key)
        entries=(await pipe.execute())[-1]
        players={}
        for tab,encoded in entries.items():
            row=json.loads(encoded)
            if row["expires"]<=now:
                await self.redis.hdel(self.key,tab)
                continue
            uid=row["uid"]
            if uid not in players or (row["state"]!="Ausente",row["last"])>(players[uid]["state"]!="Ausente",players[uid]["last"]):
                players[uid]=row
        await self.channel_layer.group_send(f"table.{self.tid}",{"type":"quest.event","event":event,"table":self.tid,"id":str(uuid4()),"players":list(players.values())})

    async def monitor(self):
        try:
            while True:
                await asyncio.sleep(max(0,min(15,self.exp-time.time())))
                if time.time()>=self.exp or not await self.authorize():
                    await self.close(code=4401)
                    return
                if self.tid:await self.presence("presence")
        except asyncio.CancelledError:return
        except Exception:await self.close(code=1011)

    async def quest_event(self,data):
        if data.get("table") and data["table"]!=self.tid:return
        if not await self.authorize():
            await self.close(code=4403)
            return
        await self.send_json({k:v for k,v in data.items() if k!="type"})

    async def receive(self,text_data=None,bytes_data=None,**kwargs):
        if not text_data or len(text_data)>512:return
        try: data=json.loads(text_data)
        except ValueError:return
        if not self.tid or not isinstance(data,dict) or time.time()-self.last_input<0.6:return
        self.last_input=time.time()
        if not await self.authorize():return await self.close(code=4403)
        self.away=bool(data.get("away"))
        if not self.away:self.last=int(time.time())
        if data.get("typing") is True:self.typing=int(time.time())+4
        if "character" in data:
            self.character=await self.own_character(str(data["character"]))
        await self.presence("presence")

    @database_sync_to_async
    def own_character(self,uid):
        return next((row.data.get("name","") for row in live("Character").filter(owner_id=self.uid,table=self.tid) if str(row.uid)==uid),"")

    async def disconnect(self,code):
        if hasattr(self,"timer"):self.timer.cancel()
        for group in self.rooms:await self.channel_layer.group_discard(group,self.channel_name)
        if hasattr(self,"redis"):
            try:await self.presence("player.disconnected")
            finally:await self.redis.aclose()
