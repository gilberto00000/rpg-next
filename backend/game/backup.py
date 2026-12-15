"""Encrypted BSON archives. Restores only to a fresh, distinct database."""

import gzip
import hashlib
import os
import re
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from bson import BSON
from cryptography.fernet import Fernet
from django.conf import settings
from pymongo import MongoClient


def vault():
    return Path(os.getenv("BACKUP_DIR", settings.BASE_DIR / "backups"))


def mongo():
    db = settings.DATABASES["default"]
    return MongoClient(db["HOST"], serverSelectionTimeoutMS=5000)[db["NAME"]]


def write_backup(source):
    key = Fernet(os.environ["BACKUP_KEY"])
    root = vault()
    root.mkdir(mode=0o700, exist_ok=True)
    filename = (
        datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        + "-"
        + uuid4().hex
        + ".quest"
    )
    target = root / filename
    tmp = target.with_suffix(".partial")
    manifest = {"format": 1, "source": source.name, "collections": []}
    try:
        with zipfile.ZipFile(tmp, "x") as archive:
            for name in sorted(source.list_collection_names()):
                if name.startswith("system."):
                    continue
                coll = source[name]
                indexes = [dict(i) for i in coll.list_indexes() if i["name"] != "_id_"]
                entry = {"name": name, "indexes": indexes, "parts": [], "count": 0}
                manifest["collections"].append(entry)
                batch = []

                def flush():
                    part = key.encrypt(gzip.compress(BSON.encode({"rows": batch})))
                    path = uuid4().hex
                    archive.writestr(path, part)
                    entry["parts"].append([path, hashlib.sha256(part).hexdigest()])
                    entry["count"] += len(batch)
                    batch.clear()

                for row in coll.find({}).batch_size(20):
                    batch.append(row)
                    if len(batch) == 20:
                        flush()
                if batch:
                    flush()
            archive.writestr("manifest", key.encrypt(BSON.encode(manifest)))
        read_backup(tmp)
        tmp.replace(target)
    finally:
        tmp.unlink(missing_ok=True)
    return filename


def read_backup(path, target=None):
    key = Fernet(os.environ["BACKUP_KEY"])
    with zipfile.ZipFile(path) as archive:
        manifest = BSON(key.decrypt(archive.read("manifest"))).decode()
        if manifest["format"] != 1:
            raise ValueError("Formato inválido.")
        if target is not None:
            if (
                target.name == manifest["source"]
                or target.list_collection_names()
                or not re.fullmatch("restore_[a-zA-Z0-9_]+", target.name)
            ):
                raise ValueError("Use um banco vazio e distinto, com prefixo restore_.")
        for entry in manifest["collections"]:
            count = 0
            if target is not None:
                coll = target.create_collection(entry["name"])
                for index in entry["indexes"]:
                    opts = {
                        k: v for k, v in index.items() if k not in ("key", "v", "ns")
                    }
                    coll.create_index(list(index["key"].items()), **opts)
            for part, digest in entry["parts"]:
                payload = archive.read(part)
                if hashlib.sha256(payload).hexdigest() != digest:
                    raise ValueError("Integridade inválida.")
                rows = BSON(gzip.decompress(key.decrypt(payload))).decode()["rows"]
                count += len(rows)
                if target is not None:
                    coll.insert_many(rows)
            if count != entry["count"]:
                raise ValueError("Contagem divergente.")
    return manifest
