# API Документация Payment-Page

## Обзор

Payment-Page API предоставляет интерфейс для управления платежными транзакциями, методами оплаты и статусами заказов.

## Базовый URL

```
{API_BASE_URL}/api/v2/orders
```

Где `{API_BASE_URL}` определяется переменной окружения `VITE_LARAVEL_APP_HOST`.

## Endpoints

### 1. Получение данных транзакции

#### GET /{orderId}

Получает информацию о конкретной транзакции по её ID.

**Пример запроса:**
```bash
GET /api/v2/orders/pde6104b2-2a72-43eb-9fd1-28dbfaacc3d6r
```

**Пример ответа:**
```json
{
  "success": true,
  "data": {
    "order_id": "pde6104b2-2a72-43eb-9fd1-28dbfaacc3d6r",
    "external_id": "ext_12345",
    "amount": "1000.00",
    "number": "INV-001",
    "name": "Иван Иванов",
    "currency": "RUB",
    "method": "bank_transfer",
    "bankName": "Сбербанк",
    "bankCode": "SB",
    "created_at": "2024-01-15T10:30:00Z",
    "state": "pending",
    "status": "active",
    "message": "Оплатите счет в течение 24 часов",
    "success_uri": "https://example.com/success",
    "fail_uri": "https://example.com/fail",
    "logo_url": "https://example.com/logo.png",
    "check_required": false
  }
}
```

**Возможные статусы транзакции:**
- `pending` - в ожидании
- `in_check` - на проверке
- `finished` - завершена
- `success` - успешна
- `canceled` - отменена
- `expired` - истекла
- `dispute` - спор
- `failed` - неудачна

### 2. Получение методов оплаты

#### GET /{orderId}/methods

Получает список доступных методов оплаты для конкретной транзакции.

**Пример запроса:**
```bash
GET /api/v2/orders/pde6104b2-2a72-43eb-9fd1-28dbfaacc3d6r/methods?currency=RUB
```

**Пример ответа:**
```json
{
  "success": true,
  "data": [
    {
      "id": "bank_transfer",
      "name": "Банковский перевод",
      "description": "Перевод на банковский счет",
      "logo": {
        "url": "https://example.com/bank-logo.png",
        "alt": "Bank Logo"
      },
      "min_amount": "100.00",
      "max_amount": "100000.00",
      "commission": "0.00",
      "processing_time": "1-3 дня"
    }
  ]
}
```

### 3. Создание инвойса

#### POST /{orderId}/payments

Создает новый инвойс для выбранного метода оплаты.

**Пример запроса:**
```bash
POST /api/v2/orders/pde6104b2-2a72-43eb-9fd1-28dbfaacc3d6r/payments
Content-Type: application/json

{
  "method": "bank_transfer"
}
```

### 4. Загрузка файла

#### PATCH /{orderId}

Загружает файл (например, скриншот оплаты) для подтверждения транзакции.

**Тело запроса:**
```
FormData:
- file: File (required) - файл для загрузки
- status: "check_uploaded" (required)
```

### 5. Обновление статуса

#### PATCH /{orderId}/status

Обновляет статус существующей транзакции.

**Тело запроса:**
```json
{
  "status": "new_status"
}
```

## Типы данных

### OrderData
```typescript
interface OrderData {
  order_id: string;           // Уникальный ID заказа
  external_id: string;        // Внешний ID заказа
  amount: string;             // Сумма заказа
  number: string;             // Номер счета
  name: string;               // Имя получателя
  currency: string;           // Валюта
  method: string;             // Метод оплаты
  bankName: string;           // Название банка
  bankCode: string;           // Код банка
  created_at: string;         // Дата создания
  state: TransactionState;    // Состояние транзакции
  status: string;             // Статус
  message: string;            // Сообщение
  success_uri?: string;       // URI для успешной оплаты
  fail_uri?: string;          // URI для неудачной оплаты
  logo_url?: string;          // URL логотипа
  check_required?: boolean;   // Требуется ли проверка
}
```

### TransactionState
```typescript
type TransactionState = 
  | 'pending'     // В ожидании
  | 'in_check'    // На проверке
  | 'finished'    // Завершена
  | 'success'     // Успешна
  | 'canceled'    // Отменена
  | 'expired'     // Истекла
  | 'dispute'     // Спор
  | 'failed';     // Неудачна
```

## Ограничения

- Максимальный размер файла: 5 MB
- Поддерживаемые форматы: JPG, PNG, PDF
- Rate limiting: 100 запросов в минуту на IP
- Polling: не чаще чем каждые 30 секунд

## Примеры использования

### Полный цикл транзакции

```javascript
// 1. Получение данных заказа
const response = await fetch(`${API_BASE_URL}/ORDER_ID`);
const orderData = await response.json();

// 2. Получение методов оплаты
const methodsResponse = await fetch(
  `${API_BASE_URL}/ORDER_ID/methods?currency=RUB`
);
const methods = await methodsResponse.json();

// 3. Создание инвойса
const invoiceResponse = await fetch(
  `${API_BASE_URL}/ORDER_ID/payments`,
  {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ method: 'bank_transfer' })
  }
);

// 4. Загрузка подтверждения
const formData = new FormData();
formData.append('file', file);
formData.append('status', 'check_uploaded');

const uploadResponse = await fetch(
  `${API_BASE_URL}/ORDER_ID`,
  {
    method: 'PATCH',
    body: formData
  }
);
```

