# RocketPay Backend: документация проекта

Документ описывает backend-проект целиком: структуру Django-приложений, основные модели, API, фоновые задачи, платежные сценарии, интеграции с провайдерами, кошелек USDT/TRON, отчеты и эксплуатационные детали.

## 1. Назначение системы

RocketPay backend - это Django/DRF API для платежной платформы с несколькими типами участников:

- **superadmin/admin** управляют пользователями, мерчантами, методами, партнерами, реквизитами, отчетами и аналитикой.
- **worker** предоставляет банковские реквизиты, держит USDT-депозит/залог и получает долю за успешные заявки.
- **merchant** создает платежные заявки через API, получает реквизиты или перенаправление на партнера, принимает callback о статусах.
- **partner/provider** принимает делегированные заявки и шлет webhook об изменении статуса.
- **user** базовая роль для обычных пользователей.

Главный домен системы - pay-in заявки в RUB с расчетом через курс USDT/RUB, контролем лимитов реквизитов, депозитов worker-ов, комиссий мерчанта и партнера.

## 2. Технологический стек

- Django 5.2, Django REST Framework.
- JWT-аутентификация через `rest_framework_simplejwt`.
- API token authentication для мерчантских интеграций.
- PostgreSQL через `django_prometheus.db.backends.postgresql`.
- Redis как broker/result backend для Celery.
- Celery для callback-ов, истечения заявок и синхронизации партнерских статусов.
- Swagger/ReDoc через `drf_yasg`.
- Prometheus metrics через `django_prometheus`.
- Telegram bot/webhook для уведомлений.
- TRON/TRC20 USDT для депозитов.

## 3. Точки входа

Основной URLConf: `core/urls.py`.

- `/admin/` - Django admin.
- `/api/v1/swagger/` - Swagger UI.
- `/api/v1/redoc/` - ReDoc.
- `/monitoring/` - Prometheus metrics.
- `/api/v1/` - основной API.

Важно: `apps.integration.urls` подключается отдельно тоже под `/api/v1/`, поэтому интеграционные endpoints находятся на том же уровне, например `/api/v1/bank-details/`, `/api/v1/partners/webhook/`.

## 4. Настройки и инфраструктура

Файл: `core/settings.py`.

Ключевые настройки:

- `AUTH_USER_MODEL = "users.User"`.
- `DATABASES.default` использует PostgreSQL database `calypso`, user `calypso_user`, password из `DB_PASSWORD`.
- `ATOMIC_REQUESTS = True`: каждый HTTP-запрос оборачивается в транзакцию БД. Поэтому внешние side effects, например Celery callback после webhook, лучше ставить через `transaction.on_commit`.
- `CELERY_BROKER_URL = redis://127.0.0.1:6379/0`.
- `CELERY_RESULT_BACKEND = redis://127.0.0.1:6379/0`.
- `CELERY_TIMEZONE = Asia/Bishkek`, `CELERY_ENABLE_UTC = False`.
- `CORS_ALLOW_ALL_ORIGINS = True`.
- `USE_TZ = True`, `TIME_ZONE = Europe/Moscow`.
- TRON настройки: `TRON_API_BASE`, `TRON_USDT_CONTRACT`, `TRON_RECEIVE_ADDRESS`, `TRON_MIN_CONFIRMATIONS`, `DEPOSIT_EXPIRES_MIN`.

Логи:

- Основной backend лог пишется в `debug.log`.
- Middleware логирует request/response через root logger.
- Исторически есть настройка `user_actions.log`, но ниже в settings `LOGGING` переопределяется на `debug.log`.

## 5. Структура проекта

```text
core/                  Django settings, URLConf, WSGI/ASGI, Celery app
api/                   API-модули, которые агрегируют app-level views
apps/users/            Пользователи, роли, реквизиты, allowed IP, банковские транзакции
apps/integration/      Мерчанты, платежные заявки, партнеры, провайдеры, webhook/callback
apps/wallet/           TRON/USDT кошелек, депозиты, выводы
apps/notifications/    Telegram bot, уведомления, настройки webhook
apps/reports/          Отчеты, legacy appeal model, экспорт
apps/settings/         Заготовка для системных настроек
docs/                  Проектная и интеграционная документация
```

## 6. API aggregator

Файл: `api/endpoints.py`.

Под `/api/v1/` подключаются:

- `/transactions/` - единая лента платежных и партнерских транзакций.
- `/telegram/` - Telegram webhook, уведомления, bot token.
- `/users/` - пользователи, auth, реквизиты, allowed IP.
- `/wallet/` - USDT wallet/deposits/withdrawals.
- `/reports/` - отчеты и legacy analytics.
- `/analytics/` - dashboard analytics.

## 7. Приложение `apps.users`

### Назначение

Хранит пользователей, роли, банковские реквизиты worker-ов, allowed IP, action logs и простые банковские транзакции.

### Основные модели

`User`

- Кастомный пользователь без `username`; логин через `email`.
- Роли: `superadmin`, `admin`, `worker`, `merchant`, `partner`, `user`.
- Поля worker-финансов: `usdt_collateral`, `usdt_deposit`, `deposit_target_usdt`, `usdt_debt`, `worker_share`, `total_worked_amount`, `percent`.
- `allowed_method_types` ограничивает worker-а по методам (`c2c`, `sbp`).
- `short_id` - уникальный 4-значный ID, генерируется при сохранении.
- Методы:
  - `apply_topup_usdt(amount)` распределяет пополнение сначала в залог, остаток в рабочий депозит.
  - `accrue_debt(amount)` увеличивает долг.
  - `release_debt(amount)` уменьшает долг без ухода ниже нуля.
  - `available_working_balance` = `usdt_deposit - usdt_debt`.

`BankDetails`

- Банковские реквизиты worker-а.
- Поддерживает account number, card number, phone SBP.
- Лимиты:
  - `txn_min_limit`, `txn_max_limit` - лимиты одной транзакции.
  - `max_limit` - общий лимит реквизита, `0` означает безлимит.
  - `limit_fill` - сколько уже проведено.
  - `active_load` - денормализованная сумма активных заявок.
- Статусы/служебные поля: `status`, `is_busy`, `is_deleted`, `expires_at`, `last_used_at`.
- `token` хранится зашифрованно, `token_hash` используется для поиска.
- Ограничения БД проверяют неотрицательные лимиты и наличие хотя бы одного идентификатора.

`LoginLog`

- Логи входа пользователя.

`UserActionLog`

- Логи действий пользователя из middleware.

`AllowedIP`

- IP-адреса, разрешенные для пользователя.

`Transaction`

- Внутренние банковские транзакции между реквизитами.
- `profit` считается как `amount * sender.user.percent / 100`.

### API

Файл: `api/users/endpoints.py`.

- `POST /api/v1/users/token/` - JWT login.
- `POST /api/v1/users/token/refresh/` - refresh.
- `POST /api/v1/users/register/` - регистрация.
- `POST /api/v1/users/generate_password/` - пересоздать пароль.
- `POST /api/v1/users/change_password/` - смена пароля.
- `GET /api/v1/users/auth/logs/` - логи входов.
- `/api/v1/users/bank_details/` - CRUD реквизитов.
- `/api/v1/users/view/` - CRUD/list пользователей.
- `/api/v1/users/ip/` - CRUD allowed IP.
- `/api/v1/users/transactions/` - банковские транзакции.
- `POST /api/v1/users/transactions/<uuid>/confirm/` - подтверждение транзакции.
- `POST /api/v1/users/<id>/toggle-status/` - online/offline toggle.

## 8. Приложение `apps.integration`

### Назначение

Главное приложение платежной платформы: мерчанты, методы, платежные заявки, апелляции, API-токены, партнеры/провайдеры, webhook-и и callback-и.

### Основные модели

`MethodType`

- Тип метода оплаты, например `c2c`, `sbp`.

`MerchantMethod`

- Набор методов и настройки мерчанта:
  - `method_types`;
  - `display_name`;
  - `currency`;
  - `payin_fee_pct`;
  - `rate_provider`;
  - crypto wallet fields.

`Merchant`

- Профиль мерчанта.
- `merchant_id` UUID.
- Связан с user role `merchant`.
- Имеет `balance`, `secret_key`, `callback_url`, `method`.
- `assigned_workers` и `assigned_partners` задают приоритетную маршрутизацию.
- `requisite_ttl_minutes` задает TTL выдаваемых реквизитов/заявок.

`PaymentRequest`

- Основная заявка платежа.
- Ключевые поля:
  - `payment_id` UUID;
  - `merchant`;
  - `bank_details` или `null`, если заявка делегирована партнеру;
  - `amount`, `currency`, `rate`;
  - `status`: `pending`, `approved`, `rejected`, `expired`, `paid`;
  - `confirmed`, `confirmed_at`;
  - `expires_at`, `reject_reason`;
  - snapshots: `worker_percent_at_confirm`, `merchant_fee_pct_snapshot`, `partner_fee_pct_snapshot`;
  - `profit_usdt`.
- `save()` ставит `expires_at` на 15 минут, если deadline не задан.
- `is_expired` проверяет `pending + expires_at <= now`.
- `mark_rejected_timeout()` теперь переводит просроченную заявку в `expired`.

`Appeal`

- Апелляция по `PaymentRequest`.
- Хранит `reason`, `status`, `frozen_amount_usdt`.

`APIToken`

- Bearer-token для мерчантского API.
- Имеет `scopes`: `read_bank_details`, `submit_payment`, `submit_appeal`.

`Partner`

- Партнер/провайдер, связан с user role `partner`.

`PartnerMethod`

- Настройки конкретного метода партнера:
  - `adapter_type`: `standard` или `aggrepay`;
  - `adapter_config`;
  - `api_url`, `api_key`, `callback_secret`;
  - `method_types`, `currency`, `commission_pct`.

`PartnerTransaction`

- Связь нашей `PaymentRequest` с внешней заявкой партнера.
- `payment_request` OneToOne.
- `external_payment_id`, `external_status`, `external_bank_details`.

### API и URL

Файл: `apps/integration/urls.py`.

Публичные/мерчантские:

- `GET /api/v1/bank-details/` - запросить реквизиты или делегировать заявку партнеру.
- `GET /api/v1/payments/<payment_id>/status/` - статус заявки.
- `POST /api/v1/appeals/submit/` - создать апелляцию.
- `POST /api/v1/tokens/create/` - создать API token.
- `GET /api/v1/tokens/` - список API token.
- `GET /api/v1/rates/` - гибридный курс.
- `POST /api/v1/partners/webhook/` - webhook от партнера/провайдера.

Админские/операторские:

- `/api/v1/merchants/` - CRUD мерчантов.
- `/api/v1/methods/` - CRUD merchant methods.
- `/api/v1/rate-providers/` - CRUD источников курса.
- `/api/v1/payments/` - CRUD/list платежных заявок.
- `/api/v1/appeals/` - CRUD апелляций.
- `/api/v1/merchant-payouts/` - выплаты мерчантам.
- `/api/v1/confirm-payment/` и `/api/v1/confirm-payment/<uuid>/` - ручное подтверждение.
- `/api/v1/reject-payment/<uuid>/` - ручное отклонение.
- `/api/v1/payments/auto-confirm/` - автоподтверждение по тексту.

Кабинет мерчанта:

- `/api/v1/merchants/me/`.
- `/api/v1/payments/me/`.
- `/api/v1/merchant/payments/`.
- `/api/v1/merchant/balance/`.
- `/api/v1/merchant/withdraw/`.

Партнерский кабинет:

- `/api/v1/partner/me/`.
- `/api/v1/partner/transactions/`.

Admin partner API:

- `/api/v1/admin/partners/`.
- `/api/v1/admin/partner-methods/`.
- `/api/v1/admin/partner-transactions/`.

### Authentication

`APITokenAuthentication`

- Ожидает `Authorization: Bearer <token>`.
- Находит `APIToken` и кладет его в `request.api_token`.

`HasAPITokenScope`

- Проверяет, что token имеет все scopes из `view.required_scopes`.

### Выдача реквизитов и маршрутизация платежа

Главный endpoint: `BankDetailsExternalView`.

Высокоуровневый поток:

1. Мерчант отправляет запрос с `sum`, `method`, опционально `senderBank`, `currency`, данными payer-а.
2. Backend определяет мерчанта по API token.
3. Проверяет, что метод доступен мерчанту.
4. Получает курс через `get_hybrid_rate`.
5. Ищет локальные `BankDetails`, которые:
   - активны;
   - не удалены;
   - worker online, не заблокирован, не удален;
   - не истекли по `expires_at`;
   - подходят по min/max transaction limit;
   - имеют свободный общий лимит: `max_limit == 0` или `max_limit >= active_load + requested_sum`;
   - подходят по `c2c`/`sbp`;
   - проходят ограничения worker-а по `allowed_method_types`;
   - не имеют конфликтующей активной заявки с той же суммой на тот же реквизит.
6. Если есть подходящий локальный worker-реквизит:
   - создается `PaymentRequest` с `bank_details`;
   - фиксируются курс, комиссии, snapshots;
   - планируется `expire_payment_request` на `expires_at`;
   - возвращаются реквизиты мерчанту.
7. Если локального реквизита нет или маршрутизация выбрала партнера:
   - выбирается `PartnerMethod`;
   - вызывается adapter `create_payment`;
   - создается локальный `PaymentRequest` с `bank_details = null`;
   - создается `PartnerTransaction`;
   - возвращается payload партнера.

### Partner adapters

Файлы:

- `apps/integration/adapters/base.py`.
- `apps/integration/adapters/standard.py`.
- `apps/integration/adapters/aggrepay.py`.
- `apps/integration/adapters/factory.py`.

`BasePartnerAdapter` задает контракт:

- `create_payment(amount, method, **kwargs)`.
- `get_status(partner_transaction)`.
- `submit_appeal(partner_transaction, reason, amount=None, **kwargs)`.
- `handle_webhook(request)`.

`StandardAdapter`

- Legacy RocketPay/Calypso-style partner API.
- Создание платежа через `/api/v1/bank-details/external`.
- Webhook signature: `X-Signature` = HMAC-SHA256 от raw body через `callback_secret`.

`AggrepayAdapter`

- Поддерживает legacy flow `/api/v1/payment/create` и v2 flow `/api/v2/payments`.
- Создает payload с `orderId`, `merchantId`, `amount`, `method`, `currency`, `callbackUri`, `successUri`, `failUri`, `payer`.
- Подписывает исходящие запросы заголовком `Signature`.
- Webhook signature: `Signature` = HMAC-SHA256 от raw body через `callback_secret`.
- Умеет доставать external id и status как с верхнего уровня JSON, так и из `result`, `data`, `payment`, `order`.

Статусы Aggrepay/standard нормализуются так:

```text
created    -> pending
pending    -> pending
in_check   -> pending
finished   -> paid
paid       -> paid
dispute    -> dispute
canceled   -> rejected
cancelled  -> rejected
expired    -> expired
failed     -> rejected
rejected   -> rejected
```

### Webhook от партнера

Endpoint: `POST /api/v1/partners/webhook/`.

Поток:

1. Принимается JSON body.
2. Из payload собираются все возможные external IDs: `payment_id`, `paymentId`, `orderId`, `order_id`, `id`; поиск идет и во вложенных объектах.
3. По одному из ID ищется `PartnerTransaction`.
4. По `PartnerMethod.adapter_type` выбирается adapter.
5. Adapter проверяет подпись и нормализует статус.
6. `PaymentRequest` обновляется:
   - статус;
   - сумма из `payload.amount`, если провайдер прислал новую сумму;
   - `confirmed/confirmed_at` для paid;
   - `profit_usdt`;
   - баланс мерчанта с учетом новой суммы или дельты, если paid-заявка уже была начислена.
7. `PartnerTransaction.external_status` обновляется.
8. Callback мерчанту планируется через `transaction.on_commit`.

События callback мерчанту:

```text
finished -> payment.paid
paid     -> payment.paid
expired  -> payment.expired
canceled -> payment.canceled
failed   -> payment.failed
dispute  -> payment.dispute
pending  -> payment.pending
```

### Callback мерчанту

Задача: `send_callback_task`.

Формирует JSON:

```json
{
  "event": "payment.paid",
  "payment_id": "...",
  "amount": "1000.00",
  "currency": "RUB",
  "status": "paid",
  "appeals": [],
  "created_at": "..."
}
```

Подпись:

- Header `X-Signature`.
- HMAC-SHA256 от canonical JSON body через `merchant.secret_key`.

Если HTTP-запрос к `merchant.callback_url` падает, задача retry-ится через 30 секунд.

### Истечение заявок

Задача: `expire_payment_request(payment_pk)`.

Работает, если заявка `pending`, `expires_at` задан и уже наступил.

Действия:

- Для локальной заявки освобождает долг worker-а.
- Ставит `PaymentRequest.status = expired`.
- Ставит `reject_reason = timeout`.
- Если есть `PartnerTransaction`, ставит `external_status = expired`.
- Планирует callback `payment.expired` после commit.

### Активная нагрузка реквизитов

Файл: `apps/integration/signals.py`.

Сигналы пересчитывают `BankDetails.active_load` как сумму активных заявок по реквизиту. Это ускоряет выбор кандидатов в `BankDetailsExternalView`.

## 9. Приложение `apps.wallet`

### Назначение

Работа с USDT/TRON:

- создание/хранение кошельков;
- отправка USDT;
- выводы;
- deposit intents;
- проверка TRC20 transfer по tx hash;
- зачисление пополнений worker-у.

### Модели

`Wallet`

- OneToOne к `User`.
- `address`, encrypted private key.
- `decrypt_private_key()`, `set_private_key()`.

`CryptoTransaction`

- Лог crypto-операций: `deposit`, `withdrawal`, `translation`.
- `amount`, `tx_hash`, `target_address`, `status`.

`WithdrawalRequest`

- Заявка на вывод USDT.

`UsdtTransactionsRequest`

- Legacy/отдельный тип заявки на USDT transaction request.

`Deposit`

- Deposit intent для TRON USDT.
- `base_amount` - базовая сумма.
- `expected_amount` - сумма с уникальным хвостом по `short_id`.
- `to_address`, `token_contract`, `network`.
- `status`: `pending`, `confirmed`, `rejected`, `expired`.
- tx fields: `tx_hash`, `tx_amount`, `tx_from`, `tx_confirmations`, `tx_timestamp`.

### API

Файл: `api/wallet/endpoints.py`.

- `GET /api/v1/wallet/balance/` - баланс пользователя: collateral, working deposit, debt, available balance.
- `POST /api/v1/wallet/send-usdt/` - отправить USDT.
- `/api/v1/wallet/deposits/`:
  - `POST /api/v1/wallet/deposits/intent/` - создать deposit intent.
  - `POST /api/v1/wallet/deposits/<id>/verify-tx/` - проверить tx hash.
- `/api/v1/wallet/transactions/` - crypto transactions.
- `/api/v1/wallet/withdrawals/` - withdrawal requests.
- `/api/v1/wallet/usdt_transactions_request/` - USDT transaction requests.

### Deposit verify flow

`DepositViewSet.verify_tx`:

1. Проверяет, что deposit еще не обработан.
2. Если `expires_at` прошел - помечает как `expired`.
3. Валидирует `tx_hash`.
4. Проверяет транзакцию в TRON:
   - tx success;
   - TRC20 Transfer по USDT contract;
   - recipient = `dep.to_address`;
   - amount = `dep.expected_amount`;
   - confirmations >= `TRON_MIN_CONFIRMATIONS`;
   - timestamp в допустимом окне.
5. При успехе:
   - сохраняет tx details;
   - помечает deposit `confirmed`;
   - вызывает `user.apply_topup_usdt(expected_amount)`.

## 10. Приложение `apps.notifications`

### Назначение

Telegram bot, уведомления пользователям и настройка webhook-а.

### Модели

`Notification`

- Уведомление пользователя: role/type, text, read flag.

`BotSettings`

- Singleton-настройка Telegram bot token.
- Кэширует token через Django cache.

### Сервисы

`WebhookManager`

- Применяет Telegram webhook.

`UpdateParser`

- Проверяет secret и парсит Telegram update.

`StartCommandService`

- Обрабатывает `/start`.

`TelegramGateway`

- Обертка над Telegram Bot API.

### API

Файл: `api/tg_notifications/endpoints.py`.

- `POST /api/v1/telegram/webhook/` - Telegram webhook.
- `POST /api/v1/telegram/notifications/` - создать notification.
- `/api/v1/telegram/bot-token/` - получить/обновить/удалить bot token.

## 11. Приложение `apps.reports`

### Назначение

Legacy reports, экспорт отчетов, action log API и отдельная модель appeal для USDT transaction requests.

### Модели

`apps.reports.models.Appeal`

- Апелляция по `UsdtTransactionsRequest`.
- Не путать с `apps.integration.models.Appeal`, которая относится к `PaymentRequest`.

### API

Файл: `api/reports/endpoints.py`.

- `GET /api/v1/reports/metrics/<id>/` - метрики пользователя.
- `GET /api/v1/reports/export/` - экспорт отчета JSON/CSV/XLSX.
- `GET /api/v1/reports/admin_analitic/` - legacy admin analytics.
- `GET /api/v1/reports/analytics/usdt/total/`.
- `GET /api/v1/reports/analytics/usdt/confirmed/`.
- `GET /api/v1/reports/analytics/appeals/total/`.
- `/api/v1/reports/user_action_log/` - action logs.
- `/api/v1/reports/appeals/` - reports app appeals.

## 12. Модуль `api.analytics`

### Назначение

Админская и employee-аналитика по заявкам, доходам, апелляциям и export Excel.

### Основные сервисы

Файл: `api/analytics/services.py`.

- `revenue_timeseries` - временной ряд дохода платформы.
- `revenue_total` - общий доход платформы.
- `applications_total` - количество заявок.
- `applications_by_status` - разрез заявок по статусам.
- `appeals_total`, `appeals_by_status`.
- `employees_income`, `employees_income_total`.
- `employee_turnover_sum`.
- `employee_income_sum`.
- `employee_last_deal_amount`.
- `employee_requests_stats`.
- `employee_income_series`.

Доход платформы считается как комиссия мерчанта минус доля worker-а; где возможно используются snapshots на момент подтверждения.

### API

Файл: `api/analytics/endpoints.py`.

- `/api/v1/analytics/admin/revenue/series/`.
- `/api/v1/analytics/admin/dashboard/`.
- `/api/v1/analytics/admin/employees/income/`.
- `/api/v1/analytics/admin/applications/statuses/`.
- `/api/v1/analytics/admin/appeals/statuses/`.
- `/api/v1/analytics/admin/export.xlsx`.
- `/api/v1/analytics/employee/summary`.
- `/api/v1/analytics/employee/income/series`.
- `/api/v1/analytics/employee/requests/stats`.

## 13. Единая лента транзакций

Файл: `api/transactions.py`.

Endpoint: `GET /api/v1/transactions/`.

Возвращает объединенный список `PaymentRequest` и `PartnerTransaction`.

Фильтры:

- `source` или `type`: `payment_request`, `partner_transaction`.
- `status`.
- `date_from`, `date_to`.

Права:

- admin/superadmin/staff видят все.
- merchant видит свои заявки.
- worker видит заявки на свои реквизиты.
- partner видит заявки своих `PartnerMethod`.

В ответ добавляются финансовые поля: worker percent, merchant fee, partner fee, worker/merchant/partner/platform profit.

## 14. Фоновые задачи

Файл: `apps/integration/tasks.py`.

`send_callback_task(payment_request_id, event)`

- Отправляет callback мерчанту.
- Подписывает body через `merchant.secret_key`.
- Retry через 30 секунд при ошибке HTTP.

`expire_payment_request(payment_pk)`

- Истечение заявки.
- Освобождение долга worker-а.
- Перевод статуса в `expired`.
- Callback `payment.expired`.

`expire_bank_details(bank_details_id)`

- Истечение реквизита.
- Если `expires_at` прошел, реквизит исключается из новых выдач.

`sync_partner_transactions()`

- Периодический fallback polling партнерских транзакций.
- Берет `external_status` в `pending/created`, старше 5 минут.
- Вызывает `adapter.get_status`.
- Обновляет `PartnerTransaction.external_status`.

Файл: `core/celery.py` создает Celery app и autodiscover tasks.

## 15. Основные бизнес-потоки

### 15.1. Мерчант получает реквизиты

```text
Merchant API token
  -> GET /api/v1/bank-details/?sum=...&method=...
  -> проверка token/scopes
  -> выбор курса
  -> поиск worker BankDetails
  -> создание PaymentRequest
  -> планирование expire_payment_request
  -> ответ с реквизитами
```

### 15.2. Заявка уходит партнеру

```text
Merchant request
  -> нет локального реквизита или выбран partner route
  -> PartnerMethod candidate
  -> adapter.create_payment()
  -> PaymentRequest(bank_details=null)
  -> PartnerTransaction(external_payment_id)
  -> ответ мерчанту с partner payload/url
```

### 15.3. Провайдер сообщает оплату

```text
Provider -> POST /api/v1/partners/webhook/
  -> verify Signature/X-Signature
  -> find PartnerTransaction by orderId/id/payment_id
  -> normalize status
  -> update PaymentRequest status/amount/profit
  -> update merchant balance
  -> update PartnerTransaction.external_status
  -> on_commit(send_callback_task)
```

### 15.4. Мерчант получает callback

```text
Celery send_callback_task
  -> read PaymentRequest from DB
  -> build JSON payload
  -> sign X-Signature with merchant.secret_key
  -> POST merchant.callback_url
  -> retry on error
```

### 15.5. Заявка истекает

```text
Celery ETA at PaymentRequest.expires_at
  -> if status pending and expired
  -> status = expired
  -> release worker debt for local payment
  -> PartnerTransaction.external_status = expired if exists
  -> callback payment.expired
```

### 15.6. Worker пополняет депозит

```text
POST /api/v1/wallet/deposits/intent/
  -> creates Deposit with unique expected_amount
Worker sends USDT TRC20
POST /api/v1/wallet/deposits/<id>/verify-tx/
  -> verify chain tx
  -> mark deposit confirmed
  -> user.apply_topup_usdt()
```

## 16. Статусы

### PaymentRequest.status

```text
pending   - заявка создана и ожидает оплаты/подтверждения
approved  - заявка одобрена, legacy/intermediate
paid      - оплачена
rejected  - отклонена или отменена
expired   - истек срок заявки
```

### PartnerTransaction.external_status

Нормализованный статус на стороне партнера. Может совпадать с `PaymentRequest.status`, но семантически отражает внешнюю транзакцию.

### Appeal.status

Для integration appeal:

```text
received
under_review
resolved
rejected
paid
```

## 17. Важные особенности и осторожности

- В проекте есть две разные модели `Appeal`: `apps.integration.models.Appeal` и `apps.reports.models.Appeal`.
- В `apps.users.models` есть legacy `PaymentRequest`, не путать с основной `apps.integration.models.PaymentRequest`.
- `ATOMIC_REQUESTS=True`: внешние отправки после изменения БД должны идти через `transaction.on_commit`.
- `PaymentRequest.amount` может обновляться webhook-ом провайдера. Для paid-заявок баланс мерчанта должен корректироваться только на дельту.
- `BankDetails.active_load` денормализован; при подозрении на рассинхрон нужно пересчитать через сигналы/утилиту.
- Celery worker обязателен для callback-ов и истечения заявок.
- Redis обязателен для Celery.
- `DEBUG=True` и `ALLOWED_HOSTS=["*"]` в текущих настройках - это риск для production.
- В `.env` должен быть минимум `DB_PASSWORD` и `TELEGRAM_BOT_TOKEN`.

## 18. Эксплуатация

### Запуск локально

```bash
venv\Scripts\activate
python manage.py migrate
python manage.py runserver
```

### Celery

```bash
celery -A core worker -l info
celery -A core beat -l info
```

На сервере обычно через systemd:

```bash
sudo systemctl restart gunicorn
sudo systemctl restart celery
sudo systemctl status celery
journalctl -u celery -n 100 --no-pager
```

### Миграции

```bash
python manage.py makemigrations
python manage.py migrate
```

### Логи

```bash
tail -f debug.log
journalctl -u gunicorn -f
journalctl -u celery -f
```

Для webhook/callback искать:

```text
[partner_webhook]
[callback]
send callback start
expire_payment_request
```

## 19. Уже существующая документация

- `docs/integration_deep_dive.md` - подробная внутренняя логика `apps.integration`: модели, API, провайдеры, webhook-и, callback-и, статусы, суммы, комиссии, балансы, апелляции и фоновые задачи.
- `docs/partner_integration.md` - интеграция партнеров и webhook-и.
- `docs/bank_details_logic.md` - логика реквизитов.
- `docs/deployment_active_load.md` - deployment notes по active_load.

Этот документ является обзорной картой проекта. Если нужно глубже, лучше дополнять отдельными документами по конкретным зонам: `payments.md`, `partners.md`, `wallet.md`, `operations.md`.
