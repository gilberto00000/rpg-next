import json, logging, os
from urllib.parse import urlparse
from django.core.exceptions import ImproperlyConfigured
from cryptography.fernet import Fernet
from .settings import *  # noqa: F403


def required(name):
    value = os.getenv(name)
    if not value:
        raise ImproperlyConfigured(f"Configure {name}.")
    return value


PUBLIC_URL = required("PUBLIC_URL").rstrip("/")
site = urlparse(PUBLIC_URL)
if (
    site.scheme != "https"
    or not site.hostname
    or site.path
    or site.query
    or site.fragment
    or site.username
):
    raise ImproperlyConfigured("PUBLIC_URL precisa ser uma origem HTTPS.")
if len(required("DJANGO_SECRET_KEY")) < 50:
    raise ImproperlyConfigured("Use uma chave de pelo menos 50 caracteres.")
DEBUG = False
ALLOWED_HOSTS = [site.hostname, "api"]
CORS_ALLOWED_ORIGINS = CSRF_TRUSTED_ORIGINS = [PUBLIC_URL]
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_SSL_REDIRECT = True
SECURE_HSTS_SECONDS = 31536000
CSRF_COOKIE_SECURE = SESSION_COOKIE_SECURE = True
REQUIRE_EMAIL_CONFIRMATION = True
EMAIL_HOST = required("EMAIL_HOST")
if EMAIL_HOST.lower() in ("mailpit", "localhost", "127.0.0.1"):
    raise ImproperlyConfigured("Configure SMTP de produção.")
EMAIL_PORT = int(required("EMAIL_PORT"))
EMAIL_USE_TLS = True
DEFAULT_FROM_EMAIL = required("DEFAULT_FROM_EMAIL")
required("MONGO_URI")
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.redis.RedisCache",
        "LOCATION": required("REDIS_URL"),
        "KEY_PREFIX": "quest-security",
    }
}
S3_PRIVATE = True
STORAGES = {
    "default": {
        "BACKEND": "storages.backends.s3.S3Storage",
        "OPTIONS": {
            "bucket_name": required("AWS_STORAGE_BUCKET_NAME"),
            "endpoint_url": os.getenv("AWS_S3_ENDPOINT_URL") or None,
            "region_name": required("AWS_S3_REGION_NAME"),
            "signature_version": "s3v4",
            "file_overwrite": False,
            "querystring_auth": True,
            "querystring_expire": 90,
        },
    }
}
Fernet(required("BACKUP_KEY"))
required("BACKUP_ALERT_EMAIL")
CELERY_BEAT_SCHEDULE = {
    "database": {
        "task": "game.tasks.backup_database",
        "schedule": max(3600, int(os.getenv("BACKUP_INTERVAL", "86400"))),
    }
}


class Structured(logging.Formatter):
    def format(self, record):
        return json.dumps(
            {
                "timestamp": self.formatTime(record),
                "level": record.levelname,
                "service": record.name,
                "message": record.getMessage(),
            }
        )


LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {"json": {"()": Structured}},
    "handlers": {"stdout": {"class": "logging.StreamHandler", "formatter": "json"}},
    "root": {"handlers": ["stdout"], "level": "INFO"},
    "loggers": {
        "django": {"handlers": ["stdout"], "level": "INFO", "propagate": False}
    },
}
MIDDLEWARE = [*MIDDLEWARE, "django.middleware.clickjacking.XFrameOptionsMiddleware"]
SECURE_HSTS_INCLUDE_SUBDOMAINS = os.getenv("HSTS_SUBDOMAINS") == "1"
SECURE_HSTS_PRELOAD = (
    SECURE_HSTS_INCLUDE_SUBDOMAINS and os.getenv("HSTS_PRELOAD") == "1"
)
