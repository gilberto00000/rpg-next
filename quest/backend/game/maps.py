"""Regras da mesa virtual, sempre no escopo de uma única campanha."""

import math
import random
import re
from rest_framework.exceptions import ValidationError


def resource_key(table):
    resources = table.data.get("rules", {}).get("resources")
    if resources:
        return resources[0]["key"]
    return {"drama": "vitalidade", "herois": "vitalidade", "generico": "recurso1"}.get(
        table.data.get("genre"), "vida"
    )


def roll(value):
    text = "".join(str(value or 0).lower().split())
    match = re.fullmatch(r"(\d{0,6})d(\d{1,6})([+-]\d{1,6})?", text)
    if not match:
        return int(text) if re.fullmatch(r"[+-]?\d{1,8}", text) else 0
    count, sides, modifier = match.groups()
    return sum(
        random.randint(1, max(1, min(int(sides), 1000)))
        for _ in range(min(50, int(count or 1)))
    ) + int(modifier or 0)


def contains(region, x, y):
    if region.get("shape") == "circle":
        return math.hypot(x - region["cx"], y - region["cy"]) <= abs(region["r"])
    left, top = region["x"], region["y"]
    return (x - left) * (x - left - region["w"]) <= 0 and (y - top) * (
        y - top - region["h"]
    ) <= 0


def blocked(wall, x, y, dx, dy):
    if wall.get("open") or wall.get("blocks_movement") is False:
        return False
    sx, sy = wall["x2"] - wall["x1"], wall["y2"] - wall["y1"]
    ox, oy = wall["x1"] - x, wall["y1"] - y
    det = sx * dy - dx * sy
    return (
        abs(det) > 1e-9
        and 0 < (sx * oy - ox * sy) / det <= 1
        and 0 <= (dx * oy - dy * ox) / det <= 1
    )


def visible(doc):
    result = {**doc, "notes": "", "sanitized": True}
    for key in ("tokens", "walls", "lights", "drawings", "regions", "connections"):
        result[key] = [
            item
            for item in doc.get(key, [])
            if item.get("visible") is not False
            and not item.get("secret")
            and item.get("type") != "secret"
        ]
    return result


def overview(maps, table, data, gm):
    items = [r.export() for r in maps.values() if not r.data.get("archived")][:60]
    active = next(
        (
            r
            for key in (data.get("mapId"), table.data.get("active_map_id"))
            for r in items
            if key == r["id"]
        ),
        items[0] if items else None,
    )
    keys = "id name grid_type cols rows scale_value scale_unit scenario_name archived".split()
    return {
        "map": active if gm or not active else visible(active),
        "maps": [{k: r.get(k) for k in keys} for r in items],
    }


def find_item(items, uid):
    for item in items:
        if uid and item.get("id") == uid:
            return item
    raise ValidationError("Elemento não encontrado.")


def door(doc, data, player, gm, cell):
    wall = find_item(doc.get("walls", []), data.get("wallId"))
    if wall.get("type") not in ("door", "gate", "secret"):
        raise ValidationError("Porta inválida.")
    if not gm:
        x, y = (wall["x1"] + wall["x2"]) / 2, (wall["y1"] + wall["y2"]) / 2
        nearby = any(
            t.get("owner_id") == player
            and t.get("visible") is not False
            and math.hypot(t["x"] - x, t["y"] - y)
            <= cell * (wall.get("interaction_range") or 2)
            for t in doc.get("tokens", [])
        )
        if not nearby or wall.get("player_usable") is False or wall["type"] == "secret":
            raise ValidationError("Porta inacessível.")
    opened = not wall.get("open")
    wall.update(
        open=opened,
        blocks_movement=not opened,
        blocks_light=not opened,
        blocks_vision=not opened and wall["type"] != "gate",
    )
    return {"ok": True, "open": opened}


def terrain(doc, token, character, key, x, y, dx, dy):
    steps = min(140, max(1, math.ceil(math.hypot(dx, dy) / 6)))
    regions = [r for r in doc.get("regions", []) if r.get("active") is not False]
    effects = []
    cost = 1
    for i in range(steps + 1):
        for r in regions.copy():
            if not contains(r, x + dx * i / steps, y + dy * i / steps):
                continue
            regions.remove(r)
            cost = max(cost, float(r.get("multiplier") or 1))
            if not i:
                continue
            damage, heal = roll(r.get("damage")), roll(r.get("heal"))
            labels = []
            if damage or heal:
                pool = (
                    character.data.setdefault("resources", {}).setdefault(
                        key, {"current": 0, "max": 0}
                    )
                    if character
                    else token
                )
                field, limit = ("current", "max") if character else ("hp", "hp_max")
                current = pool.get(field) or 0
                pool[field] = max(
                    0, min(pool.get(limit) or current + heal, current - damage + heal)
                )
                if damage:
                    labels.append(f"{damage} de dano")
                if heal:
                    labels.append(f"{heal} de cura")
            if condition := r.get("condition"):
                labels.append(condition)
                if character:
                    conditions = character.data.setdefault("conditions", [])
                    if not any(c.get("name") == condition for c in conditions):
                        conditions.append({"name": condition, "source": "Terreno"})
            if labels:
                effects.append((r.get("name") or "Região") + ": " + ", ".join(labels))
    return effects, cost


def interact(action, table, user, data, maps, characters, save, journal):
    player = str(user.pk)
    gm = table.owner_id == user.pk
    if action == "getTableMap":
        return overview(maps, table, data, gm)
    row = maps.get(data.get("mapId"))
    if not row:
        raise ValidationError("Mapa inválido.")
    doc = row.data
    cell = doc.get("cell_size") or 64
    if action == "toggleMapDoor":
        result = door(doc, data, player, gm, cell)
        save(row, {}, user)
        return result
    tokens = doc.get("tokens", [])
    token = find_item(tokens, data.get("tokenId"))
    if not gm and (
        token.get("owner_id") != player
        or token.get("locked")
        or doc.get("player_move") is False
    ):
        return {"ok": False, "error": "Movimento não permitido."}
    x, y = token["x"], token["y"]

    def inside(link, px, py):
        return (
            math.hypot(px - link["x"], py - link["y"])
            <= (link.get("radius") or 1.5) * cell
        )

    links = [
        l
        for l in doc.get("connections", [])
        if l.get("target_map_id") and (gm or l.get("player_usable") is not False)
    ]
    manual = action == "travelThroughConnection"
    result = {"ok": True, "transported": None}
    if manual:
        link = find_item(links, data.get("connectionId"))
        if not gm and not inside(link, x, y):
            return {"ok": False, "error": "Token fora da conexão."}
    else:
        for axis, size, default in (("x", "cols", 24), ("y", "rows", 16)):
            value = data.get(axis)
            if not isinstance(value, (int, float)) or not math.isfinite(value):
                raise ValidationError("Posição inválida.")
            token[axis] = min((doc.get(size) or default) * cell, max(0, value))
        dx, dy = token["x"] - x, token["y"] - y
        if not gm and any(blocked(w, x, y, dx, dy) for w in doc.get("walls", [])):
            return {"ok": False, "error": "Caminho bloqueado."}
        link = next(
            (
                l
                for l in links
                if l.get("auto") is not False
                and inside(l, token["x"], token["y"])
                and not inside(l, x, y)
            ),
            None,
        )
    target = maps.get(link["target_map_id"]) if link else None
    if link and (not target or target == row):
        return {"ok": False, "error": "Destino inválido."}
    if not manual:
        char = characters.get(token.get("character_id"))
        effects, cost = terrain(doc, token, char, resource_key(table), x, y, dx, dy)
        result.update(applied=effects, cost=cost * math.hypot(dx, dy) / cell)
        if effects:
            if char:
                save(char, {}, user)
            journal(
                "Terreno", "Terreno: " + effects[0].split(":")[0], "\n".join(effects)
            )
    if target:
        dest = target.data
        tokens.remove(token)
        for axis, index, size, default in (
            ("x", "target_col", "cols", 24),
            ("y", "target_row", "rows", 16),
        ):
            token[axis] = (
                0.5 + min((dest.get(size) or default) - 1, max(0, link.get(index) or 0))
            ) * (dest.get("cell_size") or 64)
        dest["tokens"] = [
            t for t in dest.get("tokens", []) if t["id"] != token["id"]
        ] + [token]
        save(target, {}, user)
        name = dest.get("name", "Mapa")
        result.update(
            targetMapId=str(target.uid),
            targetName=name,
            tokenName=token.get("name"),
            transported={"mapId": str(target.uid), "name": name},
        )
        journal(
            "Conexão",
            f"{token.get('name', 'Token')} atravessou {link.get('name', 'a conexão')}",
            "Destino: " + name,
        )
    save(row, {}, user)
    return result
