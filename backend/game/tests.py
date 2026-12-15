from django.test import TransactionTestCase, override_settings
from rest_framework.test import APIClient

from .models import Record


@override_settings(CELERY_TASK_ALWAYS_EAGER=True, REQUIRE_EMAIL_CONFIRMATION=False)
class QuestTests(TransactionTestCase):
    def setUp(self):
        from django.core.cache import cache

        cache.clear()
        self.client = APIClient(enforce_csrf_checks=True)
        self.url = "/api/records/GameTable/"
        self.account("master")

    def account(self, name):
        self.client = APIClient(enforce_csrf_checks=True)
        token = self.client.get("/api/csrf/").data["token"]
        self.client.credentials(HTTP_X_CSRFTOKEN=token)
        response = self.client.post(
            "/api/register/",
            {"email": name + "@example.org", "password": "Z8p*qwrc5701"},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(response.cookies["access"]["httponly"])

    def test_session(self):
        self.client.cookies.pop("access")
        self.assertEqual(self.client.post("/api/refresh/").status_code, 200)
        self.assertEqual(self.client.get("/api/me/").status_code, 200)
        self.assertEqual(self.client.post("/api/logout/").status_code, 200)
        self.assertEqual(self.client.get("/api/me/").status_code, 401)
        self.assertEqual(
            APIClient(enforce_csrf_checks=True).post("/api/login/").status_code, 403
        )

    def test_invite(self):
        table = self.client.post(
            self.url, {"name": "Teste", "invite_code": "ABC123"}, format="json"
        ).data
        url = self.url + table["id"] + "/"
        self.client.post(
            "/api/records/BattleMap/",
            {"name": "Mapa", "notes": "secret", "table_id": table["id"]},
            format="json",
        )
        self.account("player")
        self.assertEqual(self.client.get(url).status_code, 404)
        result = self.client.post(
            "/api/actions/joinTableByCode/", {"code": "abc123"}, format="json"
        )
        self.assertTrue(result.data.get("ok"), result.data)
        self.assertEqual(self.client.get(url).status_code, 200)
        self.assertEqual(
            self.client.patch(url, {"name": "x"}, format="json").status_code, 403
        )
        self.assertEqual(self.client.get("/api/records/BattleMap/").data, [])
        result = self.client.post(
            "/api/actions/getTableMap/", {"tableId": table["id"]}, format="json"
        )
        self.assertEqual(result.data["map"]["notes"], "")

    def test_history(self):
        row = self.client.post(self.url, {"name": "A"}, format="json").data
        url = self.url + row["id"] + "/"
        self.assertEqual(
            self.client.patch(url, {"name": "B"}, format="json").status_code, 200
        )
        self.assertEqual(self.client.delete(url).status_code, 200)
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertEqual(Record.objects.get(deleted=True).history.count(), 3)

    def test_global_permission_and_validation(self):
        url = "/api/records/GameSystem/"
        self.assertEqual(
            self.client.post(url, {"scope": "global"}, format="json").status_code, 403
        )
        self.assertEqual(
            self.client.post(
                self.url, {"members": "invalid"}, format="json"
            ).status_code,
            400,
        )
        self.assertEqual(
            self.client.post(
                url, {"scope": "personal", "name": "Sistema"}, format="json"
            ).status_code,
            201,
        )
        self.account("another")
        self.assertEqual(self.client.get(url).data, [])

    def test_dice_visibility(self):
        row = self.client.post(
            self.url, {"name": "Teste", "invite_code": "ROLL42"}, format="json"
        ).data
        rolls = "/api/records/DiceRoll/"
        for visibility in ("public", "private"):
            response = self.client.post(
                rolls,
                {"table_id": row["id"], "visibility": visibility, "total": 12},
                format="json",
            )
            self.assertEqual(response.status_code, 201, response.data)
        self.account("viewer")
        self.client.post(
            "/api/actions/joinTableByCode/", {"code": "ROLL42"}, format="json"
        )
        self.assertEqual(
            [roll["visibility"] for roll in self.client.get(rolls).data], ["public"]
        )

    def test_mfa(self):
        import pyotp
        from .models import Profile

        auth = {"email": "master@example.org", "password": "Z8p*qwrc5701"}
        url = "/api/mfa/"
        setup = self.client.post(url, dict(auth, action="start"), format="json").data
        code = pyotp.TOTP(setup["secret"]).now()
        body = dict(auth, action="confirm", code=code, challenge=setup["challenge"])
        result = self.client.post(url, body, format="json")
        self.assertTrue(result.data["mfa"])
        self.client.post("/api/logout/")
        self.assertEqual(
            self.client.post("/api/login/", auth, format="json").status_code, 202
        )
        self.assertNotIn(
            "access",
            self.client.post(
                "/api/login/", dict(auth, code=code), format="json"
            ).cookies,
        )
        Profile.objects.all().update(last_step=0)
        self.assertIn(
            "access",
            self.client.post(
                "/api/login/",
                dict(auth, code=pyotp.TOTP(setup["secret"]).now()),
                format="json",
            ).cookies,
        )

    def test_reset_password(self):
        from django.core import mail
        from urllib.parse import parse_qsl

        self.client.post(
            "/api/forgot-password/", {"email": "master@example.org"}, format="json"
        )
        body = dict(parse_qsl(mail.outbox[-1].body.split("#")[1].splitlines()[0]))
        body["password"] = "fR7b!aM89spu"
        url = "/api/reset-password/"
        self.assertEqual(self.client.post(url, body, format="json").status_code, 200)
        self.assertEqual(self.client.post(url, body, format="json").status_code, 400)
        self.assertEqual(self.client.get("/api/me/").status_code, 401)

    def test_rules(self):
        def post(path, **kwargs):
            result = self.client.post("/api/" + path + "/", kwargs, format="json")
            self.assertLess(result.status_code, 300, result.data)
            return result.data

        tid = post("records/GameTable", name="Mesa")["id"]
        char = post("records/Character", table_id=tid, name="Ana", xp=0)
        post(
            "records/Automation",
            table_id=tid,
            name="XP",
            trigger="manual",
            run_limit=1,
            actions=[{"type": "grant_xp", "value": 4}],
        )
        data = dict(tableId=tid, characterId=char["id"], trigger="manual")
        self.assertTrue(post("actions/runTableAutomations", **data)["applied"])
        self.assertFalse(post("actions/runTableAutomations", **data)["applied"])
        self.assertEqual(Record.objects.get(kind="Character").data["xp"], 4)
        target = post("records/BattleMap", table_id=tid, name="Chegada")
        source = post(
            "records/BattleMap",
            table_id=tid,
            name="Partida",
            tokens=[dict(id="t", x=0, y=0, hp=10)],
            regions=[dict(x=10, y=0, w=30, h=30, damage="2")],
            walls=[dict(id="w", type="door")],
            connections=[dict(id="c", auto=False, target_map_id=target["id"])],
        )
        params = dict(tableId=tid, mapId=source["id"])
        self.assertTrue(post("actions/toggleMapDoor", **params, wallId="w")["open"])
        self.assertTrue(
            post("actions/moveMapToken", **params, tokenId="t", x=22, y=10)["applied"]
        )
        post("actions/travelThroughConnection", **params, tokenId="t", connectionId="c")
        result = post("actions/getTableMap", tableId=tid, mapId=target["id"])
        self.assertEqual(result["map"]["tokens"][0]["hp"], 8)
