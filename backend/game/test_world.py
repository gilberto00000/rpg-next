from django.contrib.auth.models import User
from django.test import TransactionTestCase, override_settings
from rest_framework.test import APIClient

from .models import Record
from .world_models import World


@override_settings(CELERY_TASK_ALWAYS_EAGER=True)
class WorldTests(TransactionTestCase):
    def setUp(self):
        self.gm = User.objects.create_user(username="gm")
        self.player = User.objects.create_user(username="player")
        self.table = Record.objects.create(
            kind="GameTable", owner=self.gm, data={"members": [str(self.player.pk)]}
        )
        self.url = f"/api/world/{self.table.uid}/"
        self.client = APIClient()
        self.client.force_authenticate(self.gm)
        self.state = self.client.get(self.url).data

    def run_action(self, action, **kwargs):
        r = self.client.post(
            self.url,
            dict(action=action, revision=self.state["revision"], **kwargs),
            format="json",
        )
        self.assertEqual(r.status_code, 200, r.data)
        self.state = r.data
        return self.state

    def add(self, kind, name, **kwargs):
        return self.run_action("add", kind=kind, name=name, **kwargs)["entries"][-1][
            "id"
        ]

    def test_market(self):
        self.run_action("deposit", reward=20)
        store = self.add("shop", "Ferro", price=2, quantity=2, repeat=1)
        other = self.state["revision"]
        self.run_action("buy", id=store)
        self.assertEqual(
            self.client.post(
                self.url, dict(action="buy", id=store, revision=other), format="json"
            ).status_code,
            409,
        )
        self.run_action("buy", id=store)
        recipe = self.add("recipe", "Anel", lines="Ferro:2", price=3, duration=2)
        self.run_action("start", id=recipe)
        self.assertEqual(self.state["inventory"], [])
        self.run_action("advance", hours=3)
        self.assertEqual(self.state["inventory"], [dict(name="Anel", qty=1)])
        self.assertEqual(self.state["coins"], 13)
        self.assertEqual(self.state["entries"][0]["stock"], 2)
        self.assertEqual(
            self.client.post(
                self.url,
                dict(action="start", id=recipe, revision=self.state["revision"]),
                format="json",
            ).status_code,
            400,
        )
        self.assertEqual(self.client.get(self.url).data["coins"], 13)

    def test_story(self):
        guild = self.add("faction", "Liga")
        quest = self.add(
            "quest", "Descoberta", lines="Investigar", reward=8, faction=guild, delta=10
        )
        self.run_action("start", id=quest)
        a = self.add("dialogue", "A", lines="Sim\nNão", quest=quest)
        b = self.add("dialogue", "B", lines="Partir")
        self.run_action("connect", id=a, target=b, index=0)
        self.run_action("choose", id=a, index=0)
        self.run_action("finish", id=quest)
        self.assertEqual(self.state["entries"][0]["score"], 10)
        self.assertEqual(self.state["coins"], 8)
        self.assertEqual(self.state["entries"][3]["status"], "active")

    def test_time(self):
        self.add("event", "Renda", duration=2, repeat=3, reward=5)
        self.add("weather", "Chuva", item="Vale", duration=2, quantity=2)
        road = self.add("travel", "Travessia", item="Vale", duration=4)
        self.run_action("start", id=road)
        self.run_action("advance", hours=4)
        self.assertEqual(self.state["entries"][2]["remaining"], 2)
        self.run_action("pause", id=road)
        self.run_action("advance", hours=5)
        self.assertEqual(self.state["coins"], 15)
        self.assertEqual(self.state["entries"][2]["remaining"], 2)
        self.run_action("resume", id=road)
        self.run_action("advance", hours=2)
        self.assertEqual(self.state["entries"][2]["status"], "done")

    def test_private(self):
        self.add("quest", "Segredo", secret=True)
        self.client.force_authenticate(self.player)
        response = self.client.get(self.url)
        self.assertNotIn(b"Segredo", response.content)
        self.assertEqual(
            self.client.post(
                self.url, dict(action="advance", revision=1), format="json"
            ).status_code,
            403,
        )
        self.table.data["members"] = []
        self.table.save()
        self.assertEqual(self.client.get(self.url).status_code, 404)
        self.assertEqual(World.objects.count(), 1)

    def test_generated_map(self):
        from .world_map import maze

        graph = maze(6, 4, "a")
        self.assertEqual(len(graph), 23)
        self.assertEqual(len(set.union(*(set(edge) for edge in graph))), 24)
        data = dict(
            name="Mapa", seed="teste", width=3, height=4, doors=50, density=30, room=4
        )
        first = self.client.post(self.url + "preview/", data, format="json")
        self.assertEqual(first.status_code, 200, first.data)
        self.assertEqual(
            first.data,
            self.client.post(self.url + "preview/", data, format="json").data,
        )
        self.assertTrue(first.data["walls"])
        saved = self.client.post(
            "/api/records/BattleMap/",
            dict(first.data, table_id=str(self.table.uid)),
            format="json",
        )
        self.assertEqual(saved.status_code, 201, saved.data)

    def test_genres(self):
        from .world import initial
        from .world_packs import PACKS, seed
        from .world_urls import Command

        for key in PACKS:
            state = initial()
            seed(state, key, Command)
            self.assertGreaterEqual(len(state["entries"]), 9)
            count = len(state["entries"])
            state["entries"][0]["description"] = "custom"
            seed(state, key, Command)
            self.assertEqual(len(state["entries"]), count)
            self.assertEqual(state["entries"][0]["description"], "custom")
