from .geometry import intersects
from .sight import overview, explore, known, sees, viewers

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
    return intersects(wall, x, y, dx, dy)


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
    cost = None
    regions.sort(key=lambda r: -r.get("priority", 0))
    for i in range(steps + 1):
        for r in regions.copy():
            if not contains(r, x + dx * i / steps, y + dy * i / steps):
                continue
            regions.remove(r)
            cost = max(cost or 0, float(r.get("multiplier") or 1))
            end = contains(r, x + dx, y + dy)
            when = r.get("when", "enter")
            if not {
                "enter": i > 0,
                "exit": i == 0 and not end,
                "cross": i > 0 and not end,
                "stay": i == 0 and end and bool(dx or dy),
            }.get(when, False):
                continue
            if r.get("resist") and random.randint(1, 20) >= r["resist"]:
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
                effects.append(
                    (
                        "Terreno"
                        if r.get("secret") or r.get("visible") is False
                        else r.get("name") or "Região"
                    )
                    + ": "
                    + ", ".join(labels)
                )
    return effects, cost or 1


def check_pass(dc):
    return not dc or random.randint(1, 20) >= dc


def within(item, token, cell):
    return math.hypot(token["x"] - item["x"], token["y"] - item["y"]) <= cell * (
        item.get("range") or 2
    )


def trigger(trap, token, character, key):
    import time

    if (
        trap.get("state") in ("Desarmada", "Destruída")
        or trap.get("remaining", 1) <= 0
        or trap.get("ready", 0) > time.time()
    ):
        return []
    trap["remaining"] = trap.get("remaining", 1) - 1
    trap["ready"] = time.time() + max(0, trap.get("cooldown", 0))
    trap["state"] = "Ativada" if not trap["remaining"] else "Armada"
    reveal(trap, token.get("owner_id"))
    effect = {
        **trap,
        "name": "Armadilha",
        "shape": "circle",
        "cx": 1,
        "cy": 0,
        "r": 0.1,
        "when": "enter",
    }
    return terrain(
        {"regions": [effect]}, token, character, trap.get("resource") or key, 0, 0, 1, 0
    )[0] or ["Armadilha ativada"]


def reveal(item, player):
    if player and player not in item.setdefault("revealed", []):
        item["revealed"].append(player)


def use(action, row, user, player, gm, token, char, key, data, save):
    import time
    from uuid import uuid4

    doc = row.data
    cell = doc.get("cell_size") or 64

    def accessible(i):
        return within(i, token, cell) and sees(
            doc, viewers(doc, player), i["x"], i["y"]
        )

    message = "Nenhum mecanismo detectado."
    if action == "detectTrap":
        for trap in doc.get("traps", []):
            if accessible(trap) and check_pass(trap.get("detect", 10)):
                reveal(trap, player)
                message = "Mecanismo detectado."
    elif action in ("disarmTrap", "triggerTrap"):
        trap = find_item(doc.get("traps", []), data.get("itemId"))
        if action == "triggerTrap" and gm:
            message = (
                ", ".join(trigger(trap, token, char, key)) or "Armadilha indisponível."
            )
        elif action == "disarmTrap" and (
            gm or (player in trap.get("revealed", []) and accessible(trap))
        ):
            if not check_pass(trap.get("disarm", 10)):
                message = "Falha ao desarmar."
            else:
                trap["state"] = "Desarmada"
                message = "Armadilha desarmada."
        else:
            raise ValidationError("Interação indisponível.")
    elif action == "tickTerrain":
        event = data.get("event")
        if not gm or event not in ("start", "end", "periodic"):
            raise ValidationError("Evento inválido.")
        events = []
        for region in doc.get("regions", []):
            if (
                region.get("active") is False
                or region.get("when") != event
                or not contains(region, token["x"], token["y"])
            ):
                continue
            timers = doc.setdefault("timers", {})
            k = token["id"] + ":" + region["id"]
            if timers.get(k, 0) > time.time():
                continue
            timers[k] = time.time() + max(1, region.get("period", 1))
            effect = {
                **region,
                "shape": "circle",
                "cx": 1,
                "cy": 0,
                "r": 0.1,
                "when": "enter",
            }
            events.extend(
                terrain({"regions": [effect]}, token, char, key, 0, 0, 1, 0)[0]
            )
        message = ", ".join(events) or "Nenhum efeito."
    else:
        obj = find_item(doc.get("objects", []), data.get("itemId"))
        if not gm and (
            not known(obj, player)
            or not accessible(obj)
            or (obj.get("allowed") and player not in obj["allowed"])
        ):
            raise ValidationError("Objeto inacessível.")
        if not check_pass(obj.get("difficulty")):
            return {"ok": False, "error": "Falha no teste."}
        states = obj.get("states") or ["Inativo", "Ativo"]
        current = obj.get("state")
        obj["state"] = (
            states[(states.index(current) + 1) % len(states)]
            if current in states
            else states[0]
        )
        if obj.get("door"):
            door(doc, {"wallId": obj["door"]}, player, True, cell)
        if obj.get("light"):
            light = find_item(doc.get("lights", []), obj["light"])
            light["visible"] = light.get("visible") is False
        if obj.get("loot") and not obj.get("claimed"):
            if not char:
                raise ValidationError("Selecione um personagem.")
            char.data.setdefault("inventory", []).append(
                {"id": str(uuid4()), "name": obj["loot"], "qty": 1}
            )
            obj["claimed"] = True
        if obj.get("heal") or obj.get("condition"):
            effect = {**obj, "shape": "circle", "cx": 1, "cy": 0, "r": 0.1}
            terrain({"regions": [effect]}, token, char, key, 0, 0, 1, 0)
        message = obj["name"] + " · " + obj["state"]
    save(row, {}, user)
    if char and action not in ("detectTrap", "disarmTrap"):
        save(char, {}, user)
    return {"ok": True, "message": message}


def finish_transfer(row, maps, user, save):
    transfer = row.data["pending_transfer"]
    target = maps.get(transfer["target"])
    if not target:
        raise ValidationError("Destino não encontrado.")
    dest = target.data.setdefault("tokens", [])
    for t in transfer["tokens"]:
        if not any(d["id"] == t["id"] for d in dest):
            dest.append(t)
        explore(target.data, t.get("owner_id"))
    save(target, {}, user)
    save(row, {"pending_transfer": {}}, user)
    return {
        "ok": True,
        "targetMapId": str(target.uid),
        "targetName": target.data.get("name", "Mapa"),
    }


def interact(action, table, user, data, maps, characters, save, journal):
    player = str(user.pk)
    gm = table.owner_id == user.pk
    if action == "getTableMap":
        return overview(maps, table, data, gm, player)
    row = maps.get(data.get("mapId"))
    if not row:
        raise ValidationError("Mapa inválido.")
    doc = row.data
    cell = doc.get("cell_size") or 64
    if doc.get("pending_transfer"):
        if gm and action == "recoverTransfer":
            return finish_transfer(row, maps, user, save)
        raise ValidationError("Transferência pendente de recuperação pelo mestre.")
    if action == "recoverTransfer":
        return {"ok": True}
    if not gm and (
        doc.get("archived")
        or (
            not any(
                t.get("owner_id") == player and known(t, player)
                for t in doc.get("tokens", [])
            )
            and table.data.get("active_map_id") != str(row.uid)
        )
    ):
        raise ValidationError("Mapa inacessível.")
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
    char = characters.get(token.get("character_id"))
    if not gm and (not known(token, player) or (char and char.owner_id != user.pk)):
        raise ValidationError("Token inacessível.")
    if action in (
        "detectTrap",
        "disarmTrap",
        "useMapObject",
        "triggerTrap",
        "tickTerrain",
    ):
        return use(
            action, row, user, player, gm, token, char, resource_key(table), data, save
        )
    x, y = token["x"], token["y"]

    def inside(link, px, py):
        return (
            math.hypot(px - link["x"], py - link["y"])
            <= (link.get("radius") or 1.5) * cell
        )

    links = [
        l
        for l in doc.get("connections", [])
        if l.get("target_map_id")
        and (gm or (known(l, player) and l.get("player_usable") is not False))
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
                if not l.get("confirm")
                and l.get("auto") is not False
                and inside(l, token["x"], token["y"])
                and not inside(l, x, y)
            ),
            None,
        )
    target = maps.get(link["target_map_id"]) if link else None
    if link and (not target or target == row):
        return {"ok": False, "error": "Destino inválido."}
    group = [token]
    if target:
        if target.data.get("archived") or target.data.get("pending_transfer"):
            raise ValidationError("Destino indisponível.")
        if link.get("confirm") and not data.get("confirmed"):
            return {"ok": False, "error": "Confirme a viagem."}
        if gm and data.get("group"):
            group = [t for t in tokens if inside(link, t["x"], t["y"]) or t is token]
        for t in group:
            if (
                link.get("character_ids")
                and t.get("character_id") not in link["character_ids"]
            ):
                raise ValidationError("Acesso restrito.")
            if not check_pass(link.get("difficulty")):
                return {"ok": False, "error": "Falha no teste."}
            cost = max(0, link.get("cost", 0))
            if cost:
                if t.get("hp", 0) <= cost:
                    raise ValidationError("Recurso insuficiente.")
                t["hp"] -= cost
            if any(d["id"] == t["id"] for d in target.data.get("tokens", [])):
                raise ValidationError("Token já presente no destino.")
    if not manual:
        effects, cost = terrain(doc, token, char, resource_key(table), x, y, dx, dy)
        for trap in doc.get("traps", []):
            radius = (trap.get("radius") or 1) * cell
            if math.hypot(x - trap["x"], y - trap["y"]) <= radius:
                continue
            f = min(
                1,
                max(
                    0,
                    ((trap["x"] - x) * dx + (trap["y"] - y) * dy)
                    / (dx * dx + dy * dy or 1),
                ),
            )
            if math.hypot(x + f * dx - trap["x"], y + f * dy - trap["y"]) <= radius:
                effects.extend(trigger(trap, token, char, resource_key(table)))
        explore(doc, token.get("owner_id"))
        result.update(applied=effects, cost=cost * math.hypot(dx, dy) / cell)
        if effects:
            if char:
                save(char, {}, user)
            journal(
                "Terreno", "Terreno: " + effects[0].split(":")[0], "\n".join(effects)
            )
    if target:
        dest = target.data
        for t in group:
            tokens.remove(t)
            for axis, index, size, default in (
                ("x", "target_col", "cols", 24),
                ("y", "target_row", "rows", 16),
            ):
                t[axis] = (
                    0.5
                    + min((dest.get(size) or default) - 1, max(0, link.get(index) or 0))
                ) * (dest.get("cell_size") or 64)
        save(
            row,
            {"pending_transfer": {"tokens": group, "target": str(target.uid)}},
            user,
        )
        result.update(finish_transfer(row, maps, user, save))
        result.update(
            tokenName=token.get("name"),
            transported={"mapId": str(target.uid), "name": result["targetName"]},
        )
        journal(
            "Conexão", "Transição de mapa", f"{len(group)} participante(s) em trânsito."
        )
    else:
        save(row, {}, user)
    return result
