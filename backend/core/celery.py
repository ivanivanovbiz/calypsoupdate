# C:\Users\Актан\Desktop\rocketpay\backend\core\celery.py

import os
from celery import Celery

# Устанавливаем переменную окружения для настроек Django.
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'core.settings')

# Создаем экземпляр приложения Celery.
app = Celery('core')

# Загружаем конфигурацию Celery из Django settings.py
app.config_from_object('django.conf:settings', namespace='CELERY')

# Автоматически обнаруживать задачи во всех приложениях Django,
# перечисленных в INSTALLED_APPS, которые имеют файл tasks.py.
app.autodiscover_tasks()

# Опционально: базовая задача для отладки
@app.task(bind=True, ignore_result=True)
def debug_task(self):
    print(f'Request: {self.request!r}')

# =========================================================================
# !!! ВАЖНО: Добавьте этот блок для корректной работы на Windows !!!
# =========================================================================
if __name__ == '__main__':
    # Если вы запускаете celery worker (или beat) как скрипт напрямую,
    # это гарантирует, что код внутри этого блока выполнится только один раз
    # в главном процессе, предотвращая проблемы с многопроцессностью на Windows.
    app.start()