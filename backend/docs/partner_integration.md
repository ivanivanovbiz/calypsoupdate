# Документация по Интеграции Партнеров (Partner Portal API)

Настоящая документация описывает процесс создания партнера (провайдера), управления его методами, а также описывает доступные для партнера API-методы личного кабинета.

---

## 1. Архитектура и Модели

Система использует иерархическую структуру для гибкого управления внешними платежными шлюзами:

- **Partner (Партнер):** Основной профиль организации, привязанный к пользователю Django (`User`).
- **PartnerMethod (Метод Партнера):** Конфигурация конкретного шлюза/валюты. У одного партнера может быть несколько методов (например, для разных стран или валют).
- **PartnerTransaction (Транзакция Партнера):** Связующее звено между нашей заявкой (`PaymentRequest`) и внешним ID в системе партнера.

---

## 2. Регистрация Партнера (Панель Администратора)

Партнеры заводится администратором платформы.

### Пошаговый алгоритм:

1. **Создание Партнера:**
   - Перейдите в `/admin/integration/partner/`.
   - Нажмите "Добавить".
   - Укажите **Название** (например, `GlobalPay Ltd`).
   - Укажите **Email** и **Full Name** представителя. Система **автоматически создаст пользователя** с ролью `partner` и сгенерирует пароль (он будет показан один раз при сохранении через API или его можно сбросить в `/admin/users/user/`).

2. **Добавление Методов Оплаты:**
   - Перейдите в `/admin/integration/partnermethod/`.
   - Создайте метод для партнера:
     - **Партнер:** выберите созданного партнера.
     - **Типы методов:** выберите поддерживаемые типы (например, `sbp` и `card`).
     - **Валюта:** например, `RUB`.
     - **Комиссия (commission_pct):** процент, который берет партнер (например, `3.5`).
     - **API URL / API Key:** доступы к API партнера.
     - **Callback Secret:** ключ для проверки подписей вебхуков.

---

## 3. API Личного Кабинета Партнера

Все методы требуют авторизации `Authorization: Bearer <token>`.

### 3.1. Получение данных профиля (Личный кабинет)

**Endpoint:** `GET /api/v1/partner/me/`

Возвращает данные партнера и список всех его активных методов.

**Пример ответа (200 OK):**
```json
{
    "id": 1,
    "name": "GlobalPay Ltd",
    "is_active": true,
    "methods": [
        {
            "id": 10,
            "display_name": "RF Cards & SBP",
            "is_active": true,
            "currency": "RUB",
            "commission_pct": "3.50",
            "api_url": "https://api.globalpay.com",
            "method_types_detail": [
                {"slug": "sbp", "name": "СБП"},
                {"slug": "c2c", "name": "Карты"}
            ]
        }
    ]
}
```

### 3.2. Список транзакций

**Endpoint:** `GET /api/v1/partner/transactions/`

Возвращает историю заявок, делегированных данному партнеру.

**Фильтры:** `?external_status=paid`, `?payment_request__currency=RUB`.

**Пример ответа:**
```json
{
    "results": [
        {
            "external_payment_id": "ext_val_123",
            "external_status": "paid",
            "merchant_name": "MyShop", 
            "amount": "1000.00",
            "currency": "RUB",
            "created_at": "2026-03-27T10:00:00Z",
            "external_bank_details": {
                "card_number": "4276...",
                "bank_name": "Sberbank"
            }
        }
    ]
}
```

---

## 4. Вебхуки (Webhook Integration)

При изменении статуса на стороне партнера, он должен отправить POST-запрос на:
`POST /api/v1/partners/webhook/`

**Заголовок:** `X-Signature` (HMAC-SHA256 от body методом `callback_secret`).

**Тело запроса:**
```json
{
    "payment_id": "ext_val_123",
    "status": "paid",
    "amount": "1000.00"
}
```

---

## 5. Дополнительная API для Админа

Администратор может использовать следующие CRUD эндпоинты для автоматизации:
- `GET/POST /api/v1/admin/partners/` — управление списком партнеров.
- `GET/POST /api/v1/admin/partner-methods/` — настройка шлюзов и комиссий.
```json
{
    "id": 1,
    "name": "RocketPay Europe",
    "is_active": true,
    "currency": "RUB",
    "commission_pct": "3.50",
    "api_url": "https://api.partner-pay.com"
}
```

### 2.2. Список обработанных транзакций

**Endpoint:** `GET /api/v1/partner/transactions/`

Возвращает историю всех заявок, которые наша система делегировала (перенаправила) данному партнеру.

**Поддерживаемые параметры фильтрации (Query params):**
- `?external_status=pending|paid|rejected` — фильтр по статусу заявки на стороне партнера.
- `?payment_request__currency=RUB` — фильтр по валюте.

**Пример ответа (200 OK):**
```json
{
    "count": 150,
    "next": "http://domain.com/api/v1/partner/transactions/?page=2",
    "previous": null,
    "results": [
        {
            "external_payment_id": "a1b2c3d4-e5f6-7g8h-9i0j-123456789abc",
            "external_status": "paid",
            "merchant_name": "GameStore RU",  // Имя нашего мерчанта, от которого изначально пришел клиент
            "amount": "15000.00",
            "rate": "90.5000",
            "currency": "RUB",
            "created_at": "2026-03-27T14:30:00Z",
            "external_bank_details": {
                "card_number": "4276 1111 2222 3333",
                "bank_name": "Sberbank"
            }
        }
    ]
}
```

---

## 3. Обратный вызов (Вебхук от Партнера к Нам)

Чтобы партнер мог сообщить нам об изменении статуса делегированной нами заявки, он должен отправить `POST` запрос (вебхук) на следующий Endpoint:

**Endpoint:** `POST /api/v1/partners/webhook/`

**Заголовки (Обязательно):**
- `X-Signature`: HMAC-SHA256 подпись тела запроса с использованием `callback_secret`, сохраненного в `PartnerMethod`.

**Пример тела (JSON):**
```json
{
    "payment_id": "a1b2c3d4-e5f6-7g8h-9i0j-123456789abc", // external_payment_id
    "status": "paid", // "success", "paid", "canceled", "rejected"
    "event": "payment.paid",
    "amount": "15000.00"
}
```

*При получении вебхука "paid", наша платформа автоматически переводит статус локальной `PaymentRequest` в `paid`, начисляет доход нашему оригинальному мерчанту и проксирует уже ЕМУ вебхук об успешной оплате.*
