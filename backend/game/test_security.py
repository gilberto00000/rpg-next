import pyotp
from django.core import cache, mail
from django.test import TransactionTestCase, override_settings
from rest_framework.test import APIClient

from .models import Profile


@override_settings(CELERY_TASK_ALWAYS_EAGER=True, REQUIRE_EMAIL_CONFIRMATION=True)
class SecurityTests(TransactionTestCase):
    def setUp(self):
        cache.cache.clear()
        self.client = APIClient()
        self.auth = {"email": "tester@example.org", "password": "Sa4%rW8xL956"}
        self.assertEqual(self.post("register", self.auth).status_code, 202)
        self.first = self.token()

    def token(self):
        return {"token": mail.outbox[-1].body.split("#token=")[1].strip()}

    def post(self, path, body):
        return self.client.post("/api/" + path + "/", body, format="json")

    def test_confirmation(self):
        self.assertNotIn("access", self.post("login", self.auth).cookies)
        self.post("resend-confirmation", self.auth)
        self.assertEqual(self.post("confirm-email", self.first).status_code, 400)
        self.assertEqual(self.post("confirm-email", self.token()).status_code, 200)
        self.assertEqual(self.post("confirm-email", self.token()).status_code, 400)
        self.assertIn("access", self.post("login", self.auth).cookies)

    def test_recovery(self):
        self.post("confirm-email", self.first)
        self.post("login", self.auth)
        result = self.post("mfa", dict(self.auth, action="start")).data
        codes = self.post(
            "mfa",
            dict(
                self.auth,
                action="confirm",
                challenge=result["challenge"],
                code=pyotp.TOTP(result["secret"]).now(),
            ),
        ).data["recovery_codes"]
        self.assertEqual(len(codes), 8)
        self.assertNotIn(codes[0], Profile.objects.get().recovery)
        self.post("logout", {})
        self.assertIn(
            "access", self.post("login", dict(self.auth, code=codes[0])).cookies
        )
        self.assertEqual(
            self.post("login", dict(self.auth, code=codes[0])).status_code, 400
        )
        self.assertEqual(self.client.get("/api/me/").data["recovery_count"], 7)
        self.assertTrue(self.client.get("/api/sessions/").data["events"])

    def test_revocation(self):
        self.post("confirm-email", self.first)
        self.post("login", self.auth)
        other = APIClient()
        other.post("/api/login/", self.auth, format="json")
        rows = self.client.get("/api/sessions/").data["sessions"]
        self.assertEqual(len(rows), 2)
        sid = next(row["sid"] for row in rows if not row["current"])
        self.assertEqual(self.post("sessions", dict(sid=sid)).data["revoked"], 1)
        self.assertEqual(other.get("/api/me/").status_code, 401)
        self.assertEqual(other.post("/api/refresh/").status_code, 401)
        self.assertEqual(self.client.get("/api/me/").status_code, 200)


class BackupTests(TransactionTestCase):
    def test_isolated_backup(self):
        import os
        import tempfile
        import uuid
        from unittest.mock import patch

        from cryptography.fernet import Fernet
        from django.db import connection

        from .backup import mongo, read_backup, vault, write_backup

        client = mongo().client
        source = client[connection.settings_dict["NAME"]]
        self.assertTrue(source.name.startswith("test_"))
        dest = client["restore_" + uuid.uuid4().hex]
        try:
            from django.contrib.auth.models import User

            User.objects.create_user("isolation")
            with (
                tempfile.TemporaryDirectory() as directory,
                patch.dict(
                    os.environ,
                    {
                        "BACKUP_KEY": Fernet.generate_key().decode(),
                        "BACKUP_DIR": directory,
                    },
                ),
            ):
                path = vault() / write_backup(source)
                read_backup(path, dest)
                self.assertEqual(
                    dest.auth_user.count_documents({"username": "isolation"}), 1
                )
                with self.assertRaises(ValueError):
                    read_backup(path, dest)
        finally:
            client.drop_database(dest.name)
            client.close()

    def test_storage_and_admin(self):
        import tempfile
        from io import BytesIO

        from django.contrib.auth.models import User
        from PIL import Image

        user = User.objects.create_user("staff@example.org")
        self.client = APIClient()
        self.client.force_authenticate(user)
        self.assertEqual(self.client.get("/api/operations/").status_code, 403)
        user.is_staff = True
        user.save()
        self.assertEqual(self.client.get("/api/operations/").status_code, 200)
        with tempfile.TemporaryDirectory() as path, override_settings(MEDIA_ROOT=path):
            file = BytesIO()
            Image.new("RGB", (2, 2)).save(file, format="PNG")
            file.seek(0)
            file.name = "tiny.png"
            result = self.client.post("/api/files/", {"file": file}, format="multipart")
            self.assertEqual(result.status_code, 200)
            url = result.data["file_url"]
            self.assertEqual(APIClient().get(url).status_code, 401)
            self.assertEqual(self.client.get(url).status_code, 200)
            self.assertEqual(self.client.delete(url).status_code, 200)
