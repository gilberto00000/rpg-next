"""Playwright integration against a local Compose instance with Mailpit."""

import json, os, re, time, uuid
from urllib.request import urlopen
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
import pyotp

BASE = os.getenv("E2E_URL", "http://localhost:3000").rstrip("/")
MAILPIT = os.getenv("E2E_MAILPIT", "http://localhost:8025").rstrip("/")


def post(page, path, data):
    token = page.request.get(BASE + "/api/csrf/").json()["token"]
    result = page.request.post(
        BASE + "/api/" + path.lstrip("/"),
        data=data,
        headers={"Origin": BASE, "X-CSRFToken": token},
    )
    assert result.ok, (path, result.status, result.text()[:200])
    return result.json()


def mail(path):
    with urlopen(MAILPIT + "/api/v1/" + path, timeout=5) as resp:
        return json.load(resp)


def register(page):
    assert urlparse(BASE).hostname in ("localhost", "127.0.0.1")
    email = f"e2e-{uuid.uuid4().hex}@example.test"
    password = uuid.uuid4().hex + "!1"
    page.goto(BASE + "/register")
    page.fill("[name=full_name]", "E2E " + email[4:10])
    page.fill("[name=email]", email)
    page.fill("[name=password]", password)
    page.get_by_text("Cadastrar", exact=True).click()
    page.get_by_text("Reenviar link", exact=True).wait_for()
    for _ in range(40):
        ids = [
            item["ID"]
            for item in mail("messages?limit=100")["messages"]
            if item["To"][0]["Address"] == email
        ]
        if ids:
            break
        time.sleep(0.5)
    assert ids, "E-mail de confirmação não chegou ao Mailpit"
    link = re.search(r"/confirm-email#token=[^\s]+", mail("message/" + ids[0])["Text"])[
        0
    ]
    page.goto(BASE + link)
    page.get_by_text("Confirmar e-mail", exact=True).click()
    page.get_by_text("E-mail confirmado", exact=False).wait_for()
    login(page, email, password)
    page.get_by_text("Nova mesa", exact=True).first.wait_for()
    return email, password


def login(page, email, password):
    page.fill("[name=email]", email)
    page.fill("[name=password]", password)
    page.get_by_text("Entrar", exact=True).click()


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page()
        email, password = register(page)
        page.goto(BASE + "/settings")
        page.fill("[name=password]", password)
        page.get_by_text("Configurar", exact=True).click()
        secret = page.locator("code").first.inner_text()
        if time.time() % 30 > 27:
            time.sleep(4)
        page.fill("[name=code]", pyotp.TOTP(secret).now())
        page.get_by_text("Confirmar ativação", exact=True).click()
        page.get_by_text("Já salvei", exact=True).wait_for()
        codes = page.locator("pre").first.inner_text().splitlines()
        assert len(codes) == 8
        post(page, "logout/", {})
        page.goto(BASE + "/login")
        login(page, email, password)
        page.fill("[name=code]", codes[0])
        page.get_by_text("Confirmar código", exact=True).click()
        page.get_by_text("Nova mesa", exact=True).first.wait_for()
        assert page.request.get(BASE + "/api/me/").json()["recovery_count"] == 7
        post(page, "logout/", {})
        browser.close()
        print(
            "Cadastro, confirmação, entrada, ativação do MFA, recuperação e saída validados."
        )


if __name__ == "__main__":
    run()
