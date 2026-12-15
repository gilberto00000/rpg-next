import os
from contextlib import contextmanager
from functools import lru_cache
from threading import RLock
from django.conf import settings
from redis import Redis
from rest_framework.exceptions import APIException

class Conflict(APIException):
    status_code=409
    default_detail="Registro alterado. Atualize a tela antes de tentar novamente."

@lru_cache
def store():
    return Redis.from_url(settings.CELERY_BROKER_URL,socket_timeout=4)

_local=RLock()
@contextmanager
def exclusive(key):
    if not os.getenv("REDIS_URL"):
        with _local:yield
        return
    lock=store().lock(f"quest:write:{key}",timeout=90,blocking_timeout=5)
    if not lock.acquire():raise Conflict()
    try:yield
    finally:
        if lock.owned():lock.release()
