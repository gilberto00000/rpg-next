"""Campaign operations. Mutations affect a private copy until the revision CAS succeeds."""

import random
from uuid import uuid4

from rest_framework.exceptions import ValidationError


def initial():
    return {
        "hour": 0,
        "dayLength": 24,
        "monthLength": 30,
        "months": 12,
        "era": "Primeira era",
        "coins": 0,
        "inventory": [],
        "entries": [],
        "history": [],
        "dynamic": False,
    }


def require(ok, msg="Operação inválida."):
    if not ok:
        raise ValidationError(msg)


def by_id(state, uid, kind=None):
    for e in state["entries"]:
        if e["id"] == uid and (not kind or e["kind"] == kind):
            return e
    raise ValidationError("Referência inválida nesta campanha.")


def log(s, text):
    s["history"] = (s["history"] + [{"hour": s["hour"], "text": text}])[-160:]


def stock(s, name, delta):
    item = next((i for i in s["inventory"] if i["name"] == name), None)
    if not item:
        item = dict(name=name, qty=0)
        s["inventory"].append(item)
    require(item["qty"] + delta >= 0, "Estoque insuficiente de " + name)
    item["qty"] += delta
    if not item["qty"]:
        s["inventory"].remove(item)


def change(s, coins):
    require(s["coins"] + coins >= 0, "Saldo insuficiente.")
    s["coins"] += coins


def reputation(s, faction, delta):
    if faction:
        f = by_id(s, faction, "faction")
        f["score"] = max(-100, min(100, f["score"] + delta))


def reward(s, e):
    change(s, e.get("reward", 0))
    if e.get("item"):
        stock(s, e["item"], 1)
    reputation(s, e.get("faction"), e.get("delta", 0))


def price(s, e):
    score = by_id(s, e["faction"], "faction")["score"] if e.get("faction") else 0
    pressure = max(-25, min(50, e["quantity"] - e["stock"])) if s["dynamic"] else 0
    return max(1, round(e["price"] * (100 + pressure - score / 4) / 100))


def advance(s, hours):
    # Process at each boundary, even when the player jumps several days.
    for _ in range(hours):
        s["hour"] += 1
        for e in s["entries"]:
            kind = e["kind"]
            if e["status"] != "active":
                continue
            if kind == "event" and e["due"] <= s["hour"]:
                change(s, e["reward"])
                log(s, e["name"] + f" ({e['reward']:+})")
                if e["repeat"]:
                    e["due"] += e["repeat"]
                else:
                    e["status"] = "done"
            if kind == "shop" and e["repeat"] and s["hour"] >= e["due"]:
                e["stock"] = max(e["stock"], e["quantity"])
                e["due"] += e["repeat"]
                log(s, e["name"] + " · reabastecimento")
            if kind == "quest" and e.get("due") and e["due"] <= s["hour"]:
                e["status"] = "failed"
                log(s, e["name"] + " · prazo encerrado")
            if kind not in ("travel", "weather", "recipe", "form"):
                continue
            e["remaining"] -= 1
            if e["remaining"] > 0:
                continue
            e["status"] = "done"
            if kind == "recipe":
                stock(s, e["name"], e["quantity"])
            log(s, e["name"] + " · fim")


def ingredients(text):
    items = []
    for line in text.splitlines():
        name, _, count = line.partition(":")
        require(
            name.strip() and count.isdecimal() and 0 < int(count) <= 10000,
            "Use material:quantidade por linha.",
        )
        items.append((name.strip(), int(count)))
    require(items, "Informe materiais.")
    return items


def options(text):
    values = []
    for line in text.splitlines():
        message, _, weight = line.partition("|")
        require(
            message.strip()
            and (not weight or weight.isdecimal() and 0 < int(weight) <= 10000),
            "Use resultado|peso por linha.",
        )
        values.append([message.strip(), int(weight or 1)])
    require(values, "Informe ao menos um resultado.")
    return values


def add(s, d):
    kind = d["kind"]
    e = dict(
        id=str(uuid4()),
        status="ready",
        kind=kind,
        name=d["name"],
        description=d["description"],
        secret=d["secret"],
    )
    for key in ("faction", "requires", "quest"):
        if d[key]:
            target = by_id(s, d[key], "faction" if key == "faction" else "quest")
            require(
                not target["secret"] or e["secret"],
                "Referências privadas exigem visibilidade privada.",
            )
    if kind in ("quest", "dialogue"):
        e.update(
            reward=d["reward"],
            item=d["item"],
            delta=d["delta"],
            faction=d["faction"],
            requires=d["requires"],
        )
        if kind == "quest":
            e.update(
                objectives=[
                    dict(text=t, done=False)
                    for t in d["lines"].splitlines()
                    if t.strip()
                ],
                duration=d["duration"],
                category=d["category"],
            )
        else:
            e.update(
                quest=d["quest"],
                choices=[v[0] for v in options(d["lines"])],
                branches={},
            )
    elif kind == "faction":
        e.update(score=d["delta"], category=d["category"])
    elif kind == "link":
        e.update(target=d["item"], category=d["category"], score=d["delta"])
    elif kind == "shop":
        e.update(
            shop=d["category"],
            price=d["price"],
            quantity=d["quantity"],
            stock=d["quantity"],
            repeat=d["repeat"],
            due=s["hour"] + d["repeat"],
            faction=d["faction"],
            status="active",
        )
    elif kind == "recipe":
        e.update(
            materials=ingredients(d["lines"]),
            price=d["price"],
            quantity=d["quantity"],
            duration=d["duration"],
            category=d["category"],
        )
    elif kind == "event":
        e.update(
            due=s["hour"] + max(1, d["duration"]),
            repeat=d["repeat"],
            status="active",
            reward=d["reward"],
        )
    elif kind in ("weather", "travel", "form"):
        e.update(
            duration=max(d["duration"], 1),
            category=d["category"],
            region=d["item"],
            price=d["price"],
            intensity=d["quantity"],
        )
        if kind == "weather":
            e.update(status="active", remaining=e["duration"])
    elif kind == "random":
        e["options"] = options(d["lines"])
    elif kind == "vehicle":
        e.update(
            hull=d["quantity"],
            maximum=d["quantity"],
            shield=d["price"],
            fuel=d["duration"],
            crew=d["lines"],
            category=d["category"],
        )
    elif kind == "challenge":
        e.update(
            nodes=[v[0] for v in options(d["lines"])],
            progress=0,
            alert=0,
            difficulty=min(20, d["quantity"]),
            reward=d["reward"],
        )
    elif kind == "scene":
        e.update(due=s["hour"] + d["duration"], category=d["category"])
    elif kind == "generator":
        e.update(seed=d["item"], category=d["category"])
        rng = random.Random(d["item"] + d["name"] + d["category"])
        e["result"] = " ".join(
            [
                rng.choice(names)
                for names in (
                    ["Corvo", "Sentinela", "Eco", "Véu", "Farol", "Coroa"],
                    ["de Âmbar", "das Marés", "do Eclipse", "da Ponte", "do Norte"],
                    [
                        "· guarda um mapa",
                        "· precisa de ajuda",
                        "· retorna ao amanhecer",
                        "· conhece a travessia",
                    ],
                    [
                        "na vila submersa.",
                        "no mercado de vidro.",
                        "no porto de cinzas.",
                        "na última fronteira.",
                    ],
                )
            ]
        )
    s["entries"].append(e)
    log(s, "Criado · " + e["name"])


def apply(s, d):
    action = d["action"]
    if action == "add":
        return add(s, d)
    if action == "calendar":
        s.update(
            dayLength=d["dayLength"],
            monthLength=d["monthLength"],
            months=d["months"],
            era=d["name"],
            dynamic=d["dynamic"],
        )
        return log(s, "Calendário atualizado")
    if action == "advance":
        return advance(s, d["hours"])
    if action == "deposit":
        change(s, d["reward"])
        if d["item"]:
            stock(s, d["item"], d["quantity"])
        return log(s, f"Ajuste {d['reward']:+} · {d['item']}")
    e = by_id(s, d["id"])
    kind = e["kind"]
    status = e["status"]
    title = e["name"]
    if e.get("requires"):
        require(
            by_id(s, e["requires"])["status"] == "done", "Conclua a missão anterior."
        )
    if action == "start" and kind in ("quest", "travel", "recipe", "form", "scene"):
        require(status == "ready" or (kind in ("recipe", "form") and status == "done"))
        if kind == "recipe":
            for name, qty in e["materials"]:
                stock(s, name, -qty)
        if kind == "form":
            require(
                not any(
                    t["kind"] == "form" and t["status"] == "active"
                    for t in s["entries"]
                ),
                "Já existe uma forma ativa.",
            )
        change(s, -e.get("price", 0))
        e["status"] = "active"
        e["remaining"] = e.get("duration", 0)
        if kind == "quest" and e["duration"]:
            e["due"] = s["hour"] + e["duration"]
        if kind == "recipe" and not e["duration"]:
            stock(s, title, e["quantity"])
            e["status"] = "done"
        if kind == "travel":
            penalty = max(
                (
                    t["intensity"]
                    for t in s["entries"]
                    if t["kind"] == "weather"
                    and t["region"] == e["region"]
                    and t["status"] == "active"
                ),
                default=0,
            )
            e["remaining"] += penalty
        title += " · início"
    elif kind == "travel" and action in ("pause", "resume", "cancel"):
        require(status in ("active", "paused"))
        e["status"] = {"pause": "paused", "resume": "active", "cancel": "cancelled"}[
            action
        ]
    elif kind == "quest" and action == "objective" and status == "active":
        require(d["index"] < len(e["objectives"]))
        objective = e["objectives"][d["index"]]
        objective["done"] = not objective["done"]
        title += " · " + objective["text"]
    elif (
        kind in ("quest", "scene")
        and action in ("finish", "fail")
        and status == "active"
    ):
        if action == "finish":
            require(
                all(t["done"] for t in e.get("objectives", [])),
                "Ainda há objetivos pendentes.",
            )
            reward(s, e)
            e["status"] = "done"
            title += " · conclusão"
        else:
            e["status"] = "failed"
            title += " · fracasso"
    elif kind == "dialogue" and action in ("connect", "choose"):
        i = d["index"]
        require(i < len(e["choices"]) and status != "done")
        if action == "connect":
            other = by_id(s, d["target"], "dialogue")
            require(other != e and (not other["secret"] or e["secret"]))
            e["branches"][str(i)] = other["id"]
        else:
            e.update(answer=e["choices"][i], status="done")
            reward(s, e)
            if e["quest"]:
                quest = by_id(s, e["quest"], "quest")
                if quest["status"] == "active":
                    for obj in quest["objectives"]:
                        if not obj["done"]:
                            obj["done"] = True
                            break
            if uid := e["branches"].get(str(i)):
                next_line = by_id(s, uid, "dialogue")
                require(next_line["status"] != "done", "Caminho já percorrido.")
                next_line["status"] = "active"
            title += " · " + e["answer"]
    elif kind in ("faction", "link") and action == "score":
        e["score"] = max(-100, min(100, e["score"] + d["delta"]))
        title += f" · {e['score']}"
    elif kind == "shop" and action in ("buy", "sell"):
        buying = action == "buy"
        require(not buying or e["stock"] > 0, "Sem estoque.")
        cost = price(s, e)
        delta = -cost if buying else cost // 2
        change(s, delta)
        stock(s, title, 1 if buying else -1)
        e["stock"] += -1 if buying else 1
        title += f" · {delta:+}"
    elif kind == "random" and action == "roll":
        entries, weights = zip(*e["options"])
        e["result"] = random.SystemRandom().choices(entries, weights)[0]
        title += " · " + e["result"]
    elif kind == "vehicle" and action in ("move", "impact", "repair"):
        if action == "move":
            require(e["fuel"] and e["hull"], "Veículo sem combustível ou destruído.")
            e["fuel"] -= 1
        elif action == "impact":
            loss = min(e["shield"], d["quantity"])
            e["shield"] -= loss
            e["hull"] = max(0, e["hull"] - d["quantity"] + loss)
        else:
            cost = min(d["quantity"], e["maximum"] - e["hull"])
            change(s, -cost)
            e["hull"] += cost
    elif kind == "challenge" and action == "attempt" and status != "done":
        e["roll"] = random.SystemRandom().randint(1, 20)
        if e["roll"] >= e["difficulty"]:
            e["progress"] += 1
            if e["progress"] == len(e["nodes"]):
                reward(s, e)
                e["status"] = "done"
        else:
            e["alert"] += 1
        title += f" · d20 = {e['roll']}"
    else:
        raise ValidationError("Operação indisponível neste estado.")
    log(s, title)
