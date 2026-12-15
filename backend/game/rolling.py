import re
import secrets
from rest_framework.exceptions import ValidationError

def official(values,user):
    formula=str(values.get("formula","1d20")).lower().replace(" ","")
    match=re.fullmatch(r"(\d{1,2})d(\d{1,3})([+-]\d{1,5})?",formula)
    if not match:raise ValidationError("Fórmula de dados inválida.")
    count,sides=map(int,match.groups()[:2])
    if not 1<=count<=50 or not 2<=sides<=100:raise ValidationError("Dados fora dos limites.")
    try:
        bonus=int(match[3] or values.get("modifier",0))
        difficulty=int(values.get("difficulty",0))
    except (ValueError,TypeError):raise ValidationError("Modificador inválido.")
    if abs(bonus)>99999:raise ValidationError("Modificador fora dos limites.")
    mode=values.get("mode","normal")
    def draw():return secrets.randbelow(sides)+1
    rolls=[draw() for _ in range(count)]
    if mode in ("advantage","disadvantage"):
        alt=[draw() for _ in range(count)]
        rolls=(max if mode=="advantage" else min)(rolls,alt,key=sum)
    total=sum(rolls)+bonus
    successes=sum(v>=difficulty for v in rolls) if mode=="pool" else 0
    passed=successes>0 if mode=="pool" else sum(rolls)<=difficulty if mode=="percentile" else total>=difficulty
    return dict(roller_name=user.first_name or "Participante",formula=formula,results=rolls,total=total,modifier=bonus,successes=successes,outcome=("sucesso" if passed else "falha") if difficulty else "")
