

import os

if os.environ.get("SKIP_CELERY_IMPORT") == "1":
    celery_app = None
else:
    from .celery import app as celery_app

__all__ = ("celery_app",)
