from datetime import datetime
from uuid import uuid4
from django.utils.timezone import now
from rest_framework.exceptions import PermissionDenied, ValidationError
from .maps import resource_key


def number(value):
    try:
        return int(value or 0)
    except (ValueError, TypeError):
        return 0


def matches(rule, char, states, key):
    state = states.get(rule.get("state_id"))
    text = str(rule.get("text", "")).strip().casefold()
    value = number(rule.get("value"))
    pool = char.get("resources", {}).get(key, {})
    maximum = pool.get("max", 0)
    pct = 100 * pool.get("current", 0) / maximum if maximum else 0
    result = {
        "resource_below_pct": maximum > 0 and pct < value,
        "resource_above_pct": maximum > 0 and pct > value,
        "has_condition": any(
            i.get("name", "").strip().casefold() == text
            for i in char.get("conditions", [])
        ),
        "class_is": char.get("class_name", "").strip().casefold() == text,
        "level_min": char.get("level", 1) >= value,
        "clock_at_least": state is not None and state.data.get("progress", 0) >= value,
        "flag_is": state is not None
        and str(state.data.get("value", "")).strip().casefold()
        == str(rule.get("value", "")).strip().casefold(),
    }.get(rule.get("type"), False)
    return not result if rule.get("negate") else result


def effect(action, char, key, states, changed, stamp, messages):
    kind = action.get("type")
    value = number(action.get("value"))
    text = action.get("text", "")
    if kind == "message" and text:
        messages.append(text)
        return text
    if kind in ("advance_clock", "set_flag"):
        state = states.get(action.get("state_id"))
        clock = kind == "advance_clock"
        if not state or state.data.get("kind") != ("clock" if clock else "flag"):
            return
        d = state.data
        field = "progress" if clock else "value"
        result = (
            max(0, min(d.get("segments") or 6, d.get(field, 0) + (value or 1)))
            if clock
            else str(action.get("text", action.get("value", ""))).strip()
        )
        if d.get(field) == result:
            return
        d[field] = result
        label = f"{d.get('name', 'Estado')} = {result}"
        d["history"] = (d.get("history", []) + [dict(at=stamp, text=label)])[-20:]
        changed.add(state)
        return label
    if not char:
        return
    d = char.data
    name = d.get("name", "Personagem")
    if kind in ("resource_delta", "resource_set_pct"):
        pool = d.setdefault("resources", {}).setdefault(key, {"max": 10, "current": 0})
        maximum = pool.get("max", 0)
        result = (
            pool.get("current", 0) + value
            if kind == "resource_delta"
            else int(maximum * value / 100 + 0.5)
        )
        pool["current"] = max(0, min(maximum or 9999, result))
        label = f"{name}: {key} {pool['current']}/{maximum}"
    elif kind in ("apply_condition", "remove_condition") and text:
        conditions = d.get("conditions", [])
        filtered = [
            i for i in conditions if i.get("name", "").casefold() != text.casefold()
        ]
        if kind == "apply_condition":
            if filtered != conditions:
                return
            filtered.append(dict(id=str(uuid4()), name=text, remaining=value or 1))
            label = f"{text} aplicada em {name}"
        else:
            if filtered == conditions:
                return
            label = f"{text} removida"
        d["conditions"] = filtered
    elif kind == "grant_xp":
        d["xp"] = d.get("xp", 0) + value
        label = f"+{value} XP para {name}"
    elif kind == "grant_item" and text:
        d.setdefault("inventory", []).append(dict(id=str(uuid4()), name=text, qty=1))
        label = f"{text} concedido"
    else:
        return
    changed.add(char)
    return label


def run(table, user, data, records, save, journal):
    char = records("Character").get(data.get("characterId"))
    trigger = data.get("trigger")
    if table.owner_id != user.pk and (
        data.get("onlyId")
        or trigger == "manual"
        or not char
        or char.owner_id != user.pk
    ):
        raise PermissionDenied
    if trigger not in (
        "manual",
        "combat_start",
        "combat_end",
        "round_start",
        "turn_end",
        "damage_taken",
        "heal_received",
    ):
        raise ValidationError("Evento inválido.")
    key = resource_key(table)
    states = {
        k: v for k, v in records("NarrativeState").items() if not v.data.get("archived")
    }
    rules = [
        r
        for uid, r in records("Automation").items()
        if r.data.get("enabled")
        and not r.data.get("archived")
        and (
            uid == data["onlyId"]
            if data.get("onlyId")
            else r.data.get("trigger") == trigger
        )
    ]
    changed = set()
    applied = []
    messages = []
    instant = now()
    stamp = instant.isoformat()
    for row in sorted(rules, key=lambda r: -r.data.get("priority", 0))[:10]:
        d = row.data
        count, limit = d.get("run_count", 0), d.get("run_limit", 0)
        if 0 < limit <= count:
            continue
        if d.get("cooldown_minutes") and d.get("last_run_at"):
            if (
                instant.timestamp()
                - datetime.fromisoformat(d["last_run_at"]).timestamp()
                < 60 * d["cooldown_minutes"]
            ):
                continue
        conditions = d.get("conditions", [])
        test = any if d.get("match_mode") == "any" else all
        if conditions and not test(
            matches(c, char.data if char else {}, states, key) for c in conditions
        ):
            continue
        labels = [
            effect(a, char, key, states, changed, stamp, messages)
            for a in d.get("actions", [])[:10]
        ]
        labels = list(filter(None, labels))
        if labels:
            applied.append(dict(name=d.get("name", "Automação"), labels=labels))
            d.update(
                run_count=count + 1,
                last_run_at=stamp,
                log=(
                    d.get("log", [])
                    + [dict(at=stamp, trigger=trigger, text=" · ".join(labels))]
                )[-30:],
            )
            changed.add(row)
    for row in changed:
        save(row, {}, user)
    for message in messages:
        journal("Automação", applied[0]["name"], message)
    return {"applied": applied}
