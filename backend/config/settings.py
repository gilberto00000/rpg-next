import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
SECRET_KEY = os.environ["DJANGO_SECRET_KEY"]
DEBUG = os.getenv("DEBUG") == "1"
ALLOWED_HOSTS = os.getenv("HOSTS", "localhost,127.0.0.1,api,testserver").split(",")
CORS_ALLOWED_ORIGINS = os.getenv(
    "ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
).split(",")
CORS_ALLOW_CREDENTIALS = True
CSRF_TRUSTED_ORIGINS = CORS_ALLOWED_ORIGINS
CSRF_COOKIE_SECURE = os.getenv("SECURE_COOKIES") == "1"
INSTALLED_APPS = [
    "config.apps.Types",
    "config.apps.Auth",
    "game",
    "rest_framework",
    "corsheaders",
    "simple_history",
    "drf_spectacular",
]
MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
]
DATABASES = {
    "default": {
        "ENGINE": "django_mongodb_backend",
        "NAME": os.getenv("MONGO_DB", "quest"),
        "HOST": os.getenv("MONGO_URI", "mongodb://127.0.0.1:27017"),
    }
}
DEFAULT_AUTO_FIELD = "django_mongodb_backend.fields.ObjectIdAutoField"
MIGRATION_MODULES = {
    "auth": "config.auth_migrations",
    "contenttypes": "config.types_migrations",
}
ROOT_URLCONF = "config.urls"
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["game.authentication.CookieJWT"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
}
TEMPLATES = [
    {"BACKEND": "django.template.backends.django.DjangoTemplates", "APP_DIRS": True}
]
MEDIA_ROOT = BASE_DIR / "media"
MEDIA_URL = "/media/"
CELERY_BROKER_URL = os.getenv("REDIS_URL", "redis://localhost:6379")
CELERY_TASK_ALWAYS_EAGER = (
    "REDIS_URL" not in os.environ or os.getenv("CELERY_TASK_ALWAYS_EAGER") == "1"
)
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation." + name + "Validator"}
    for name in [
        "MinimumLength",
        "CommonPassword",
        "NumericPassword",
        "UserAttributeSimilarity",
    ]
]
LANGUAGE_CODE = "pt-br"
SPECTACULAR_SETTINGS = {
    "TITLE": "RPG Manager",
    "VERSION": "1.0",
    "COMPONENT_SPLIT_REQUEST": True,
    "SWAGGER_UI_SETTINGS": {"persistAuthorization": False},
}

PUBLIC_URL = os.getenv("PUBLIC_URL", "http://localhost:3000").rstrip("/")
PASSWORD_RESET_TIMEOUT = 1800
EMAIL_HOST = os.getenv("EMAIL_HOST", "localhost")
EMAIL_PORT = int(os.getenv("EMAIL_PORT", "1025"))
EMAIL_HOST_USER = os.getenv("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = os.getenv("EMAIL_HOST_PASSWORD", "")
EMAIL_USE_TLS = os.getenv("EMAIL_USE_TLS") == "1"
DEFAULT_FROM_EMAIL = os.getenv("DEFAULT_FROM_EMAIL", "RPG Manager <conta@quest.local>")
EMAIL_TIMEOUT = 10
REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"] = {"security": "20/min", "recovery": "5/min"}

ASGI_APPLICATION="config.asgi.application"
CHANNEL_LAYERS={"default": {"BACKEND":"channels_redis.core.RedisChannelLayer","CONFIG":{"hosts":[CELERY_BROKER_URL]}} if os.getenv("REDIS_URL") else {"BACKEND":"channels.layers.InMemoryChannelLayer"}}
REQUIRE_EMAIL_CONFIRMATION=os.getenv("REQUIRE_EMAIL_CONFIRMATION","1")=="1"
for provider in ("GOOGLE","DISCORD"):
    for key in ("CLIENT_ID","CLIENT_SECRET"):
        name=f"{provider}_{key}"
        globals()[name]=os.getenv(name,"")
