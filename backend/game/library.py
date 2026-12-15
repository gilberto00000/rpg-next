"""References between library entries belong to the same author and scope."""

from rest_framework.exceptions import ValidationError
from .models import Record


def validate_content(row, values):
    if not isinstance(values, dict):
        raise ValidationError("Conteúdo inválido.")
    data = {**row.data, **values}
    if not row._state.adding and data.get("scope") != row.data.get("scope"):
        raise ValidationError("O escopo não pode ser alterado.")
    refs = data.get("dependencies", [])
    if (
        not isinstance(refs, list)
        or len(refs) > 20
        or not all(isinstance(item, str) for item in refs)
    ):
        raise ValidationError("Até vinte dependências por entrada.")
    if len(set(refs)) != len(refs):
        raise ValidationError("Dependência repetida.")
    if row._state.adding and not refs:
        return
    items = {
        str(item.uid): item
        for item in Record.objects.filter(
            kind="ContentItem", owner=row.owner, deleted=False
        )
    }
    key = str(row.uid)
    if row.deleted or data.get("archived"):
        if any(
            key in i.data.get("dependencies", [])
            and (row.deleted or not i.data.get("archived"))
            for i in items.values()
        ):
            raise ValidationError("Outro conteúdo depende desta entrada.")
        return
    pending = [*refs]
    seen = set()
    while pending:
        uid = pending.pop()
        if uid in seen:
            continue
        seen.add(uid)
        target = items.get(uid)
        if (
            uid == key
            or not target
            or target.data.get("archived")
            or target.data.get("scope") != data.get("scope")
            or target.data.get("table_id") != data.get("table_id")
        ):
            raise ValidationError("Dependência não disponível ou circular.")
        pending.extend(target.data.get("dependencies", []))
