"""Real browser scenario for three distinct campaign participants."""

from uuid import uuid4
from playwright.sync_api import sync_playwright, expect
from auth_e2e import BASE, post, register


def run():
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        gm, hero, witness = [browser.new_page() for _ in range(3)]
        for page in (gm, hero, witness):
            register(page)
        code = uuid4().hex[:8].upper()
        table = post(
            gm,
            "records/GameTable/",
            {"name": "Sentinela", "genre": "fantasia", "invite_code": code},
        )
        for player in (hero, witness):
            assert post(player, "actions/joinTableByCode/", {"code": code})["ok"]
        user = hero.request.get(BASE + "/api/me/").json()
        character = post(
            hero,
            "records/Character/",
            dict(table_id=table["id"], name="Luna", status="pending"),
        )
        doc = post(
            gm,
            "records/BattleMap/",
            dict(
                name="Salão",
                table_id=table["id"],
                grid_type="square",
                cell_size=64,
                cols=10,
                rows=10,
                tokens=[
                    dict(
                        id="moon",
                        name="Luna",
                        x=96,
                        y=96,
                        owner_id=user["id"],
                        character_id=character["id"],
                    )
                ],
                walls=[
                    dict(
                        id="door",
                        type="door",
                        x1=128,
                        x2=128,
                        y1=64,
                        y2=128,
                        open=False,
                    )
                ],
                traps=[
                    dict(
                        id="private-trap",
                        name="Mecanismo lunar",
                        kind="Armadilha",
                        state="Armada",
                        x=105,
                        y=100,
                        detect=1,
                        disarm=1,
                    )
                ],
            ),
        )
        path = BASE + "/tables/" + table["id"] + "/vtt"
        for page in (gm, witness, hero):
            page.goto(path)
        hero.get_by_role("button", name="abrir", exact=True).click()
        for page in (gm, hero, witness):
            expect(page.get_by_text("aberta", exact=True)).to_be_visible(timeout=12000)
        hero.get_by_label("Token para interação").select_option("moon")
        hero.get_by_role("button", name="Procurar armadilhas", exact=True).click()
        hero.get_by_role("button", name="Desarmar", exact=True).click()
        expect(
            hero.get_by_text("Mecanismo lunar · Desarmada", exact=True)
        ).to_be_visible()
        payload = post(
            witness, "actions/getTableMap/", dict(tableId=table["id"], mapId=doc["id"])
        )
        assert payload["map"]["traps"] == [] and "private-trap" not in str(payload)
        hero.goto(BASE + "/characters/" + character["id"])
        hero.get_by_text("Exportar PDF", exact=True).click()
        expect(hero.get_by_role("dialog", name="Imprimir ficha")).to_be_visible()
        hero.emulate_media(media="print")
        output = hero.pdf(format="A4")
        assert output.startswith(b"%PDF") and len(output) > 2000
        browser.close()
        print(
            "Três usuários, porta sincronizada, descoberta individual, desarme e impressão PDF verificados."
        )


if __name__ == "__main__":
    run()
