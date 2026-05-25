# apps.integration: подробная документация внутренней логики

Этот документ подробно описывает приложение `apps.integration`: модели, API, выдачу реквизитов, маршрутизацию на провайдеров, webhook-и, callback-и, подтверждение/отклонение платежей, апелляции, комиссии, балансы, фоновые задачи и внутренние допущения.

Документ написан как рабочая карта для разработчика, который должен безопасно менять платежную логику.

## 1. Роль приложения в системе

`apps.integration` - центральный платежный модуль RocketPay backend.

Он связывает четыре доменные стороны:

- **Merchant** - клиент платформы, который создает заявки и получает callback-и.
- **Worker** - владелец локальных банковских реквизитов; находится в `apps.users`, но участвует во всех расчетах.
- **Partner/Provider** - внешний провайдер, которому можно делегировать заявку, если локальный реквизит не найден или партнер выгоднее/назначен.
- **Platform** - сама платформа, которая хранит комиссии, прибыль, статусы, баланс мерчанта и техническую связку с провайдерами.

Главная модель домена - `PaymentRequest`. Вокруг нее строится почти вся логика:

- создание заявки;
- выдача реквизита;
- делегирование партнеру;
- подтверждение;
- отклонение;
- истечение;
- апелляция;
- callback мерчанту;
- аналитика и отчеты.

## 2. Файлы приложения

```text
apps/integration/
  models.py              модели платежного домена
  choices.py             choices для API token scopes, payment statuses, appeal statuses
  serializers.py         DRF serializers для API
  views.py               почти вся HTTP/business logic
  urls.py                маршруты приложения
  authentication.py      Bearer API token auth для мерчантов
  hmac.py                HMAC auth helper для merchant cabinet style endpoints
  signature.py           canonical signature helpers
  utils.py               получение курса и подпись
  tasks.py               Celery tasks: callback, expiration, sync partner statuses
  signals.py             пересчет active_load реквизитов
  logging_utils.py       masking/redaction для логов
  adapters/
    base.py              контракт провайдерского адаптера
    factory.py           выбор адаптера по PartnerMethod.adapter_type
    standard.py          legacy standard adapter
    aggrepay.py          Aggrepay adapter
```

## 3. URL-ы приложения

Файл: `apps/integration/urls.py`.

Подключение в `core/urls.py`:

```python
path("api/v1/", include("apps.integration.urls"))
```

Поэтому все пути ниже начинаются с `/api/v1/`.

### 3.1. Мерчантская интеграция

```text
GET  /bank-details/                  Получить реквизиты или создать партнерскую заявку
GET  /payments/<payment_id>/status/  Проверить статус заявки
POST /appeals/submit/                Создать апелляцию по заявке
POST /tokens/create/                 Создать API token
GET  /tokens/                        Список API token-ов
GET  /rates/                         Получить курс
```

### 3.2. Webhook провайдеров

```text
POST /partners/webhook/              Webhook от partner/provider
```

### 3.3. Ручная работа с заявками

```text
GET  /confirm-payment/               Список заявок для подтверждения
POST /confirm-payment/<uuid>/        Подтвердить заявку
POST /reject-payment/<uuid>/         Отклонить заявку
POST /payments/auto-confirm/         Автоподтверждение по push-тексту банка
```

### 3.4. CRUD и кабинеты

```text
/merchants/                          Admin CRUD мерчантов
/methods/                            CRUD методов мерчантов
/rate-providers/                     CRUD источников курса
/payments/                           CRUD/list PaymentRequest
/appeals/                            CRUD/list Appeal
/merchant-payouts/                   Заявки мерчантов на вывод

/merchant/payments/                  Кабинет мерчанта: платежи
/merchant/balance/                   Кабинет мерчанта: баланс
/merchant/withdraw/                  Кабинет мерчанта: вывод
/merchants/me/                       Профиль текущего мерчанта
/payments/me/                        Заявки текущего мерчанта

/partner/me/                         Профиль партнера
/partner/transactions/               Транзакции партнера

/admin/partners/                     Admin CRUD партнеров
/admin/partner-methods/              Admin CRUD методов партнеров
/admin/partner-transactions/         Admin read-only партнерские транзакции
```

## 4. Choices и статусы

Файл: `apps/integration/choices.py`.

### 4.1. API token scopes

```text
read_bank_details
submit_payment
submit_appeal
```

На практике самый важный scope - `read_bank_details`: он нужен для `/api/v1/bank-details/`.

### 4.2. PaymentRequest.status

```text
pending   заявка ожидает оплаты/подтверждения
approved  legacy/intermediate статус
rejected  заявка отклонена или отменена
expired   срок заявки истек
paid      заявка оплачена
```

В коде еще встречаются статусы `dispute`, `processing`, `appeal`, `canceled`, но не все они включены в `PAYMENT_STATUS_CHOICES`. Это исторический след. Если вводить новый статус в `PaymentRequest.status`, нужно:

1. добавить choice;
2. сделать миграцию;
3. проверить фильтры активных заявок;
4. проверить analytics/reports;
5. проверить callback event mapping.

### 4.3. Appeal.status

```text
received
under_review
resolved
rejected
paid
```

## 5. Модели

Файл: `apps/integration/models.py`.

### 5.1. RateProvider

Хранит источник курса.

Поля:

- `name` - уникальное имя источника.
- `url` - URL API.
- `api_key` - ключ, если нужен.
- `is_active`.
- `created_at`, `updated_at`.

Сейчас курс фактически получается через `get_hybrid_rate(provider)`, а модель используется для CRUD/admin настройки.

### 5.2. PlatformCommission

Legacy/резервная модель комиссии платформы.

Поля:

- `percent`;
- `updated`.

В текущем основном pay-in flow комиссия берется из `MerchantMethod.payin_fee_pct`, а не из `PlatformCommission`.

### 5.3. MethodType

Тип платежного метода.

Поля:

- `slug` - primary key, например `c2c`, `sbp`;
- `name`.

Используется одновременно:

- в `MerchantMethod.method_types`;
- в `PartnerMethod.method_types`;
- в `User.allowed_method_types`.

Это позволяет описать, какие методы доступны мерчанту, партнеру и worker-у.

### 5.4. MerchantMethod

Метод/пакет методов мерчанта.

Ключевые поля:

- `method_types` - ManyToMany к `MethodType`.
- `display_name`.
- `currency`, обычно `RUB`.
- `is_active`.
- `payin_fee_pct` - общая комиссия, которую платформа берет с мерчанта.
- `rate_provider` - `rapira` или `bybit`.
- `wallet_network`, `wallet_address` - криптонастройки.

Важная бизнес-семантика `payin_fee_pct`:

- для локальной заявки из этой комиссии вычитается доля worker-а;
- для партнерской заявки из этой комиссии вычитается комиссия партнера;
- остаток считается прибылью платформы.

Пример:

```text
amount = 10000 RUB
rate = 100 RUB/USDT
gross_usdt = 100 USDT
merchant_fee_pct = 8%
worker_percent = 5%
platform_profit = 100 * (8 - 5) / 100 = 3 USDT
merchant_balance_income = 100 - 8 = 92 USDT
```

### 5.5. Merchant

Профиль мерчанта.

Ключевые поля:

- `merchant_id` UUID primary key.
- `user` OneToOne к `users.User`.
- `name`.
- `balance` - баланс мерчанта в USDT.
- `is_active`.
- `requisite_ttl_minutes` - сколько живет выданная заявка/реквизит.
- `method` - основной `MerchantMethod`.
- `assigned_workers` - приоритетные worker-ы для этого мерчанта.
- `assigned_partners` - приоритетные партнеры для этого мерчанта.
- `secret_key` - ключ подписи callback-ов мерчанту.
- `callback_url`.

`assigned_workers` и `assigned_partners` влияют на routing:

- если назначены worker-ы, локальный поиск ограничивается ими;
- если назначены партнеры, partner routing ограничивается ими.

### 5.6. PaymentRequest

Главная платежная заявка.

Ключевые поля:

- `payment_id` UUID primary key.
- `merchant`.
- `method` - строка метода (`c2c`, `sbp`).
- `bank_details` - локальный реквизит; `null`, если заявка ушла партнеру.
- `amount`.
- `currency`.
- `rate`.
- `description`.
- `status`.
- `created_at`.
- `confirmed`, `confirmed_at`.
- `expires_at`.
- `reject_reason`.
- `worker_percent_at_confirm`.
- `merchant_fee_pct_snapshot`.
- `partner_fee_pct_snapshot`.
- `profit_usdt`.

#### 5.6.1. Локальная заявка

Локальная заявка имеет `bank_details != null`.

Это означает:

- заявка выдана на реквизит worker-а;
- при создании worker-у начисляется долг `usdt_debt`;
- при подтверждении долг снимается, сумма списывается с worker deposit, worker получает долю;
- при истечении/отклонении долг снимается без списания deposit.

#### 5.6.2. Партнерская заявка

Партнерская заявка имеет `bank_details = null` и связанную `PartnerTransaction`.

Это означает:

- реквизит/инвойс выдал внешний провайдер;
- worker не участвует;
- долг worker-а не начисляется;
- статус меняется через partner webhook или sync task;
- баланс мерчанта начисляется при `paid`.

#### 5.6.3. expires_at

При создании без `expires_at` модель ставит default `timezone.now() + 15 minutes`.

В `BankDetailsExternalView` срок чаще задается явно:

```text
expires_at = now + merchant.requisite_ttl_minutes
```

#### 5.6.4. is_expired

Истекшей считается только pending-заявка:

```text
status == pending
expires_at is not null
now >= expires_at
```

#### 5.6.5. mark_rejected_timeout

Метод исторически называется `mark_rejected_timeout`, но сейчас переводит заявку в `expired`:

```text
status = expired
reject_reason = timeout
```

Если заявка локальная, освобождает `BankDetails.is_busy`.

### 5.7. Appeal

Апелляция по `PaymentRequest`.

Поля:

- `appeal_id` UUID primary key.
- `payment_request`.
- `reason`.
- `status`.
- `frozen_amount_usdt`.
- `created_at`.

`frozen_amount_usdt` фиксирует USDT-сумму спора на момент создания апелляции. Это важно, потому что `PaymentRequest.amount` может позже измениться, а курс тоже может измениться.

### 5.8. APIToken

Bearer token для мерчантского API.

Поля:

- `user`.
- `name`.
- `key` - генерируется при сохранении.
- `scopes`.
- `merchant`.
- `created_at`.

### 5.9. MerchantPayout

Заявка мерчанта на вывод.

Поля:

- `payout_id` UUID.
- `merchant`.
- `amount`.
- `status`: `pending`, `approved`, `rejected`.
- `confirmed_at`.
- `admin_comment`.

Создает мерчант, approve/reject делает админ.

### 5.10. Partner

Профиль партнера/провайдера.

Поля:

- `user` OneToOne;
- `name`;
- `is_active`;
- `created_at`.

### 5.11. PartnerMethod

Конкретная настройка метода партнера.

Поля:

- `partner`.
- `method_types`.
- `adapter_type`: `standard` или `aggrepay`.
- `adapter_config`.
- `display_name`.
- `is_active`.
- `currency`.
- `commission_pct` - комиссия партнера.
- `api_url`.
- `api_key`.
- `callback_secret`.

Partner method участвует в partner routing, только если:

- `is_active = True`;
- содержит нужный `MethodType`;
- currency подходит;
- `commission_pct < merchant.method.payin_fee_pct`.

Последнее условие нужно, чтобы платформа не ушла в минус.

### 5.12. PartnerTransaction

Связка нашей заявки с внешней заявкой провайдера.

Поля:

- `id` UUID.
- `payment_request` OneToOne.
- `partner_method`.
- `external_payment_id`.
- `external_status`.
- `external_bank_details`.
- `created_at`, `updated_at`.

По `external_payment_id` входящий webhook ищет нужную локальную заявку.

## 6. Сериализаторы

Файл: `apps/integration/serializers.py`.

### 6.1. BankDetailsPublicSerializer

Публичный serializer для реквизитов, которые возвращаются мерчанту.

Возвращает:

- `id`;
- `state`;
- `address`;
- `bank`;
- `recipient`;
- `rate`;
- `amount`;
- `init_amount`;
- `bankName`.

Особенность `address`:

- если `method=c2c`, возвращает `card_number`;
- если `method=sbp`, возвращает `phone_sbp`;
- fallback сейчас фактически не возвращает другой identifier.

### 6.2. PaymentRequestSerializer

Serializer заявки.

Возвращает:

- `payment_id`;
- `amount`;
- `currency`;
- `description`;
- `status`;
- `bank_details`;
- `created_at`;
- `rate`;
- `method`.

`status` read-only.

Если `bank_details` отсутствует, нужно быть осторожным: `get_bank_details` передает `obj.bank_details` в `BankDetailsPublicSerializer`; для партнерских заявок это может быть `None`. В большинстве партнерских response используется отдельный builder `_build_partner_response_payload`.

### 6.3. AppealSerializer

Используется для create/update апелляций.

Особенность: поле `amount` не принадлежит `Appeal`, а обновляет `PaymentRequest.amount`.

При PATCH serializer может:

- изменить статус апелляции;
- изменить сумму связанной заявки.

Права дополнительно проверяются в serializer/viewset.

### 6.4. Merchant serializers

`MerchantSerializer`

- read/update существующего мерчанта;
- показывает `method`, `assigned_workers`, `assigned_partners`;
- принимает `method_id`, `assigned_worker_ids`, `assigned_partner_ids`.

`MerchantCreateSerializer`

- создает мерчанта вместе с user-ом;
- принимает `email`, `full_name`, `method_id`.

### 6.5. Partner serializers

`PartnerCreateSerializer`

- создает партнера вместе с user-ом;
- проверяет уникальность email/full_name.

`PartnerMethodAdminSerializer`

- управляет `PartnerMethod`;
- поддерживает `method_type_slugs`, чтобы передавать `["c2c", "sbp"]` вместо ID;
- валидирует `adapter_config`;
- возвращает detail по method types и display label.

`PartnerTransactionSerializer`

- партнерский read-only список транзакций;
- показывает `external_payment_id`, `external_status`, merchant name, amount, currency, rate, external bank details.

`PartnerTransactionAdminSerializer`

- расширенный admin read-only serializer с partner/merchant/payment IDs.

## 7. Аутентификация и права

### 7.1. APITokenAuthentication

Файл: `apps/integration/authentication.py`.

Ожидает:

```http
Authorization: Bearer <api_token>
```

Логика:

1. Проверяет формат Bearer.
2. Ищет `APIToken.key`.
3. Возвращает `(token.user, None)`.
4. Кладет token в `request.api_token`.

### 7.2. HasAPITokenScope

Проверяет scopes из `view.required_scopes`.

Например `BankDetailsExternalView` требует:

```python
required_scopes = ["read_bank_details"]
```

### 7.3. Role permissions

Используются permissions из `apps.users.permissions`:

- `IsAdminRole`;
- `IsMerchant`;
- `IsPartner`.

В части views есть локальная проверка роли, например `_is_role_admin`.

## 8. Получение курса

Файл: `apps/integration/utils.py`.

Главная функция:

```python
get_hybrid_rate(provider="rapira")
```

`resolve_rate_provider(merchant)` берет provider из `merchant.method.rate_provider`. Если метода нет, fallback `hybrid`.

Курс используется:

- при выдаче реквизитов;
- при расчете долга worker-а;
- при расчете прибыли;
- при подтверждении локальной заявки;
- при апелляциях;
- при истечении заявки.

Важный нюанс:

- при создании заявки сохраняется `PaymentRequest.rate`;
- при ручном подтверждении локальной заявки код получает текущий курс заново и может обновить `payment.rate`;
- при webhook от партнера используется сохраненный `rate`.

## 9. Выдача реквизитов: BankDetailsExternalView

Главный endpoint:

```text
GET /api/v1/bank-details/?sum=...&method=sbp|c2c&senderBank=...&currency=...
```

Authentication:

```text
Authorization: Bearer <merchant_api_token>
scope: read_bank_details
```

### 9.1. Входные параметры

Обязательные:

- `sum` - сумма заявки.
- `method` - `sbp` или `c2c`.

Опциональные:

- `senderBank` - банк отправителя или `all`.
- `currency` - валюта или `all`.
- payer-поля для партнера:
  - `payerSuccessful`;
  - `payerExpired`;
  - `payerType`;
  - `payerUserId`;
  - `payerCustomerName`;
  - `payerEmail`;
  - `payerPhone`;
  - `payerUserIp`;
  - `payerFingerprint`.

### 9.2. Получение мерчанта

`get_merchant_from_token`:

1. Берет Bearer token.
2. Ищет `APIToken`.
3. Подгружает `merchant`, `merchant.method`, `method_types`, assigned workers/partners.
4. Если merchant или method не привязан, возвращает permission error.

### 9.3. Проверка метода

`method` должен входить в:

```python
merchant.method.method_types.values_list("slug")
```

Если мерчанту разрешен только `sbp`, запрос `method=c2c` будет отклонен.

### 9.4. Получение курса параллельно

Курс запускается в отдельном thread через `ThreadPoolExecutor`, пока строится queryset кандидатов.

Это сделано, чтобы не ждать внешний rate API перед SQL-фильтрацией.

### 9.5. Базовый queryset локальных реквизитов

Кандидаты `BankDetails` должны пройти условия:

```text
status=True
is_deleted=False
user.is_blocked=False
user.is_deleted=False
user.is_online=True
expires_at is null OR expires_at > now
txn_max_limit > txn_min_limit
txn_min_limit <= requested_sum
txn_max_limit >= requested_sum
```

Дальше добавляется проверка общего лимита:

```text
max_limit <= 0 OR max_limit >= active_load + requested_sum
```

`max_limit <= 0` означает безлимит.

### 9.6. Фильтр по методу

```text
method=sbp -> phone_sbp is not null and not empty
method=c2c -> card_number is not null and not empty
```

### 9.7. Ограничения worker-а по методам

`_apply_worker_method_restrictions`:

- если у worker-а есть `allowed_method_types`, он должен содержать запрошенный method;
- если у worker-а список пустой, он считается unrestricted.

### 9.8. Фильтр senderBank

Если `senderBank != all`, код пытается:

1. если у `BankDetails` есть поле `sender_bank`, фильтровать по нему;
2. иначе если есть `bank_name`, фильтровать по `bank_name`;
3. иначе вернуть validation error.

### 9.9. Фильтр currency

Если `currency != all` и у `BankDetails` есть поле `currency`, queryset фильтруется по currency.

В текущей модели `apps.users.models.BankDetails` поля `currency` может не быть, поэтому этот фильтр условный.

### 9.10. Защита от одинаковых активных сумм

Код исключает реквизиты, где уже есть активная заявка с такой же суммой:

```python
PaymentRequest.objects.filter(
    bank_details_id=OuterRef("pk"),
    amount=requested_sum,
    status__in=ACTIVE_PAYMENT_STATUSES_CONFLICT
)
```

`ACTIVE_PAYMENT_STATUSES_CONFLICT`:

```text
pending
processing
appeal
```

Зачем это нужно: у одного реквизита не должно быть двух активных заявок на одинаковую сумму, потому что auto-confirm по push-уведомлению ищет заявку по реквизиту и сумме.

### 9.11. Worker routing

Если у мерчанта есть `assigned_workers`, queryset ограничивается этими worker IDs.

Если assigned workers нет, участвуют все подходящие workers.

Сортировка:

```text
worker_priority
last_used_at ASC NULLS FIRST
created_date ASC
```

Так система предпочитает давно не использованные реквизиты.

### 9.12. Проверка депозита worker-а

После получения курса считается:

```text
new_debt_usdt = requested_sum / rate
```

Затем queryset фильтруется:

```text
user.usdt_deposit >= user.usdt_debt + new_debt_usdt
```

То есть worker должен иметь рабочий депозит, покрывающий уже активный долг плюс новую заявку.

### 9.13. Если локальный реквизит найден

Внутри `transaction.atomic()`:

1. Лочится `BankDetails`.
2. Лочится owner `User`.
3. Повторно проверяется `expires_at`.
4. Повторно проверяется `max_limit - active_load`.
5. Рассчитываются:
   - `merchant_fee_pct`;
   - `worker_pct`;
   - `new_debt_usdt`;
   - `estimated_local_profit_usdt`.
6. Проверяется:

```text
owner.usdt_deposit >= owner.usdt_debt + new_debt_usdt
```

7. Worker debt увеличивается:

```text
owner.usdt_debt += new_debt_usdt
```

8. `BankDetails.last_used_at = now`.
9. Создается `PaymentRequest`:

```text
merchant
bank_details
amount
status=pending
method
rate
expires_at
merchant_fee_pct_snapshot
partner_fee_pct_snapshot=0
profit_usdt=estimated_local_profit_usdt
```

10. Планируется Celery task:

```python
expire_payment_request.apply_async((payment_id,), eta=expires_at)
```

11. Возвращается payload с реквизитами.

### 9.14. Если локальный реквизит не найден

Запускается partner routing.

Если partner routing тоже не дал результата, код строит `prelim` queryset и различает два случая:

- реквизиты вообще есть, но заняты/не хватает емкости/депозита;
- реквизитов под фильтры нет.

Ответы отличаются текстом validation error.

## 10. Partner routing

Partner routing включается, когда `candidate_bd` не найден.

### 10.1. Выбор кандидатов PartnerMethod

`_partner_candidates_qs`:

```text
is_active=True
commission_pct < merchant_fee_pct
method_types contains requested method
currency matches if currency != all
partner in merchant.assigned_partners if assigned list not empty
order by partner_priority, commission_pct, id
```

Ключевой принцип: комиссия партнера должна быть меньше комиссии мерчанта.

Пример:

```text
merchant_fee_pct = 8
partner.commission_pct = 5
platform_profit_pct = 3
```

Если `partner.commission_pct >= merchant_fee_pct`, партнер не выбирается.

### 10.2. Расчет estimated_partner_profit_usdt

Формула:

```text
gross_usdt = amount / rate
merchant_fee_usdt = gross_usdt * merchant_fee_pct / 100
partner_fee_usdt = gross_usdt * partner_fee_pct / 100
estimated_partner_profit_usdt = merchant_fee_usdt - partner_fee_usdt
```

Если результат `<= 0`, партнер пропускается.

### 10.3. Подготовка payer kwargs

`_build_partner_payer_kwargs`:

- считает successful payments мерчанта;
- считает expired payments мерчанта;
- определяет payer type:
  - `ftd`, если успешных платежей нет;
  - `trusted`, если успешных >= 5;
  - `std` иначе;
- собирает user id, ip, fingerprint, email, phone, customer name.

Эти данные передаются в adapter, особенно важны для Aggrepay.

### 10.4. Вызов adapter.create_payment

```python
adapter = get_adapter(partner)
partner_resp = adapter.create_payment(amount=requested_sum, method=method, **adapter_kwargs)
```

Ожидаемый успешный ответ adapter-а:

```python
{
    "status": True,
    "external_id": "...",
    "external_status": "pending",
    "bank_details": {...},
    "url": "..."
}
```

### 10.5. Создание локальной партнерской заявки

Если `partner_resp.status == True`, создаются:

`PaymentRequest`:

```text
merchant=merchant
bank_details=None
amount=requested_sum
status=pending
method=method
rate=rate_prefetch
expires_at=now + merchant.requisite_ttl_minutes
merchant_fee_pct_snapshot=merchant_fee_pct
partner_fee_pct_snapshot=partner_fee_pct
profit_usdt=estimated_partner_profit_usdt
```

`PartnerTransaction`:

```text
payment_request=pr
partner_method=partner
external_payment_id=partner_resp.external_id
external_status=partner_resp.external_status or pending
external_bank_details=partner_result
```

Потом планируется `expire_payment_request`.

### 10.6. Ответ мерчанту для партнерской заявки

`_build_partner_response_payload` нормализует партнерский payload.

Он пытается вытащить:

- address/card/phone/account;
- bank name;
- recipient;
- payment request info;
- state;
- expires_at;
- method;
- amount/init_amount.

Функции `_deep_get` и `_pick_first` позволяют искать поля во вложенных структурах:

```text
result.cardNumber
bank_details.phone
result.bankName
...
```

## 11. Partner adapters

### 11.1. Контракт BasePartnerAdapter

Файл: `apps/integration/adapters/base.py`.

Методы:

```python
create_payment(amount, method, **kwargs)
get_status(partner_transaction)
submit_appeal(partner_transaction, reason, amount=None, **kwargs)
handle_webhook(request)
```

Любой новый провайдер должен реализовать эти методы.

### 11.2. factory.py

`get_adapter(partner_method)`:

```text
adapter_type=standard -> StandardAdapter
adapter_type=aggrepay -> AggrepayAdapter
fallback -> StandardAdapter
```

### 11.3. StandardAdapter

Назначение: совместимость с legacy RocketPay/Calypso-style API.

#### create_payment

Запрос:

```text
GET {api_url}/api/v1/bank-details/external
Authorization: Bearer <api_key>
Content-Type: application/json
```

Query params:

```text
sum
method
senderBank
currency
client_merchant_name
```

Успех:

- если HTTP 200;
- JSON dict;
- `status=True`;
- external id берется из `result.payment_request.id` или генерируется UUID fallback.

#### submit_appeal

Default URL:

```text
POST {api_url}/api/v1/appeals/submit/
```

Payload:

```json
{
  "payment_request": "<external_payment_id>",
  "reason": "...",
  "amount": "..."
}
```

Можно переопределить endpoint через `adapter_config.endpoints.submit_appeal`.

#### handle_webhook

Проверяет:

- JSON body;
- `payment_id`;
- `status`;
- если есть `callback_secret`, заголовок `X-Signature`.

Signature:

```text
HMAC-SHA256(raw_body, callback_secret)
```

Статусы:

```text
finished/approved/paid -> paid
canceled/cancelled/failed/rejected -> rejected
expired -> expired
created/pending/processing/in_check -> pending
dispute -> dispute
```

### 11.4. AggrepayAdapter

Назначение: интеграция с Aggrepay.

Поддерживает:

- legacy create-payment flow: `/api/v1/payment/create`;
- v2 flow: `/api/v2/payments`.

Flow выбирается через `adapter_config.flow`:

```text
v2, v2_orders, orders, orders_v2 -> v2
иначе -> legacy
```

#### Общая подпись исходящих запросов

Исходящий body сериализуется компактно:

```python
json.dumps(data, separators=(",", ":"))
```

Header:

```text
Signature: HMAC-SHA256(body, callback_secret)
Authorization: Bearer <api_key>
Content-Type: application/json
```

#### callbackUri/successUri/failUri

По умолчанию:

```text
https://calypso.gold/api/v1/partners/webhook/
```

Можно переопределить в `adapter_config`:

```json
{
  "callbackUri": "...",
  "successUri": "...",
  "failUri": "..."
}
```

#### legacy payload

```json
{
  "orderId": "...uuid...",
  "merchantId": "...",
  "amount": 1000.0,
  "method": "c2c",
  "currency": "RUB",
  "callbackUri": "...",
  "successUri": "...",
  "failUri": "...",
  "payer": {...}
}
```

Endpoint:

```text
POST {api_url}/api/v1/payment/create
```

#### v2 payload

Очень похожий payload, но endpoint:

```text
POST {api_url}/api/v2/payments
```

Также может добавляться `merchantName`.

#### Извлечение external_id

Aggrepay может вернуть ID на разных уровнях:

```text
id
orderId
order_id
paymentId
payment_id
result.id
data.id
payment.id
order.id
```

Adapter рекурсивно ищет эти поля.

#### Извлечение статуса

Статус ищется как `state` или строковый `status`, включая вложенные `result/data/payment/order`.

Это важно, потому что Aggrepay webhook может выглядеть так:

```json
{
  "status": true,
  "state": "finished"
}
```

Если просто взять `status`, получится boolean `true`, а не платежный статус. Поэтому adapter берет только строковые `state/status`.

#### Webhook signature

Aggrepay присылает:

```text
Signature: <hmac>
```

Проверка:

```text
HMAC-SHA256(raw_body, callback_secret)
```

#### Aggrepay status map

```text
created   -> pending
pending   -> pending
in_check  -> pending
finished  -> paid
paid      -> paid
dispute   -> dispute
canceled  -> rejected
cancelled -> rejected
expired   -> expired
failed    -> rejected
rejected  -> rejected
```

## 12. Webhook от провайдера

View: `PartnerWebhookView`.

Endpoint:

```text
POST /api/v1/partners/webhook/
```

Permission:

```python
AllowAny
```

Проверка доступа идет через подпись adapter-а.

### 12.1. Парсинг body

Webhook должен быть валидным JSON.

Если JSON невалидный:

```text
400 Invalid JSON
```

### 12.2. Поиск external IDs

View собирает все возможные ID:

```text
payment_id
paymentId
orderId
order_id
id
```

Ищет не только наверху payload, но и в:

```text
result
data
payment
order
```

Затем ищет:

```python
PartnerTransaction.objects.filter(external_payment_id__in=external_payment_ids).first()
```

Если не найдено:

```text
404 Partner transaction not found
```

### 12.3. Выбор adapter-а

Берется:

```python
partner_tx.partner_method.adapter_type
```

И через `get_adapter` выбирается обработчик.

### 12.4. Валидация webhook

Adapter возвращает dict:

```python
{
  "is_valid": True,
  "external_id": "...",
  "status": "paid",
  "raw_status": "finished"
}
```

Если `is_valid=False`:

```text
403 Invalid signature or request format
```

### 12.5. Mapping event-а

После нормализации статуса view строит callback event для мерчанта.

```text
finished -> payment.paid
paid     -> payment.paid
canceled -> payment.canceled
cancelled -> payment.canceled
expired  -> payment.expired
failed   -> payment.failed
rejected -> payment.rejected
dispute  -> payment.dispute
in_check -> payment.pending
created  -> payment.pending
pending  -> payment.pending
```

Если провайдер прислал `event`, он имеет приоритет.

### 12.6. Синхронизация суммы из webhook

Если payload содержит `amount`, код пытается обновить `PaymentRequest.amount`.

Правило:

- берется `payload["amount"]`;
- приводится к Decimal `0.01`;
- если сумма положительная и отличается от текущей - `amount_changed=True`.

Для Aggrepay это важно, потому что webhook может прислать:

```json
{
  "amount": "10.00",
  "init_amount": "5.00"
}
```

Система использует именно `amount`, не `init_amount`.

### 12.7. Обновление PaymentRequest

Внутри `transaction.atomic()`:

1. Лочится `PaymentRequest`.
2. Обновляется `amount`, если пришла новая сумма.
3. Если `new_status` отличается от текущего:
   - `pr.status = new_status`;
   - для `rejected/expired` пишется `reject_reason = raw_status`.
4. Если статус стал `paid`:
   - `confirmed=True`;
   - `confirmed_at=now`, если еще не было;
   - пересчитывается `profit_usdt`;
   - начисляется баланс мерчанта.
5. Если заявка уже была `paid`, но изменилась сумма:
   - пересчитывается `profit_usdt`;
   - баланс мерчанта корректируется только на дельту.

### 12.8. Начисление merchant.balance для партнерской заявки

Для партнерских заявок worker не участвует.

Расчет:

```text
gross_usdt = amount / rate
merchant_share = gross_usdt * (100 - merchant_fee_pct) / 100
platform_profit = gross_usdt * (merchant_fee_pct - partner_fee_pct) / 100
```

Если заявка впервые стала paid:

```text
merchant.balance += merchant_share(new_amount)
```

Если заявка уже была paid, но сумма изменилась:

```text
merchant.balance += merchant_share(new_amount) - merchant_share(old_amount)
```

Это защищает от двойного начисления при повторных webhook-ах.

### 12.9. Обновление PartnerTransaction

Если `new_status` пришел и отличается от `partner_tx.external_status`, обновляется:

```text
external_status = new_status
updated_at = now
```

### 12.10. Callback мерчанту

Callback планируется так:

```python
transaction.on_commit(
    lambda: send_callback_task.delay(payment_id, event=event)
)
```

Это критично из-за `ATOMIC_REQUESTS=True`. Иначе Celery может прочитать заявку до commit-а.

## 13. Callback мерчанту

Task: `send_callback_task`.

### 13.1. Когда вызывается

- После partner webhook.
- После ручного подтверждения локальной заявки.
- После auto-confirm.
- После истечения заявки.
- После изменения статуса апелляции.
- Из action `PaymentRequestViewSet.send_callback`.

### 13.2. Payload

```json
{
  "event": "payment.paid",
  "payment_id": "...",
  "amount": "1000.00",
  "currency": "RUB",
  "status": "paid",
  "appeals": [
    {
      "appeal_id": "...",
      "status": "received",
      "reason": "..."
    }
  ],
  "created_at": "..."
}
```

### 13.3. Подпись

Body сериализуется так:

```python
json.dumps(body, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
```

Header:

```text
X-Signature: HMAC-SHA256(raw_body, merchant.secret_key)
Content-Type: application/json
```

### 13.4. Retry

Если `requests.post` падает или `raise_for_status()` ловит HTTP error:

```python
raise self.retry(exc=exc, countdown=30)
```

## 14. Ручное подтверждение локальной заявки

View: `ConfirmPaymentDetailView`.

Endpoint:

```text
POST /api/v1/confirm-payment/<payment_id>/
```

### 14.1. Предусловия

Ищется:

```text
PaymentRequest(payment_id=pk, status=pending)
```

Используется:

```python
select_for_update(of=("self",), skip_locked=True)
```

Если заявка истекла и нет `?force_expired=true`, возвращается:

```json
{
  "detail": "Время на оплату истекло. Подтвердить принудительно?",
  "code": "expired"
}
```

### 14.2. Проверки

Заявка должна иметь:

- `bank_details`;
- worker-а у bank details;
- положительную `amount`;
- merchant-а.

### 14.3. Обновление реквизита

Лочится `BankDetails`.

Расчет `inc_rub`:

```text
busy_reserved_amount если > 0
иначе payment.amount
```

Проверяется `max_limit`, если он > 0:

```text
limit_fill + inc_rub <= max_limit
```

После этого:

```text
is_busy=False
limit_fill += inc_rub
busy_reserved_amount=0
busy_reserved_debt_usdt=0
busy_expires_at=None, если поле есть
```

### 14.4. Расчет курса и USDT

Берется текущий курс:

```python
rate_now = get_hybrid_rate(resolve_rate_provider(merchant))
```

```text
usdt_amount = amount / rate_now
```

### 14.5. Worker accounting

Worker получает долю:

```text
worker_share_fiat = amount * worker.percent / 100
worker_share_usdt = worker_share_fiat / rate_now
```

Worker deposit:

```text
new_worker_deposit = current_deposit + worker_share_usdt - usdt_amount
```

Если результат < 0, подтверждение отклоняется.

Worker debt:

```text
debt_to_release = usdt_amount
new_worker_debt = max(0, current_debt - debt_to_release)
```

Статистика worker-а:

```text
worker_share += worker_share_fiat
total_worked_amount += amount
```

### 14.6. Merchant balance и platform profit

`fee_pct` берется из snapshot:

```text
payment.merchant_fee_pct_snapshot
```

Если snapshot отсутствует, fallback:

```text
merchant.method.payin_fee_pct
```

Расчеты:

```text
total_fee_usdt = usdt_amount * fee_pct / 100
merchant_income_usdt = usdt_amount - total_fee_usdt
platform_fee_usdt = total_fee_usdt - worker_share_usdt
```

Потом:

```text
merchant.balance += merchant_income_usdt
payment.profit_usdt = platform_fee_usdt
```

### 14.7. Финализация

```text
payment.status = paid
payment.confirmed = True
payment.confirmed_at = now
payment.rate = rate_now
payment.worker_percent_at_confirm = worker.percent
```

Callback:

```text
payment.paid
```

планируется через `transaction.on_commit`.

## 15. process_payment_confirmation

Это сервисная функция с похожей логикой подтверждения.

Используется в `AutoConfirmPaymentView`.

Отличия/нюансы:

- при истекшей заявке вызывает `mark_rejected_timeout()` и кидает `PaymentConfirmationError`;
- использует `reserved_debt_usdt`, если такие поля существуют;
- возвращает dict с расчетами для ответа API;
- сама ставит callback `payment.paid`.

В проекте есть дублирование между `ConfirmPaymentDetailView` и `process_payment_confirmation`. При крупных изменениях денежной логики лучше синхронизировать оба места или вынести единый service.

## 16. AutoConfirmPaymentView

Endpoint:

```text
POST /api/v1/payments/auto-confirm/
Authorization: Bearer <bank_details_raw_token>
```

Это не JWT и не merchant API token. Это raw token конкретного `BankDetails`.

### 16.1. Поиск реквизита

1. Берется Bearer token.
2. Считается SHA256.
3. Ищется `BankDetails.token_hash`.

### 16.2. Извлечение суммы

Из request body берется `text`.

Код:

- отбрасывает тексты с расходными словами;
- требует income keywords;
- парсит сумму через `price_parser.Price.fromstring`.

### 16.3. Поиск заявки

Ищется:

```text
bank_details_id = найденный реквизит
amount = извлеченная сумма
status = pending
```

Если найдено, вызывается `process_payment_confirmation`.

Смысл защиты от одинаковых активных сумм в `BankDetailsExternalView` именно здесь: auto-confirm должен однозначно найти заявку по реквизиту и сумме.

## 17. Отклонение заявки

View: `RejectPaymentDetailView`.

Endpoint:

```text
POST /api/v1/reject-payment/<payment_id>/
```

Ищется pending, not confirmed заявка.

Действия:

1. Рассчитывается `release_usdt = amount / rate`.
2. Если локальная заявка с worker-ом:
   - worker.usdt_debt уменьшается на `release_usdt`, не ниже 0.
3. `payment.status = rejected`.
4. `payment.bank_details.is_busy = False`, если реквизит есть.

Callback мерчанту в этом view сейчас не отправляется. Если бизнесу нужен callback `payment.rejected` при ручном reject, это нужно добавить отдельно.

## 18. Истечение заявки

Task: `expire_payment_request`.

Планируется при создании заявки:

```python
expire_payment_request.apply_async((str(payment_id),), eta=expires_at)
```

### 18.1. Условия выполнения

Task реально меняет заявку только если:

```text
status == pending
expires_at задан
now >= expires_at
```

Иначе task пишет skip в лог.

### 18.2. Локальная заявка

Если есть `bank_details.user`, считается:

```text
release_usdt = amount / rate
```

И долг worker-а уменьшается:

```text
worker.usdt_debt = max(0, worker.usdt_debt - release_usdt)
```

### 18.3. Статус

Заявка становится:

```text
PaymentRequest.status = expired
reject_reason = timeout
```

Если есть `PartnerTransaction`:

```text
PartnerTransaction.external_status = expired
```

Callback:

```text
payment.expired
```

планируется через `transaction.on_commit`.

## 19. Апелляции

Есть два entrypoint-а:

- `AppealSubmitView` - merchant API create;
- `AppealViewSet` - list/update/delete для admin/worker.

### 19.1. Создание апелляции через API

Endpoint:

```text
POST /api/v1/appeals/submit/
Authorization: Bearer <merchant_api_token>
scope: submit_appeal
```

Payload:

```json
{
  "payment_request": "<payment_id>",
  "reason": "...",
  "amount": "..."
}
```

Логика:

1. Проверяет `payment_request`.
2. Определяет, локальная заявка или партнерская.
3. Считает:

```text
appeal_usdt = payment.amount / payment.rate
```

4. Если локальная заявка:
   - лочит worker-а;
   - увеличивает `worker.usdt_debt += appeal_usdt`.
5. Ставит:

```text
payment.status = dispute
```

6. Если партнерская:
   - лочит `PartnerTransaction`;
   - вызывает `adapter.submit_appeal`;
   - если провайдер отказал, вся операция падает.
7. Создает `Appeal` с `frozen_amount_usdt`.
8. Уведомляет worker-а через Telegram, если worker есть.

### 19.2. Partner appeal submit

Для партнерской заявки adapter получает:

```text
partner_transaction
reason
amount
extra_payload
```

`extra_payload` - все поля request.data, кроме:

```text
payment_request
reason
amount
```

Это позволяет пробрасывать provider-specific поля.

### 19.3. AppealViewSet permissions

Admin/superadmin видит все.

Worker видит только апелляции по своим реквизитам.

Остальные роли получают empty queryset.

### 19.4. Удаление апелляции

Только admin.

После удаления пытается отправить callback:

```text
appeal.deleted
```

### 19.5. Обновление статуса апелляции

Если статус изменился, отправляется callback:

```text
appeal.<new_status>
```

Если статус стал `rejected`:

- только admin может это сделать;
- вызывается `_release_appeal_debt`;
- frozen debt снимается с worker-а.

Если статус стал `resolved`:

- вызывается `_settle_on_resolve`;
- заявка может быть финализирована как paid;
- начисления пересчитываются по сохраненной сумме/курсу.

### 19.6. _release_appeal_debt

Снимает с worker-а долг, который был заморожен при создании апелляции.

Предпочитает:

```text
appeal.frozen_amount_usdt
```

Fallback:

```text
payment.amount / payment.rate
```

### 19.7. _settle_on_resolve

Финализирует спор в пользу оплаты.

Высокоуровнево:

1. Лочит `PaymentRequest`.
2. Берет worker, merchant, bank details.
3. Считает:

```text
gross_usdt = amount / rate
worker_share_fiat = amount * worker.percent / 100
worker_share_usdt = worker_share_fiat / rate
```

4. Обновляет worker:

```text
usdt_deposit += worker_share_usdt - gross_usdt
usdt_debt -= gross_usdt
worker_share += worker_share_fiat
total_worked_amount += amount
```

5. Начисляет merchant balance.
6. Увеличивает `limit_fill`.
7. Ставит `PaymentRequest.status = paid`.
8. Ставит `Appeal.status = resolved`.

В этой функции есть legacy-логика `_get_merchant_share_pct`, которая ищет разные возможные поля комиссии. При изменениях комиссионной модели нужно проверить ее отдельно.

## 20. CRUD/admin views

### 20.1. MerchantViewSet

Admin-only.

При создании:

1. Генерирует пароль.
2. Создает `User(role="merchant")`.
3. Создает `Merchant`.
4. Возвращает `merchant_id`, email и raw password один раз.

### 20.2. MerchantMethodViewSet

CRUD `MerchantMethod`.

Фильтры:

```text
method_types
currency
is_active
```

### 20.3. PartnerAdminViewSet

Admin-only.

При создании:

1. Генерирует пароль.
2. Создает `User(role="partner")`.
3. Создает `Partner`.
4. Возвращает raw password один раз.

### 20.4. PartnerMethodAdminViewSet

Admin-only CRUD `PartnerMethod`.

Поддерживает:

- adapter type;
- adapter config JSON;
- method type slugs;
- api credentials;
- commission;
- active flag.

### 20.5. PartnerTransactionAdminViewSet

Admin-only read-only list/detail.

Фильтры:

```text
external_status
partner_method
partner_method__partner
payment_request__merchant
payment_request__currency
```

Search:

```text
external_payment_id
payment_request__payment_id
partner_method__display_name
partner_method__partner__name
payment_request__merchant__name
```

### 20.6. PaymentRequestViewSet

CRUD/list заявок.

Есть action:

```text
POST /payments/<id>/send_callback/
```

Он ставит `send_callback_task`.

### 20.7. MerchantPayoutViewSet

Мерчант создает payout request.

Admin approve:

- проверяет pending;
- проверяет balance;
- списывает `merchant.balance -= payout.amount`;
- ставит `approved`, `confirmed_at`.

Admin reject:

- ставит `rejected`;
- пишет `admin_comment`.

## 21. Кабинет мерчанта

### 21.1. MerchantPaymentViewSet

Возвращает платежи текущего мерчанта.

Permission: `IsMerchant`.

Важно: использует `request.merchant`, который должен выставляться HMAC middleware/auth слоем. Нужно проверять интеграцию с `apps.integration.hmac`.

### 21.2. BalanceView

Возвращает:

```json
{"balance": "..."}
```

### 21.3. WithdrawalViewSet

Упрощенный вывод:

- принимает `address`, `amount`;
- проверяет `amount <= merchant.balance`;
- списывает balance;
- возвращает `{ok: true}`.

Сейчас это не полноценный blockchain payout, а упрощенная запись/операция.

### 21.4. MyMerchantView и MyPaymentsView

JWT-authenticated endpoints для пользователя-мерчанта:

- профиль мерчанта;
- список своих заявок.

## 22. Кабинет партнера

### 22.1. PartnerProfileView

`GET /api/v1/partner/me/`

Возвращает профиль партнера и методы.

### 22.2. PartnerTransactionViewSet

`GET /api/v1/partner/transactions/`

Партнер видит только транзакции своих `PartnerMethod`.

Фильтры:

```text
external_status
payment_request__currency
```

## 23. Callback и event taxonomy

Callback-и мерчанту уходят через `send_callback_task`.

### 23.1. Payment events

```text
payment.pending
payment.paid
payment.expired
payment.canceled
payment.failed
payment.rejected
payment.dispute
```

### 23.2. Appeal events

```text
appeal.received
appeal.under_review
appeal.resolved
appeal.rejected
appeal.paid
appeal.deleted
```

Не все события формируются во всех flows. Например ручной `RejectPaymentDetailView` сейчас не отправляет `payment.rejected`.

## 24. Signals и active_load

Файл: `apps/integration/signals.py`.

Назначение: поддерживать `BankDetails.active_load`.

`active_load` нужен для быстрого SQL-фильтра в выдаче реквизитов:

```text
max_limit >= active_load + requested_sum
```

Сигналы реагируют на:

- save PaymentRequest;
- status change;
- delete PaymentRequest.

Если в проде есть подозрение на рассинхрон active_load, нужно пересчитать его из активных `PaymentRequest`.

## 25. Финансовые формулы

### 25.1. gross_usdt

```text
gross_usdt = amount / rate
```

Обычно округление до `0.01`.

### 25.2. Локальная заявка: worker debt при выдаче

```text
new_debt_usdt = amount / rate_at_creation
worker.usdt_debt += new_debt_usdt
```

### 25.3. Локальная заявка: подтверждение

```text
usdt_amount = amount / rate_now
worker_share_fiat = amount * worker_percent / 100
worker_share_usdt = worker_share_fiat / rate_now

worker.usdt_deposit = worker.usdt_deposit + worker_share_usdt - usdt_amount
worker.usdt_debt = max(0, worker.usdt_debt - usdt_amount)

total_fee_usdt = usdt_amount * merchant_fee_pct / 100
merchant_income_usdt = usdt_amount - total_fee_usdt
platform_fee_usdt = total_fee_usdt - worker_share_usdt

merchant.balance += merchant_income_usdt
payment.profit_usdt = platform_fee_usdt
```

### 25.4. Партнерская заявка: создание

```text
estimated_partner_profit_usdt =
  amount / rate * (merchant_fee_pct - partner_fee_pct) / 100
```

Если `<= 0`, партнер пропускается.

### 25.5. Партнерская заявка: paid webhook

```text
gross_usdt = amount / saved_rate
merchant_share = gross_usdt * (100 - merchant_fee_pct) / 100
platform_profit = gross_usdt * (merchant_fee_pct - partner_fee_pct) / 100
merchant.balance += merchant_share
```

При изменении суммы уже paid-заявки:

```text
merchant.balance += merchant_share(new_amount) - merchant_share(old_amount)
```

## 26. Логи

Основные лог-префиксы:

```text
[partner_route]          выбор и создание партнерской заявки
[partner_request]        исходящий запрос к партнеру
[partner_response]       ответ партнера
[partner_error]          ошибка adapter-а
[partner_webhook]        входящий webhook от провайдера
[partner_appeal]         отправка апелляции партнеру
[callback]               callback мерчанту
[partner_status_sync]    polling статусов партнера
expire_payment_request   истечение заявки
```

Чувствительные данные маскируются через `redact_payload`, `mask_secret`, `mask_card`.

## 27. Типовые отладочные сценарии

### 27.1. Webhook вернул 404

Проверить:

1. URL точно `/api/v1/partners/webhook/`.
2. В payload есть `payment_id`, `orderId` или `id`.
3. Значение совпадает с `PartnerTransaction.external_payment_id`.
4. Нет ситуации, где провайдер прислал `orderId`, а в базе сохранен `id`; текущий код ищет по обоим.

### 27.2. Webhook 403

Проверить:

1. Adapter type.
2. Для `standard` header `X-Signature`.
3. Для `aggrepay` header `Signature`.
4. HMAC считается от raw body, а не от пересериализованного JSON.
5. Используется правильный `PartnerMethod.callback_secret`.

### 27.3. Статус поменялся, но callback мерчанту не дошел

Проверить:

```text
[partner_webhook] callback_scheduled
send callback start
[callback] payload
[callback] response
```

Если есть `callback_scheduled`, но нет `send callback start`, проблема в Celery/Redis.

Если есть `[callback] ERROR`, смотреть `merchant.callback_url`, network, HTTP code.

### 27.4. Сумма от провайдера не совпадает

Webhook должен содержать `amount`.

Код обновляет `PaymentRequest.amount` из `payload.amount`.

Если webhook уже обработался старым кодом, нужно:

- повторно отправить webhook;
- или вручную исправить заявку и баланс.

### 27.5. Заявка не выдается локально

Проверить:

- worker online;
- worker not blocked/deleted;
- BankDetails active and not deleted;
- BankDetails not expired;
- method field exists (`card_number` для c2c, `phone_sbp` для sbp);
- transaction limits;
- active_load and max_limit;
- same amount conflict;
- worker allowed method types;
- worker deposit/debt.

### 27.6. Партнер не выбирается

Проверить:

- у merchant есть `assigned_partners` или список пустой;
- PartnerMethod active;
- PartnerMethod method_types содержит method;
- currency подходит;
- `partner.commission_pct < merchant.method.payin_fee_pct`;
- estimated profit > 0;
- adapter.create_payment не падает.

## 28. Известные неоднородности и технический долг

1. `PaymentStatus` enum в `models.py` содержит статусы, которые не полностью совпадают с `PAYMENT_STATUS_CHOICES`.
2. Метод `mark_rejected_timeout` теперь ставит `expired`, но имя осталось старым.
3. Подтверждение платежа продублировано в `ConfirmPaymentDetailView` и `process_payment_confirmation`.
4. В коде есть legacy `PaymentSubmitView`, который не подключен в urls.
5. В `apps.users.models` есть другая модель `PaymentRequest`, не связанная с текущей основной платежной моделью.
6. Есть две модели `Appeal`: `apps.integration.models.Appeal` и `apps.reports.models.Appeal`.
7. Ручное отклонение заявки не отправляет callback мерчанту.
8. `sync_partner_transactions` обновляет только `PartnerTransaction.external_status`, но не финализирует `PaymentRequest` и не начисляет баланс. Для полноценного polling fallback нужно переиспользовать webhook-finalization logic.
9. Для локальных заявок при выдаче debt считается по rate на создание, а при подтверждении release debt местами считается по текущему rate. Это может давать расхождения.
10. `DEBUG=True`, `ALLOWED_HOSTS=["*"]`, секреты в settings - production risk.

## 29. Как добавлять нового провайдера

1. Создать файл adapter-а в `apps/integration/adapters/`.
2. Наследоваться от `BasePartnerAdapter`.
3. Реализовать:
   - `create_payment`;
   - `handle_webhook`;
   - `submit_appeal`;
   - `get_status`.
4. Добавить adapter type в `PartnerMethod.ADAPTER_CHOICES`.
5. Добавить ветку в `adapters/factory.py`.
6. Описать required `adapter_config`.
7. Проверить:
   - создание партнерской заявки;
   - webhook paid;
   - webhook expired/rejected;
   - изменение суммы webhook-ом;
   - invalid signature;
   - callback мерчанту;
   - повторный webhook не начисляет баланс второй раз.

## 30. Что проверять при изменении денежной логики

Минимальный чеклист:

- создание локальной заявки увеличивает `worker.usdt_debt`;
- истечение локальной заявки уменьшает `worker.usdt_debt`;
- ручное подтверждение:
  - увеличивает `limit_fill`;
  - уменьшает `worker.usdt_debt`;
  - меняет `worker.usdt_deposit`;
  - начисляет `worker_share`;
  - начисляет `merchant.balance`;
  - пишет `profit_usdt`;
  - отправляет callback;
- партнерский webhook paid:
  - ставит `PaymentRequest.status=paid`;
  - ставит `confirmed=True`;
  - начисляет `merchant.balance`;
  - пишет `profit_usdt`;
  - обновляет `PartnerTransaction.external_status`;
  - отправляет callback;
- повторный webhook paid не начисляет повторно;
- webhook с новой суммой начисляет только дельту;
- expired ставит `PaymentRequest.status=expired`;
- canceled/failed/rejected не начисляют баланс.

