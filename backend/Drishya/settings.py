
import importlib.util
import os
import sys
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse
from dotenv import load_dotenv
from datetime import timedelta

# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent

# Load environment variables from .env
load_dotenv(BASE_DIR / ".env")


# Quick-start development settings - unsuitable for production
# See https://docs.djangoproject.com/en/6.1/howto/deployment/checklist/

# SECURITY WARNING: keep the secret key used in production secret!
SECRET_KEY = os.environ.get(
    'SECRET_KEY',
    'django-insecure-t8%(65gg3trubf7^#(iq9l1gc@geu5&6e4ly!4pmcjhz(v1csl',
)

# SECURITY WARNING: don't run with debug turned on in production!
DEBUG = os.environ.get('DEBUG', 'True').lower() == 'true'

ALLOWED_HOSTS = [
    h.strip()
    for h in os.environ.get('ALLOWED_HOSTS', '*').split(',')
    if h.strip()
]


# Application definition

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',

    'Users',
    'Principal',
    'Teacher',
    'Student',
    'Management',
    'Library',
    'Attendance',
    'Examinations',
    'Meetings',

    'rest_framework',
    'corsheaders',

]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'django.middleware.gzip.GZipMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'Drishya.middleware.CDNCacheHeadersMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'Drishya.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'Drishya.wsgi.application'


# Database
# https://docs.djangoproject.com/en/6.1/ref/settings/#databases

# Database (PostgreSQL via DB_ENGINE=postgresql, DATABASE_URL, or POSTGRES_HOST+POSTGRES_PASSWORD; set DB_ENGINE=sqlite to force SQLite)
_DB_ENGINE = os.environ.get("DB_ENGINE", "").strip().lower()
_DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()
_RAW_PG_HOST = os.environ.get("POSTGRES_HOST", "").strip()
_RAW_PG_PASSWORD = os.environ.get("POSTGRES_PASSWORD", "")

_HAS_PSYCOPG3 = importlib.util.find_spec("psycopg") is not None
_HAS_PSYCOPG2 = importlib.util.find_spec("psycopg2") is not None
_HAS_PSYCOPG = _HAS_PSYCOPG3 or _HAS_PSYCOPG2

_URL_IS_PG = _DATABASE_URL.startswith(("postgres://", "postgresql://"))
_EXPLICIT_SQLITE = _DB_ENGINE in ("sqlite", "sqlite3")
_HAS_PG_CREDS = bool(_RAW_PG_HOST and _RAW_PG_PASSWORD)
_USE_POSTGRES = (
    _HAS_PSYCOPG
    and not _EXPLICIT_SQLITE
    and (_DB_ENGINE in ("postgresql", "postgres") or _URL_IS_PG or _HAS_PG_CREDS)
)

if _USE_POSTGRES:
    if _URL_IS_PG:
        _parsed = urlparse(_DATABASE_URL)
        _pg_host = (_parsed.hostname or "localhost").strip()
        _pg_port = str(_parsed.port or os.environ.get("POSTGRES_PORT", "5432"))
        _pg_name = (unquote(_parsed.path.lstrip("/")) or os.environ.get("POSTGRES_DB", "postgres"))
        _pg_dbengine = (unquote(_parsed.path.lstrip("/")) or os.environ.get("DB_ENGINE", "postgresql"))
        _pg_user = (unquote(_parsed.username) if _parsed.username else os.environ.get("POSTGRES_USER", "postgres"))
        _pg_password = (unquote(_parsed.password) if _parsed.password else os.environ.get("POSTGRES_PASSWORD", ""))
        _qs = parse_qs(_parsed.query)
        _url_sslmode = _qs.get("sslmode", [None])[0]
    else:
        _pg_host = _RAW_PG_HOST or "localhost"
        _pg_port = os.environ.get("POSTGRES_PORT", "5432").strip()
        _pg_name = os.environ.get("POSTGRES_DB", "postgres").strip() or "postgres"
        _pg_dbengine = os.environ.get("DB_ENGINE", "").strip() or "postgresql"
        _pg_user = os.environ.get("POSTGRES_USER", "postgres").strip() or "postgres"
        _pg_password = os.environ.get("POSTGRES_PASSWORD", "")
        _url_sslmode = None

    _is_remote_pg = _pg_host not in ("localhost", "127.0.0.1", "postgres")
    _is_tx_pooler = (
        _pg_port == "6543"
        or os.environ.get("POSTGRES_DISABLE_SERVER_SIDE_CURSORS", "").strip().lower() == "true"
    )

    _pg_options = {}
    if _is_remote_pg:
        _pg_options["sslmode"] = _url_sslmode or os.environ.get("POSTGRES_SSLMODE", "require")
    if _is_tx_pooler and _HAS_PSYCOPG3:
        _pg_options["prepare_threshold"] = None

    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": _pg_name,
            "USER": _pg_user,
            "PASSWORD": _pg_password,
            "HOST": _pg_host,
            "PORT": _pg_port,
            "CONN_MAX_AGE": 0 if _is_tx_pooler else 60,
            "DISABLE_SERVER_SIDE_CURSORS": _is_tx_pooler,
            "OPTIONS": _pg_options,
        }
    }
else:
    if (
        not _EXPLICIT_SQLITE
        and _RAW_PG_HOST
        and _RAW_PG_HOST not in ("localhost", "127.0.0.1", "postgres")
        and "test" not in sys.argv
    ):
        print(
            "WARNING: POSTGRES_HOST is set, but Django is falling back to SQLite. "
            f"DB_ENGINE={_DB_ENGINE!r}, psycopg_installed={_HAS_PSYCOPG}. "
            "Set DB_ENGINE=postgresql (or DATABASE_URL) and install psycopg/psycopg2-binary.",
            file=sys.stderr,
        )
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": Path(os.environ.get("SQLITE_PATH", str(BASE_DIR / "db.sqlite3"))),
        }
    }

# Caching (Redis via django-redis when configured & available, LocMemCache fallback)
REDIS_URL = os.environ.get("REDIS_URL", "")
_HAS_DJANGO_REDIS = importlib.util.find_spec("django_redis") is not None

if REDIS_URL and _HAS_DJANGO_REDIS:
    CACHES = {
        "default": {
            "BACKEND": "django_redis.cache.RedisCache",
            "LOCATION": REDIS_URL,
            "OPTIONS": {
                "CLIENT_CLASS": "django_redis.client.DefaultClient",
                "IGNORE_EXCEPTIONS": True,
            },
            "KEY_PREFIX": "drishya",
        }
    }
else:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
            "LOCATION": "drishya-local-cache",
            "TIMEOUT": 300,
        }
    }

# Celery Configuration
_HAS_EXTERNAL_BROKER = bool(os.environ.get("CELERY_BROKER_URL") or REDIS_URL)
CELERY_BROKER_URL = os.environ.get("CELERY_BROKER_URL") or REDIS_URL or "memory://"
CELERY_RESULT_BACKEND = os.environ.get("CELERY_RESULT_BACKEND") or REDIS_URL or "cache+memory://"
CELERY_ACCEPT_CONTENT = ["json"]
CELERY_TASK_SERIALIZER = "json"
CELERY_RESULT_SERIALIZER = "json"
CELERY_TASK_ALWAYS_EAGER = (
    os.environ.get("CELERY_TASK_ALWAYS_EAGER", "false" if _HAS_EXTERNAL_BROKER else "true").lower() == "true"
    or "test" in sys.argv
)

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ],

    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],

    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.AnonRateThrottle",
        "Drishya.throttles.RoleBasedUserRateThrottle",
    ],

    "DEFAULT_THROTTLE_RATES": {
        "anon": "20/hour",
        "user": "100/hour",
        "student": "200/hour",
        "teacher": "500/hour",
        "librarian": "500/hour",
        "management": "1000/hour",
        "principal": "2000/hour",
        "meeting_sync": "6000/hour",
    },
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=30),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=1),
    "AUTH_HEADER_TYPES": ("Bearer",),
}

AUTH_USER_MODEL = "Users.User"

# Password validation
# https://docs.djangoproject.com/en/6.1/ref/settings/#auth-password-validators

AUTH_PASSWORD_VALIDATORS = [
    {
        'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',
    },
]


# Internationalization
# https://docs.djangoproject.com/en/6.1/topics/i18n/

LANGUAGE_CODE = 'en-us'

TIME_ZONE = 'UTC'

USE_I18N = True

USE_TZ = True


# Static files (CSS, JavaScript, Images)
# https://docs.djangoproject.com/en/6.1/howto/static-files/

# Static, Media & CDN Configuration
CDN_URL = os.environ.get("CDN_URL", "").rstrip("/")
STATIC_URL = f"{CDN_URL}/static/" if CDN_URL else "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

MEDIA_URL = f"{CDN_URL}/media/" if CDN_URL else "/media/"
MEDIA_ROOT = BASE_DIR / "media"


# Email Configuration (SMTP via env vars when provided, Console backend locally)
EMAIL_HOST = os.environ.get("EMAIL_HOST", "")
EMAIL_PORT = int(os.environ.get("EMAIL_PORT", "587"))
EMAIL_HOST_USER = os.environ.get("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = os.environ.get("EMAIL_HOST_PASSWORD", "")
EMAIL_USE_TLS = os.environ.get("EMAIL_USE_TLS", "true").lower() == "true"

if EMAIL_HOST and EMAIL_HOST_USER:
    EMAIL_BACKEND = os.environ.get(
        "EMAIL_BACKEND",
        "django.core.mail.backends.smtp.EmailBackend",
    )
else:
    EMAIL_BACKEND = os.environ.get(
        "EMAIL_BACKEND",
        "django.core.mail.backends.console.EmailBackend",
    )

DEFAULT_FROM_EMAIL = os.environ.get("DEFAULT_FROM_EMAIL", "Drishya Support <noreply@drishya.local>")
PASSWORD_RESET_TIMEOUT = 600  # 10 minutes
FRONTEND_URL = os.environ.get("FRONTEND_URL", "http://localhost:5173").rstrip("/")

# Optional TURN Relay Server Configuration for reliable WebRTC across strict NATs / mobile hotspots
TURN_URLS = os.environ.get("TURN_URLS", "").strip()
TURN_USERNAME = os.environ.get("TURN_USERNAME", "").strip()
TURN_CREDENTIAL = os.environ.get("TURN_CREDENTIAL", "").strip()

# LiveKit Cloud WebRTC Configuration (never hardcode keys or fall back to fake defaults)
LIVEKIT_URL = os.environ.get("LIVEKIT_URL", "").strip()
LIVEKIT_API_KEY = os.environ.get("LIVEKIT_API_KEY", "").strip()
LIVEKIT_API_SECRET = os.environ.get("LIVEKIT_API_SECRET", "").strip()

_env_cors = [
    origin.strip().rstrip("/")
    for origin in os.environ.get("CORS_ALLOWED_ORIGINS", "").split(",")
    if origin.strip()
]
if FRONTEND_URL and FRONTEND_URL not in _env_cors:
    _env_cors.append(FRONTEND_URL)
if DEBUG:
    for _local_origin in ("http://localhost:5173", "http://127.0.0.1:5173"):
        if _local_origin not in _env_cors:
            _env_cors.append(_local_origin)

# api_key = os.environ.get("OPENAI_API_KEY", "").strip()

api_key = os.environ.get("GEMINI_API_KEY", "").strip()

CORS_ALLOW_ALL_ORIGINS = True
CORS_ALLOWED_ORIGINS = _env_cors
CSRF_TRUSTED_ORIGINS = _env_cors