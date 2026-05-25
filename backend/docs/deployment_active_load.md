# Инструкция по деплою оптимизации BankDetailsExternalView

Поскольку мы изменили структуру базы данных (добавили колонку `active_load` в таблицу `BankDetails`) и изменили логику фильтрации, деплой на боевой сервер должен пройти в несколько шагов, чтобы не сломать выдачу реквизитов для существующих активных заявок.

## Шаг 1: Обновление кода
1. Остановите воркеры (Celery) и основной процесс Django (Gunicorn/Uvicorn), чтобы во время миграции не создавались новые заявки. Если даунтайм недопустим, можно не останавливать процессы, но есть риск, что пара заявок "проскочит" между шагами 2 и 3 с неправильным подсчетом `active_load`.
2. Сделайте `git pull` (или загрузите новые файлы `views.py`, `models.py`, `signals.py`, `middleware.py` и папку `migrations`).

## Шаг 2: Применение миграции (Добавление колонки)
Выполните команду для обновления схемы базы данных. Это добавит колонку `active_load` типа `Decimal(18,2)` со значением `0.00` по умолчанию.

```bash
python manage.py migrate users
```

> **Важно:** Сразу после этого шага все реквизиты будут считать свою активную нагрузку равной `0.00`.

## Шаг 3: Пересчет существующих активных заявок (ОБЯЗАТЕЛЬНО)
Так как на момент деплоя в базе данных уже наверняка есть заявки со статусом `pending`, `processing` или `appeal`, колонка `active_load` у их реквизитов не может быть равна нулю!

Вам нужно зайти в консоль Django (Shell) и запустить скрипт, который высчитает нагрузку для **каждого** реквизита на основе текущих данных и запишет ее в новую колонку.

1. Откройте shell:
```bash
python manage.py shell
```

2. Вставьте и выполните следующий код:
```python
from django.db.models import Sum
from apps.users.models import BankDetails
from apps.integration.models import PaymentRequest, ACTIVE_PAYMENT_STATUSES
from decimal import Decimal

print("Начинаем пересчет active_load для всех реквизитов...")

# 1. Сбрасываем всё в 0, на всякий случай
BankDetails.objects.update(active_load=Decimal("0.00"))

# 2. Ищем все реквизиты, на которых сейчас висят активные заявки
active_bds = PaymentRequest.objects.filter(
    status__in=ACTIVE_PAYMENT_STATUSES,
    bank_details__isnull=False
).values('bank_details_id').annotate(
    total=Sum('amount')
)

updated_count = 0
for data in active_bds:
    bd_id = data['bank_details_id']
    total_load = Decimal(data['total'] or 0).quantize(Decimal("0.01"))
    
    # Записываем правильное значение в реквизит
    BankDetails.objects.filter(pk=bd_id).update(active_load=total_load)
    updated_count += 1

print(f"Готово! Пересчитана нагрузка для {updated_count} реквизитов.")
exit()
```

## Шаг 4: Перезапуск приложения
Обязательно перезапустите процессы Django и Celery, чтобы они подхватили новые файлы, включая `signals.py`, который теперь будет поддерживать `active_load` в актуальном состоянии.

```bash
sudo systemctl restart gunicorn # или ваша команда перезапуска
sudo systemctl restart celery
```

## Как проверить, что всё работает?
1. Перейдите в админ-панель Django.
2. Откройте любой реквизит, на котором висят неоплаченные заявки.
3. Убедитесь, что поле `Текущая активная нагрузка (RUB)` заполнено правильной суммой, а не `0.00`.
4. Сделайте тестовый вызов API `GET /api/v1/bank-details/` и убедитесь, что ответ приходит за миллисекунды.
