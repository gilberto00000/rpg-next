"""Use only against local Compose and its test Mailpit."""

from auth_e2e import BASE, post, register, sync_playwright


def run():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        page = browser.new_page()
        page.set_default_timeout(15000)
        register(page)
        table = post(
            page, "records/GameTable/", {"name": "E2E Mundo", "genre": "fantasia"}
        )
        tid = table["id"]
        path = f"world/{tid}/"

        def state():
            result = page.request.get(BASE + "/api/" + path)
            assert result.ok
            return result.json()

        def cmd(action, **fields):
            return post(
                page, path, dict(action=action, revision=state()["revision"], **fields)
            )

        def add(kind, name, **fields):
            return cmd("add", kind=kind, name=name, **fields)["entries"][-1]["id"]

        quest = add("quest", "Rota oculta", lines="Ouvir o guia", reward=15)
        guide = add("dialogue", "Guia", lines="Subir\nDescer", quest=quest)
        branch = add("dialogue", "Montanha", lines="Partir")
        cmd("connect", id=guide, index=0, target=branch)
        cmd("start", id=quest)
        assert cmd("choose", id=guide, index=0)["entries"][2]["status"] == "active"
        assert cmd("finish", id=quest)["coins"] == 15
        store = add("shop", "Lã", quantity=5, price=2)
        cmd("buy", id=store)
        cmd("sell", id=store)
        cmd("buy", id=store)
        recipe = add("recipe", "Manta", duration=2, lines="Lã:1")
        cmd("start", id=recipe)
        route = add("travel", "Trilha", duration=3)
        cmd("start", id=route)
        page.goto(BASE + f"/tables/{tid}/world")
        page.locator("[name=hours]").fill("3")
        page.get_by_role("button", name="Avançar tempo", exact=True).click()
        page.get_by_text("1 × Manta", exact=False).first.wait_for()
        page.get_by_role("button", name="Viagens", exact=True).click()
        page.get_by_text("Concluído", exact=True).first.wait_for()
        data = state()
        assert data["entries"][-1]["status"] == "done"
        assert data["inventory"] == [{"name": "Manta", "qty": 1}]
        assert data["coins"] == 12
        browser.close()
        print(
            "Missão ramificada, compra e venda, produção, viagem e avanço do relógio por interface validados."
        )


if __name__ == "__main__":
    run()
