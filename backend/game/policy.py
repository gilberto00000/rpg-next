"""Allowlist for public Record writes. Internal commands use the service layer."""
from rest_framework.exceptions import PermissionDenied,ValidationError
from .locking import Conflict

KINDS={"GameTable","Character","GameSystem","GameSession","Combat","DiceRoll","ContentItem","BattleMap","JournalEntry","NarrativeState","Automation"}
PLAYER_CREATE={"Character","DiceRoll","JournalEntry"}
PLAYER_CHARACTER={"name","image_url","story","notes","status","archived"}
SERVER_ONLY={"id","uid","created_by_id","owner","created_date","updated_date","version","table_id","gm_id","member_ids","history","run_count","last_run_at","pending_transfer","exploration","deleted","permissions","role"}

def writable(row,values,user,table,creating):
    if not isinstance(values,dict):raise ValidationError("Objeto esperado.")
    result={k:v for k,v in values.items() if k not in SERVER_ONLY}
    if row.kind=="GameTable":
        if creating:
            if result.get("members",[])!=[] or result.get("member_info",[])!=[]:raise ValidationError("Convide os participantes após criar a mesa.")
            result.update(members=[],member_info=[])
        else:
            if "members" in result:
                ids=result.get("members")
                if not isinstance(ids,list) or not all(isinstance(u,str) and u in row.data.get("members",[]) for u in ids):
                    raise PermissionDenied("Use o convite para entrar na mesa.")
                result["member_info"]=[i for i in row.data.get("member_info",[]) if i["user_id"] in ids]
            else:result.pop("member_info",None)
    if row.kind=="Character" and table and table.owner_id!=user.pk and not user.is_superuser:
        if creating:
            if result.get("status","draft") not in ("draft","pending"):raise PermissionDenied
            result.update(xp=0,level=1)
        else:
            if "status" in result and result["status"]!=row.data.get("status") and result["status"] not in ("draft","pending"):
                raise PermissionDenied
            if any(k not in PLAYER_CHARACTER and v!=row.data.get(k) for k,v in result.items()):
                raise PermissionDenied("A alteração exige autorização do mestre.")
    if row.kind=="JournalEntry" and table and table.owner_id!=user.pk:
        result.update(author_name=user.first_name or "Participante",visibility="players",kind="note")
    if row.kind=="BattleMap" and row.data.get("pending_transfer"):raise Conflict()
    return result
