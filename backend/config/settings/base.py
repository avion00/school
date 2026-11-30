"""
Base settings shared across all environments.

Environment-specific overrides live in dev.py / prod.py.
Config is driven by environment variables (django-environ) so the same code
runs on SQLite locally and PostgreSQL in production without edits.
"""
from datetime import timedelta
from pathlib import Path

import environ
from corsheaders.defaults import default_headers as default_cors_headers

# backend/  (manage.py lives here)
BASE_DIR = Path(__file__).resolve().parent.parent.parent

env = environ.Env(DEBUG=(bool, False))
environ.Env.read_env(BASE_DIR / ".env")

# ---------------------------------------------------------------------------
# Core
# ---------------------------------------------------------------------------
SECRET_KEY = env("DJANGO_SECRET_KEY", default="dev-insecure-secret-change-me")
DEBUG = env("DEBUG")
ALLOWED_HOSTS = env.list("ALLOWED_HOSTS", default=["localhost", "127.0.0.1"])

DJANGO_APPS = [
    "daphne",  # ASGI runserver (HTTP + WebSockets); must precede staticfiles
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
]
THIRD_PARTY_APPS = [
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "corsheaders",
    "django_filters",
    "drf_spectacular",
]
LOCAL_APPS = [
    "apps.core",
    "apps.accounts",
    "apps.rbac",
    "apps.audit",
    "apps.academics",
    "apps.guardians",
    "apps.students",
    "apps.teachers",
    "apps.attendance",
    "apps.exams",
    "apps.fees",
    "apps.timetable",
    "apps.communications",
    "apps.messaging",
    "apps.files",
    "apps.lms",
    "apps.finance",
    "apps.helpdesk",
    "apps.orgsettings",
    "apps.reports",
    "apps.portal",
]
INSTALLED_APPS = DJANGO_APPS + THIRD_PARTY_APPS + LOCAL_APPS

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "apps.core.middleware.RequestContextMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

# ---------------------------------------------------------------------------
# Database  (SQLite by default; set DATABASE_URL for PostgreSQL)
# ---------------------------------------------------------------------------
if env("DATABASE_URL", default=""):
    DATABASES = {"default": env.db("DATABASE_URL")}
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }

# ---------------------------------------------------------------------------
# Auth & passwords
# ---------------------------------------------------------------------------
AUTH_USER_MODEL = "accounts.User"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
     "OPTIONS": {"min_length": 10}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# Argon2 first, per the security blueprint (school.md §11.1).
PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.Argon2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2SHA1PasswordHasher",
    "django.contrib.auth.hashers.BCryptSHA256PasswordHasher",
]

# ---------------------------------------------------------------------------
# i18n / time
# ---------------------------------------------------------------------------
LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True

# ---------------------------------------------------------------------------
# Static
# ---------------------------------------------------------------------------
STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

# Uploads are private: never add MEDIA_URL to urls.py — files are served only
# through the permission-checked /api/v1/files/<id>/download/ endpoint.
MEDIA_ROOT = Path(env("MEDIA_ROOT", default=str(BASE_DIR / "media")))
FILE_UPLOAD_MAX_MB = env.int("FILE_UPLOAD_MAX_MB", default=10)
DATA_UPLOAD_MAX_MEMORY_SIZE = 12 * 1024 * 1024
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# ---------------------------------------------------------------------------
# Django REST Framework
# ---------------------------------------------------------------------------
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "apps.accounts.authentication.CookieJWTAuthentication",
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": (
        "rest_framework.permissions.IsAuthenticated",
    ),
    "DEFAULT_PAGINATION_CLASS": "apps.core.pagination.DefaultPagination",
    "PAGE_SIZE": 25,
    "DEFAULT_FILTER_BACKENDS": (
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ),
    "DEFAULT_SCHEMA_CLASS": "apps.core.schema.AutoSchema",
    "EXCEPTION_HANDLER": "apps.core.exceptions.exception_handler",
    "DEFAULT_THROTTLE_CLASSES": (
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
    ),
    "DEFAULT_THROTTLE_RATES": {"anon": "30/min", "user": "1000/min", "auth": "10/min"},
    # Same proxy trust as get_client_ip (TRUSTED_PROXY_COUNT below).
    "NUM_PROXIES": env.int("TRUSTED_PROXY_COUNT", default=0),
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=15),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "UPDATE_LAST_LOGIN": True,
    "AUTH_HEADER_TYPES": ("Bearer",),
}

# JWT delivered via HttpOnly cookies (school.md §11.1 / §17).
AUTH_COOKIE_ACCESS = "access_token"
AUTH_COOKIE_REFRESH = "refresh_token"
AUTH_COOKIE_SECURE = env.bool("AUTH_COOKIE_SECURE", default=False)
AUTH_COOKIE_SAMESITE = env("AUTH_COOKIE_SAMESITE", default="Lax")
AUTH_COOKIE_DOMAIN = env("AUTH_COOKIE_DOMAIN", default=None)
AUTH_COOKIE_PATH = "/"

SPECTACULAR_SETTINGS = {
    "TITLE": "School Management SaaS API",
    "DESCRIPTION": "Multi-tenant school management platform API.",
    "VERSION": "0.1.0",
    "SERVE_INCLUDE_SCHEMA": False,
    # Registers the cookie/JWT auth scheme extension.
    "EXTENSIONS_TO_LOAD": ["apps.core.schema"],
    # Many models have a `status` field; give each choice set a stable name.
    "ENUM_NAME_OVERRIDES": {
        "StudentStatusEnum": "apps.students.models.Student.Status",
        "GuardianStatusEnum": "apps.guardians.models.Guardian.Status",
        "TeacherStatusEnum": "apps.teachers.models.Teacher.Status",
        "StaffAttendanceStatusEnum": "apps.teachers.models.StaffAttendance.Status",
        "AttendanceStatusEnum": "apps.attendance.models.Attendance.Status",
        # active / inactive / suspended (classes and routine entries share it)
        "ActiveInactiveSuspendedEnum": "apps.academics.models.ClassLevel.Status",
        "SubjectStatusEnum": "apps.academics.models.Subject.Status",
        "SyllabusUnitStatusEnum": "apps.academics.models.SyllabusUnit.Status",
        "ExamStatusEnum": "apps.exams.models.Exam.Status",
        "InvoiceStatusEnum": "apps.fees.models.Invoice.Status",
        "FeeDiscountStatusEnum": "apps.fees.models.FeeDiscount.Status",
        "NoticeStatusEnum": "apps.communications.models.Notice.Status",
        "NoticeCategoryEnum": "apps.communications.models.Notice.Category",
        "NotificationCategoryEnum": "apps.communications.models.Notification.Category",
        "SubjectCategoryEnum": "apps.academics.models.Subject.Category",
        "TicketStatusEnum": "apps.helpdesk.models.Ticket.Status",
        "TicketCategoryEnum": "apps.helpdesk.models.Ticket.Category",
        "ExpenseStatusEnum": "apps.finance.models.Expense.Status",
        "ExpenseCategoryEnum": "apps.finance.models.Expense.Category",
        "VendorCategoryEnum": "apps.finance.models.Vendor.Category",
        "PayrollRunStatusEnum": "apps.finance.models.PayrollRun.Status",
        "AssignmentStatusEnum": "apps.lms.models.Assignment.Status",
        "SubmissionStatusEnum": "apps.lms.models.Submission.Status",
        "LessonPlanStatusEnum": "apps.lms.models.LessonPlan.Status",
    },
}

# ---------------------------------------------------------------------------
# CORS / CSRF  (frontend dev server at :5173)
# ---------------------------------------------------------------------------
CORS_ALLOWED_ORIGINS = env.list(
    "CORS_ALLOWED_ORIGINS", default=["http://localhost:5173", "http://127.0.0.1:5173"]
)
CORS_ALLOW_CREDENTIALS = True
# X-School-ID: the SPA's school switcher (apps.core.tenancy).
CORS_ALLOW_HEADERS = (*default_cors_headers, "x-school-id")
CSRF_TRUSTED_ORIGINS = env.list(
    "CSRF_TRUSTED_ORIGINS", default=["http://localhost:5173", "http://127.0.0.1:5173"]
)

# ---------------------------------------------------------------------------
# Domain rules
# ---------------------------------------------------------------------------
# Users without attendance.manage.all may only enter/edit attendance this many
# days back (school.md §7.8: past attendance is locked).
# (Fallback only: each school sets attendance.lock_after_days in its settings.)
ATTENDANCE_EDIT_WINDOW_DAYS = env.int("ATTENDANCE_EDIT_WINDOW_DAYS", default=7)

# Sign-in throttling (apps.accounts.login_guard): failures from *untrusted*
# clients across all IPs before the account is blocked for new devices. Trusted
# devices (signed in before) and per-IP limits use the school's security settings.
LOGIN_UNTRUSTED_ACCOUNT_LIMIT = env.int("LOGIN_UNTRUSTED_ACCOUNT_LIMIT", default=20)

# Reverse proxies in front of the app that append to X-Forwarded-For (Caddy = 1).
# The client IP is taken that many hops from the right; 0 trusts REMOTE_ADDR only,
# so a client cannot spoof its IP (which keys sign-in throttling and audit logs).
TRUSTED_PROXY_COUNT = env.int("TRUSTED_PROXY_COUNT", default=0)

# Where password-reset links point (the SPA route that accepts uid + token).
FRONTEND_URL = env("FRONTEND_URL", default="http://127.0.0.1:5173")
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", default="no-reply@school.local")

# ---------------------------------------------------------------------------
# Channels (WebSockets). In-memory layer works for a single dev process; set
# REDIS_URL in production so events reach sockets on every worker.
# ---------------------------------------------------------------------------
if env("REDIS_URL", default=""):
    CHANNEL_LAYERS = {
        "default": {
            "BACKEND": "channels_redis.core.RedisChannelLayer",
            "CONFIG": {"hosts": [env("REDIS_URL")]},
        }
    }
else:
    CHANNEL_LAYERS = {"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}}
