"""Only opaque invalidations go over Channels. REST rechecks object access."""
import logging
from uuid import uuid4
from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import transaction
from .models import Notice, Preferences

def broadcast(table,event,*,version=0,record="",users=None,mapid="",**fields):
    packet={"type":"quest.event","table":str(table),"event":event,"id":str(uuid4()),"version":version,"record":str(record),**fields}
    if users is not None:
        groups={f"user.{u}" for u in users}
    else:
        groups={f"table.{table}"}
        if mapid: groups.add(f"map.{mapid}")
    async def send():
        for group in groups:
            await get_channel_layer().group_send(group,packet)
    def publish():
        try: async_to_sync(send)()
        except Exception: logging.exception("Falha ao publicar evento %s",event)
    transaction.on_commit(publish)

def notify(uid,tid,category,label,tab=""):
    pref=Preferences.objects.filter(user_id=uid).first()
    if pref and category in pref.muted:return
    note=Notice.objects.create(recipient=uid,table=tid,category=category,label=label[:200],link=f"/tables/{tid}/{tab}".rstrip("/") if tid else "/settings")
    broadcast("", "notice.created", users=[uid], record=note.uid)

def changed(row,old,user):
    kind=row.kind
    tid=str(row.uid) if kind=="GameTable" else row.table
    if not tid:return
    data=row.data
    owner=str(row.owner_id)
    gm=data.get("gm_id",owner)
    users=None
    event={"Character":"character.updated","GameTable":"table.updated","GameSession":"session.updated","DiceRoll":"dice.rolled","Combat":"combat.updated","NarrativeState":"narrative.updated","JournalEntry":"journal.created","Automation":"automation.executed","BattleMap":"map.updated"}.get(kind)
    if not event:return
    if kind=="GameTable" and old.get("active_map_id")!=data.get("active_map_id"):event="map.changed"
    if kind=="Character":
        users=[owner,gm]
        if old.get("resources")!=data.get("resources"):event="resource.updated"
        if old.get("conditions")!=data.get("conditions"):event="condition.updated"
        if owner!=str(user.pk):
            for key,label in [("status","Situação da ficha alterada"),("xp","Experiência recebida"),("level","Nível atualizado"),("inventory","Inventário atualizado")]:
                if old.get(key)!=data.get(key):notify(owner,tid,"character",label,"characters")
    if kind=="Automation":users=[gm]
    if kind in ("NarrativeState","JournalEntry") and data.get("visibility")!="players":users=[gm]
    if kind=="DiceRoll" and data.get("visibility")!="public":users=[owner,gm] if data.get("visibility")=="gm" else [owner]
    if kind=="GameSession" and old.get("status")!=data.get("status"):
        event={"active":"session.started","closed":"session.ended"}.get(data.get("status"),"session.scheduled")
        for uid in set(data.get("member_ids",[]))-{str(user.pk)}:notify(uid,tid,"session","Sessão atualizada","session")
    if kind=="Combat":
        if old.get("active")!=data.get("active"):event="combat.started" if data.get("active") else "combat.ended"
        elif old.get("round")!=data.get("round"):event="combat.round_changed"
        elif old.get("turn_index")!=data.get("turn_index"):event="combat.turn_changed"
    if kind=="BattleMap":
        # Players may only learn that their sanitized view needs refreshing.
        broadcast(tid,"map.updated")
        event=next((v for k,v in [("walls","door.updated"),("tokens","token.updated"),("lights","light.updated")] if old.get(k)!=data.get(k)),event)
        users=[gm]
    broadcast(tid,event,version=row.version,record=row.uid,users=users,kind=kind,deleted=row.deleted)
