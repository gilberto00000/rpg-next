"""Server-side map projections. Never expose discovery lists or linked actions."""

from math import hypot
from rest_framework.exceptions import PermissionDenied
from .geometry import intersects


def group(doc, player):
    mode = doc.get("vision", {}).get("sharing", "personal")
    if mode == "shared":
        return "party"
    if mode == "groups" and doc.get("vision_groups", {}).get(player):
        return "group:" + doc["vision_groups"][player]
    return "player:" + player


def known(item, player):
    return player in item.get("revealed", []) or (
        item.get("visible") is not False
        and not item.get("secret")
        and item.get("type") != "secret"
    )


def viewers(doc, player):
    return [
        t
        for t in doc.get("tokens", [])
        if t.get("owner_id")
        and t.get("owner_id") != doc.get("gm_id")
        and t.get("kind") not in ("enemy", "npc")
        and group(doc, t["owner_id"]) == group(doc, player)
        and known(t, player)
        and not t.get("vision_off")
    ]


def sees(doc, sources, x, y):
    vision = doc.get("vision", {})
    if not vision.get("enabled"):
        return True
    for t in sources:
        dx, dy = x - t["x"], y - t["y"]
        multiplier = {
            "night": 1.5,
            "dark": 2,
            "thermal": 1.25,
            "supernatural": 1.75,
            "tech": 1.5,
        }.get(t.get("vision_type") or vision.get("type"), 1)
        radius = (
            (t.get("vision_range") or vision.get("range") or 8)
            * multiplier
            * (doc.get("cell_size") or 64)
        )
        if hypot(dx, dy) <= radius and not any(
            w.get("blocks_vision") is not False
            and not w.get("open")
            and intersects(w, t["x"], t["y"], dx, dy)
            for w in doc.get("walls", [])
        ):
            return True
    return False


def explore(doc, player):
    if not player or not doc.get("vision", {}).get("enabled"):
        return
    cell = doc.get("cell_size") or 64
    sources = viewers(doc, player)
    bank = doc.setdefault("exploration", {})
    cells = dict.fromkeys(bank.get(group(doc, player), []))
    hexagonal = doc.get("grid_type") == "hex"
    row_height = cell * 1.5 / (3**0.5) if hexagonal else cell
    for t in sources:
        radius = min(
            60, int((t.get("vision_range") or doc["vision"].get("range") or 8) * 2) + 1
        )
        cx, cy = int(t["x"] / cell), int(t["y"] / row_height)
        for y in range(max(0, cy - radius), min(doc.get("rows", 16), cy + radius + 1)):
            for x in range(
                max(0, cx - radius), min(doc.get("cols", 24), cx + radius + 1)
            ):
                key = f"{y}:{x}"
                if key not in cells and sees(
                    doc,
                    sources,
                    (x + 0.5 + (0.5 if hexagonal and y % 2 else 0)) * cell,
                    y * row_height + (cell / (3**0.5) if hexagonal else cell / 2),
                ):
                    cells[key] = True
    bank[group(doc, player)] = list(cells)[-8000:]


def visible(doc, player):
    result = {
        k: v
        for k, v in doc.items()
        if k
        not in (
            "pending_transfer",
            "exploration",
            "vision_groups",
            "member_ids",
            "notes",
            "timers",
        )
    }
    result.update(
        notes="",
        sanitized=True,
        explored=doc.get("exploration", {}).get(group(doc, player), []),
    )
    sources = viewers(doc, player)
    for key in (
        "tokens",
        "walls",
        "lights",
        "drawings",
        "regions",
        "connections",
        "objects",
        "traps",
    ):
        result[key] = []
        for item in doc.get(key, []):
            if key == "traps" and player not in item.get("revealed", []):
                continue
            if not known(item, player):
                continue
            if (
                "x" in item
                and "y" in item
                and not sees(doc, sources, item["x"], item["y"])
            ):
                continue
            clean = {
                k: v
                for k, v in item.items()
                if k
                not in (
                    "notes",
                    "secret",
                    "revealed",
                    "gm_notes",
                    "allowed",
                    "effects",
                    "target_map_id",
                    "requirement",
                    "character_ids",
                )
            }
            if key in ("objects", "traps"):
                clean = {
                    k: item[k]
                    for k in (
                        "id",
                        "x",
                        "y",
                        "name",
                        "description",
                        "state",
                        "kind",
                        "image_url",
                        "w",
                        "h",
                    )
                    if k in item
                }
            if key == "tokens":
                clean["vision_off"] = item not in sources
            clean["visible"] = True
            result[key].append(clean)
    return result


def overview(maps, table, data, gm, player):
    if gm and data.get("asPlayer"):
        player = data["asPlayer"]
        if player not in table.data.get("members", []):
            raise PermissionDenied
        gm = False
    items = [r.export() for r in maps.values() if not r.data.get("archived")]
    active_id = table.data.get("active_map_id") or (items and items[0]["id"])
    own = [
        r
        for r in items
        if any(
            t.get("owner_id") == player and known(t, player)
            for t in r.get("tokens", [])
        )
    ]
    if not gm:
        items = own or [r for r in items if r["id"] == active_id]
    active = next(
        (r for key in (data.get("mapId"), active_id) for r in items if key == r["id"]),
        items[0] if items else None,
    )
    keys = "id name grid_type cols rows scale_value scale_unit scenario_name archived".split()
    return {
        "map": active if gm or not active else visible(active, player),
        "maps": [{k: r.get(k) for k in keys} for r in items],
    }
