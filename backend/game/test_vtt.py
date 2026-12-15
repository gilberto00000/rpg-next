from django.contrib.auth.models import User
from django.test import TransactionTestCase
from rest_framework.test import APIClient
from .maps import terrain
from .sight import visible


class VttTests(TransactionTestCase):
    def setUp(self):
        self.client = APIClient()
        self.gm = User.objects.create_user("gm")
        self.player = User.objects.create_user("participant")
        self.client.force_authenticate(self.gm)
        self.table = self.post("records/GameTable", name="Mesa", invite_code="PASS")[
            "id"
        ]
        self.params = {"tableId": self.table}
        self.post(
            "records/BattleMap", name="Oculta", table_id=self.table, archived=True
        )
        self.map = self.post(
            "records/BattleMap",
            name="Cena",
            table_id=self.table,
            tokens=[dict(id="pc", x=10, y=10, hp=9, owner_id=str(self.player.pk))],
            traps=[
                dict(
                    id="tr",
                    name="Mecanismo",
                    x=100,
                    y=10,
                    radius=0.25,
                    detect=1,
                    disarm=1,
                    remaining=2,
                    damage="2",
                )
            ],
            objects=[
                dict(id="ob", name="Alavanca", x=15, y=10, state="A", states=["A", "B"])
            ],
        )
        self.params.update(mapId=self.map["id"], tokenId="pc")
        self.client.force_authenticate(self.player)
        self.post("actions/joinTableByCode", code="PASS")

    def post(self, path, **data):
        response = self.client.post("/api/" + path + "/", data, format="json")
        self.assertLess(response.status_code, 300, response.data)
        return response.data

    def action(self, name, **data):
        return self.post("actions/" + name, **self.params, **data)

    def test_trap(self):
        self.assertFalse(self.action("getTableMap")["map"]["traps"])
        self.action("detectTrap")
        self.assertEqual(len(self.action("getTableMap")["map"]["traps"]), 1)
        self.action("disarmTrap", itemId="tr")
        self.action("moveMapToken", x=100, y=10)
        self.assertEqual(self.action("getTableMap")["map"]["tokens"][0]["hp"], 9)

    def test_cross(self):
        self.action("moveMapToken", x=100, y=10)
        self.action("moveMapToken", x=101, y=10)
        self.assertEqual(self.action("getTableMap")["map"]["tokens"][0]["hp"], 7)
        self.action("useMapObject", itemId="ob")
        self.assertEqual(self.action("getTableMap")["map"]["objects"][0]["state"], "B")

    def test_sight(self):
        doc = dict(
            tokens=[dict(x=0, y=0, owner_id="a"), dict(x=20, y=0, owner_id="b")],
            vision=dict(enabled=True),
            walls=[dict(type="secret", x1=10, y1=-10, x2=10, y2=10)],
        )
        projection = visible(doc, "a")
        self.assertEqual(len(projection["tokens"]), 1)
        self.assertEqual(projection["walls"], [])
        self.assertEqual(
            terrain(
                dict(regions=[dict(x=0, y=0, w=10, h=10, multiplier=0.5)]),
                {},
                None,
                "",
                0,
                0,
                5,
                5,
            )[1],
            0.5,
        )

    def test_audio_access(self):
        import io, wave, tempfile
        from django.test import override_settings
        from django.core.files.uploadedfile import SimpleUploadedFile

        path = f"/api/vtt/{self.table}/audio/"
        data = io.BytesIO()
        with wave.open(data, "wb") as audio:
            audio.setparams((1, 2, 8000, 0, "NONE", ""))
            audio.writeframes(bytes(16000))

        def upload():
            return self.client.post(
                path,
                {"file": SimpleUploadedFile("ambiente.wav", data.getvalue())},
                format="multipart",
            )

        with tempfile.TemporaryDirectory() as root, override_settings(MEDIA_ROOT=root):
            self.assertEqual(upload().status_code, 403)
            self.client.force_authenticate(self.gm)
            track = upload().data["tracks"][0]
            self.assertTrue(
                self.client.post(
                    path, {"action": "play", "id": track["id"]}, format="json"
                ).data["tracks"][0]["playing"]
            )
            stream = path + track["id"] + "/"
            self.client.force_authenticate(self.player)
            self.assertEqual(
                b"".join(self.client.get(stream).streaming_content), data.getvalue()
            )
            self.client.force_authenticate(User.objects.create_user("outsider"))
            self.assertEqual(self.client.get(stream).status_code, 403)
