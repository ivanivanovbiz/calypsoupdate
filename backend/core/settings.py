from datetime import timedelta
from pathlib import Path
from environs import Env
import os
from cryptography.fernet import Fernet
from corsheaders.defaults import default_headers

CORS_ALLOW_HEADERS = list(default_headers) + [
    "authorization",
]
CORS_ALLOWED_METHODS = ["GET","POST","PUT","PATCH","DELETE","OPTIONS"]
CSRF_TRUSTED_ORIGINS = ["https://calypso.gold", "https://trade.calypso.gold",
                        "https://admin.calypso.gold", "https://merchant.calypso.gold",
                        "https://superadmin.calypso.gold", "https://id.calypso.gold"]
# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent
env = Env()
env.read_env()
TELEGRAM_BOT_TOKEN = env.str("TELEGRAM_BOT_TOKEN")
CALYPSO_PARTNER_CALLBACK_URI = env.str(
    "CALYPSO_PARTNER_CALLBACK_URI",
    "https://calypso.gold/api/v1/partners/webhook/",
)

# Quick-start development settings - unsuitable for production
# See https://docs.djangoproject.com/en/5.2/howto/deployment/checklist/

# SECURITY WARNING: keep the secret key used in production secret!
SECRET_KEY = 'django-insecure-jdk$c!(xl-ny(=+7g8m&+o61(kw9&9v8kf0sci1vwez%c@$0z4'

# SECURITY WARNING: don't run with debug turned on in production!
DEBUG = True

ALLOWED_HOSTS = ['*']
CALYPSO_PUBLIC_BASE_URL = env.str(
    "CALYPSO_PUBLIC_BASE_URL",
    "https://calypso.gold",
)
CALYPSO_FLOW_URL = env.str(
    "CALYPSO_FLOW_URL",
    "https://calypso.gold",
)


# Application definition
ENCRYPTION_KEY = 'y0uTqUA8Es8-1rw0TucZ9NNh765dARnIphklXB8oXtY='

# print(ENCRYPTION_KEY)
INSTALLED_APPS = [
    'jazzmin',
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',

    # modules
    'drf_yasg',
    "corsheaders",
    'rest_framework',
    'rest_framework_simplejwt',
    'django_prometheus',
    'django_filters',
    
    # apps
    'apps.settings',
    'apps.users',
    'apps.notifications',
    'apps.wallet',
    'apps.reports',
    'apps.integration',
    # 'apps.wallet.apps.WalletsConfig',
]
LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'handlers': {
        'file': {
            'level': 'INFO',
            'class': 'logging.FileHandler',
            'filename': 'user_actions.log',
        },
    },
    'loggers': {
        'user_actions': {
            'handlers': ['file'],
            'level': 'INFO',
            'propagate': True,
        },
    },
}

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    'django_prometheus.middleware.PrometheusBeforeMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
    'django_prometheus.middleware.PrometheusAfterMiddleware',
    'apps.users.middleware.UserActionLoggingMiddleware',
]
ROOT_URLCONF = 'core.urls'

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

WSGI_APPLICATION = 'core.wsgi.application'


# Database
# https://docs.djangoproject.com/en/5.2/ref/settings/#databases

# DATABASES = {
#     'default': {
#         'ENGINE': 'django_prometheus.db.backends.sqlite3',
#         'NAME': BASE_DIR / 'db.sqlite3',
#     }
# }


DATABASES = {
    'default': {
        'ENGINE': 'django_prometheus.db.backends.postgresql',
        'NAME': 'calypso',
        'USER': 'calypso_user',
        'PASSWORD': env.str("DB_PASSWORD"),
        'HOST': '127.0.0.1',
        'PORT': '5432',
        'CONN_MAX_AGE': 300,   # пул соединений 
        'ATOMIC_REQUESTS': True,
    }
}

# Password validation
# https://docs.djangoproject.com/en/5.2/ref/settings/#auth-password-validators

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

REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
        "rest_framework.authentication.SessionAuthentication",
    ],
    'DEFAULT_SCHEMA_CLASS': 'rest_framework.schemas.coreapi.AutoSchema',
    'DEFAULT_PAGINATION_CLASS': 'api.users.pagination.StandardResultsSetPagination',
}

AUTHENTICATION_BACKENDS = [
    'django.contrib.auth.backends.ModelBackend',
]
SIMPLE_JWT = {
    # Обычный access_token (не изменяем)
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=3000),
    # По умолчанию refresh_token живёт 1 день
    'REFRESH_TOKEN_LIFETIME': timedelta(days=1),
    'ROTATE_REFRESH_TOKENS': False,  # Не менять refresh_token при каждом обновлении
    'BLACKLIST_AFTER_ROTATION': True,
}


CORS_ALLOW_ALL_ORIGINS = True

CORS_ALLOWED_ORIGINS = [
    "http://127.0.0.1:3000",
    "http://127.0.0.1:8000",
    "http://localhost:5173",
    "http://localhost:5174",
    "http://localhost:5501",
    'http://127.0.0.1:5501',
    "http://127.0.0.1:5500", 
    "http://superadmin.calypso.gold",
    "https://superadmin.calypso.gold",
    "http://admin.calypso.gold", 
    "https://admin.calypso.gold",
    "http://trade.calypso.gold",
    "https://trade.calypso.gold",
    "http://id.calypso.gold",
    "https://id.calypso.gold",
    "https://merchant.calypso.gold",
    "http://merchant.calypso.gold",
    
    # "http://127.0.0.1:5500/",
    "https://b6fe-146-120-231-34.ngrok-free.app"
]


# CORS_ALLOW_METHODS = [
#     "DELETE",
#     "GET",
#     "OPTIONS",
#     "PATCH",
#     "POST",
#     "PUT",
# ]


# Internationalization
# https://docs.djangoproject.com/en/5.2/topics/i18n/

LANGUAGE_CODE = 'ru-RU'

TIME_ZONE = 'Europe/Moscow'

USE_I18N = True

USE_TZ = True


# Static files (CSS, JavaScript, Images)
# https://docs.djangoproject.com/en/5.2/howto/static-files/

STATIC_URL = 'static/'
STATICFILES_DIRS = [
    os.path.join(BASE_DIR, 'static')
]
STATIC_ROOT = os.path.join(BASE_DIR, 'staticfiles/')
MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"

# Default primary key field type
# https://docs.djangoproject.com/en/5.2/ref/settings/#default-auto-field

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'
AUTH_USER_MODEL = 'users.User'
# Fernet settings
FERNET_SECRET_KEY = Fernet.generate_key()


USE_X_FORWARDED_HOST = True
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')


CELERY_BROKER_URL = 'redis://127.0.0.1:6379/0'  # URL для Redis (по умолчанию)
CELERY_RESULT_BACKEND = 'redis://127.0.0.1:6379/0' # Куда сохранять результаты задач
CELERY_ACCEPT_CONTENT = ['json']
CELERY_TASK_SERIALIZER = 'json'
CELERY_RESULT_SERIALIZER = 'json'
CELERY_BEAT_SCHEDULE = {
    "expire-stale-payment-requests-every-minute": {
        "task": "apps.integration.tasks.expire_stale_payment_requests",
        "schedule": timedelta(minutes=1),
    },
}
CELERY_TIMEZONE = 'Asia/Bishkek' # Установите ваш часовой пояс, например, 'Asia/Bishkek' для Оша
CELERY_ENABLE_UTC = False # Если ваш CELERY_TIMEZONE не UTC, установите False

# Optional: Celery Beat для периодических задач
# CELERY_BEAT_SCHEDULE = {
#     "expire-overdue-payments-every-minute": {
#         "task": "apps.integration.tasks.expire_payment_request",
#         "schedule": timedelta(minutes=1),
#     },
# }

LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'handlers': {
        'file': {
            'level': 'INFO',
            'class': 'logging.FileHandler',
            'filename': f"{BASE_DIR}/debug.log",
        },
        'console': {
            'class': 'logging.StreamHandler',
        },
    },
    'loggers': {
        '': {  # root logger
            'handlers': ['file', 'console'],
            'level': 'INFO',
            'propagate': True,
        },
    },
}

# === TRON mainnet ===
TRON_NETWORK = "mainnet"
TRON_API_BASE = "https://api.trongrid.io"        # TronGrid mainnet
TRON_API_KEY = ""                                 # рекомендую использовать TronGrid Pro ключ из ENV

# Контракт USDT (TRC20) — MAINNET
TRON_USDT_CONTRACT = "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t"

# Приёмный адрес в MAINNET — ЗАМЕНИ на свой реальный base58 (начинается с 'T')
TRON_RECEIVE_ADDRESS = "TQrAHhy1GYf6mj2zhzbFebg9sqEJTWfVkz"
# TRON_RECEIVE_ADDRESS = "TCwr375rs4bZcFLrtVuc8QDbD15vqhoSmr"

# На проде держим выше порог подтверждений
TRON_MIN_CONFIRMATIONS = 20

# Срок жизни интента депозита (мин)
DEPOSIT_EXPIRES_MIN = 120

# Обозреватель транзакций/адресов — MAINNET
TRONSCAN_BASE = "https://tronscan.org"




TELEGRAM_WEBHOOK_URL = "https://calypso.gold/api/v1/telegram/webhook/"

TELEGRAM_WEBHOOK_SECRET = "rocketpay_secret"
