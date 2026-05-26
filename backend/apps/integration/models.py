# api/models.py
import uuid
from django.db import models
from django.conf import settings
from django.utils.timezone import now
from django.utils.crypto import get_random_string
from apps.users.models import BankDetails
from .choices import API_TOKEN_SCOPES, PAYMENT_STATUS_CHOICES, APPEAL_STATUS_CHOICES
from .statuses import is_expirable_status
import re
from django.core.exceptions import ValidationError

from django.db.models import Q
from django.core.validators import MaxValueValidator, MinValueValidator
from decimal import Decimal
from datetime import timedelta
from django.db import models, transaction
from django.utils import timezone


TRON_ADDR_RE = re.compile(r"^T[1-9A-HJ-NP-Za-km-z]{33}$")  # base58, длина 34, начинается с T


# --- курсы -----------------------------------------------------------
class RateSource(models.TextChoices):
    RAPIRA  = "rapira",  "Rapira"
    RAPIRA_RED = "rapirared", "Rapira red"
    RAPIRA_GREEN = "rapiragreen", "Rapira green"
    # BINANCE = "binance", "Binance"
    BYBIT   = "bybit",   "Bybit"
    HYBRID  = "hybrid",  "Hybrid"

class RateProvider(models.Model):
    """
    Храним ЛЮБОЙ источник курса.
    Пример:  name='Rapira USDT/RUB', url='https://api.rapira.net/...', api_key=''
    """
    name       = models.CharField(max_length=64, unique=True)
    url        = models.URLField()
    api_key    = models.CharField(max_length=128, blank=True, null=True)
    is_active  = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name



# --- комисcия площадки ---------------------------------------------
class PlatformCommission(models.Model):
    percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)  # 0-100
    updated = models.DateTimeField(auto_now=True)

class MethodType(models.Model):
    slug = models.SlugField(max_length=32, unique=True, primary_key=True)
    name = models.CharField(max_length=64)

    def __str__(self):
        return self.name

# integration/models.py
class MerchantMethod(models.Model):
    """Готовые методы, которые создаёт админ."""
    # METHOD_CHOICES = [("c2c", "C2C"), ("sbp", "СБП")]
    CHAIN_CHOICES = [
        ("TRON-TRC20", "TRON (TRC20)"),
        ("ETH-ERC20", "Ethereum (ERC20)"),
        ("BSC-BEP20", "BSC (BEP20)"),
    ]

    # method_type   = models.CharField(max_length=8, choices=METHOD_CHOICES)
    method_types = models.ManyToManyField(
        MethodType, 
        related_name="merchant_methods",
        verbose_name="Типы методов"
    )
    partner_methods = models.ManyToManyField(
        "PartnerMethod",
        blank=True,
        related_name="merchant_methods",
        verbose_name="Провайдерские методы",
        help_text="Если заполнено, заявки по этому методу маршрутизируются только в выбранные методы провайдеров.",
    )
    display_name  = models.CharField(max_length=64)
    currency      = models.CharField(max_length=8, default="RUB")
    is_active     = models.BooleanField(default=True)
    payin_fee_pct = models.DecimalField(
        max_digits=5, decimal_places=2, default=0,
        validators=[MinValueValidator(0), MaxValueValidator(100)]
    )

    rate_provider = models.CharField(
        max_length=20,
        choices=(
            ("rapira", "Rapira"),
            ("rapirared", "Rapira red"),
            ("rapiragreen", "Rapira green"),
            ("bybit", "Bybit"),
            ("hybrid", "Hybrid"),
        ),
        default="rapira"
    )

    # --- Новые поля для крипто-адреса ---
    wallet_network = models.CharField(
        max_length=16, choices=CHAIN_CHOICES, default="TRON-TRC20",
        help_text="Сеть адреса (например, TRON TRC20 для USDT)."
    )

    wallet_address = models.CharField(
        max_length=64, blank=True, null=True, db_index=True,
        help_text="Адрес кошелька в выбранной сети (для TRON начинается с T...)."
    )
    # wallet_memo = models.CharField(
    #     max_length=64, blank=True, null=True,
    #     help_text="Memo/Tag, если требуется (обычно пусто для TRON)."
    # )

    def clean(self):
        # Базовая проверка формата TRON, если выбрана сеть TRON-TRC20
        if self.wallet_network == "TRON-TRC20" and self.wallet_address:
            if not TRON_ADDR_RE.match(self.wallet_address):
                raise ValidationError({"wallet_address": "Некорректный TRON (TRC20) адрес. Должен начинаться с 'T' и быть base58 длиной 34."})

    def __str__(self):
        # addr = (self.wallet_address[:6] + "…" + self.wallet_address[-4:]) if self.wallet_address else "—"
        methods_list = [t.name for t in self.method_types.all()]
        
        # 2. Объединяем их в одну строку через запятую
        methods = ", ".join(methods_list)
        addr = (self.wallet_address[:6] + "…" + self.wallet_address[-4:]) if self.wallet_address else "—"

        # return f"{self.get_method_type_display()} · {self.display_name} · {self.wallet_network} · {addr}"
        return f"{methods} · {self.display_name} · {self.wallet_network} · {addr}"


    class Meta:
        constraints = [
            # Уникальность адреса в рамках сети (если адрес задан)
            models.UniqueConstraint(
                fields=["wallet_network", "wallet_address"],
                name="uniq_wallet_network_address",
                condition=Q(wallet_address__isnull=False),
            ),
        ]

class Merchant(models.Model):
    """
    Профиль мерчанта. Один мерчант — один пользователь Django.
    """
    merchant_id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user        = models.OneToOneField(                 # ← добавлено
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="merchant",
        help_text="Учётная запись, под которой мерчант входит в кабинет"
    )

    name        = models.CharField(max_length=120)
    balance     = models.DecimalField(max_digits=18, decimal_places=2, default=0)
    is_active   = models.BooleanField(default=True)
    requisite_ttl_minutes = models.PositiveSmallIntegerField(
        default=15,
        validators=[MinValueValidator(1), MaxValueValidator(1440)],
        help_text="How many minutes issued requisites/payment details stay valid for this merchant.",
    )

    method      = models.ForeignKey(
    MerchantMethod,
        on_delete=models.PROTECT,
        related_name="merchants",
        null=True
    )
    methods = models.ManyToManyField(
        MerchantMethod,
        blank=True,
        related_name="merchant_profiles",
        help_text="Методы шлюзов, доступные мерчанту. Каждый метод должен иметь один конкретный тип метода.",
    )
    assigned_workers = models.ManyToManyField(
        settings.AUTH_USER_MODEL,
        blank=True,
        related_name="preferred_by_merchants",
        help_text="Приоритетные сотрудники для этого мерчанта."
    )
    assigned_partners = models.ManyToManyField(
        "Partner",
        blank=True,
        related_name="preferred_by_merchants",
        help_text="Приоритетные партнеры для этого мерчанта."
    )

    # callback / secret
    secret_key   = models.CharField(max_length=64)
    callback_url = models.URLField(blank=True, null=True)
    success_url = models.URLField(blank=True, null=True)
    fail_url = models.URLField(blank=True, null=True)
    flow_url = models.URLField(blank=True, null=True)
    dispute_telegram_chat_id = models.CharField(
        max_length=64,
        blank=True,
        default="",
        help_text="ID Telegram-чата мерчанта для диспутов",
    )
    method_settings = models.JSONField(
        default=dict,
        blank=True,
        help_text="Индивидуальные настройки методов мерчанта по slug: комиссии, курс, TTL, каскад провайдеров.",
    )

    created_at   = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name
    


# --- методы мерчанта -----------------------------------------------
# class MethodType(models.TextChoices):
#     C2C = "c2c", "C2C"
#     SBP = "sbp", "СБП"

# core/models.py

# --- транзакции (бывшие PaymentRequest) -----------------------------
class PaymentStatus(models.TextChoices):
    PENDING  = "pending",  "Создан"
    PAID     = "paid",     "Оплачено"
    EXPIRED  = "expired",  "Истёк срок"
    INVOICE  = "process",  "В процессе"
    DISPUTE  = "dispute",  "Спор"
    CANCELED = "canceled", "Отмена"

ACTIVE_PAYMENT_STATUSES = (
    "pending",
    "checking",
    "process",
    "processing",
    "paid",
    "appeal",
)

ACTIVE_PAYMENT_STATUSES_CONFLICT = (
    "pending",
    "checking",
    "process",
    "processing",
    "appeal",
)






class PaymentRequest(models.Model):
    payment_id   = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    merchant     = models.ForeignKey(
        "Merchant", on_delete=models.CASCADE,
        related_name="payments", null=True
    )
    # method    = models.ForeignKey("MerchantMethod", on_delete=models.PROTECT,
    #                               related_name="payments")

    method = models.CharField(
        max_length=256, null=True, blank=True,
        help_text="Тип метода мерчанта (например, 'c2c' или 'sbp')"
    )

    bank_details = models.ForeignKey(
        BankDetails, on_delete=models.SET_NULL,
        null=True, blank=True, related_name="payment_requests"
    )

    amount       = models.DecimalField(max_digits=12, decimal_places=2)
    currency     = models.CharField(max_length=10, default="RUB")
    rate         = models.DecimalField(max_digits=18, decimal_places=8, null=True)
    description  = models.TextField(blank=True, null=True)
    merchant_order_id = models.CharField(max_length=128, blank=True, default="", db_index=True)
    callback_url = models.URLField(blank=True, null=True)
    success_url = models.URLField(blank=True, null=True)
    fail_url = models.URLField(blank=True, null=True)
    receipt = models.FileField(
        upload_to="payment_receipts/%Y/%m/%d/",
        null=True,
        blank=True,
        help_text="Чек, прикрепленный клиентом в платежном окне.",
    )

    status       = models.CharField(
        max_length=16,
        choices=PAYMENT_STATUS_CHOICES,
        default="pending"
    )
    created_at   = models.DateTimeField(auto_now_add=True, db_index=True)
    confirmed    = models.BooleanField(default=False)
    confirmed_at = models.DateTimeField(null=True, blank=True)

    # новые поля
    expires_at   = models.DateTimeField(null=True, blank=True, db_index=True)
    reject_reason = models.CharField(max_length=64, blank=True, default="")

    # Снимок процента сотрудника в момент подтверждения.
    # null=True — существующие строки получат NULL, миграция безопасна.
    worker_percent_at_confirm = models.DecimalField(
        max_digits=5, decimal_places=2,
        null=True, blank=True,
        help_text="Процент сотрудника, зафиксированный в момент подтверждения заявки."
    )
    merchant_fee_pct_snapshot = models.DecimalField(
        max_digits=5, decimal_places=2,
        null=True, blank=True,
        help_text="Снимок комиссии мерчанта на момент создания заявки."
    )
    partner_fee_pct_snapshot = models.DecimalField(
        max_digits=5, decimal_places=2,
        null=True, blank=True,
        help_text="Снимок комиссии провайдера на момент создания заявки."
    )
    profit_usdt = models.DecimalField(
        max_digits=18, decimal_places=6,
        default=0,
        help_text="Внутренняя прибыль платформы по заявке в USDT. Не передается наружу."
    )
    merchant_balance_applied_usdt = models.DecimalField(
        max_digits=18,
        decimal_places=2,
        default=Decimal("0.00"),
        help_text="Сколько USDT уже начислено на баланс мерчанта по этой заявке.",
    )

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "Транзакция"
        verbose_name_plural = "Транзакции"
        indexes = [
            # Для Exists-подзапроса в BankDetailsExternalView (conflict check)
            models.Index(
                fields=["bank_details", "status", "amount"],
                name="pr_conflict_check",
            ),
            models.Index(
                fields=["-created_at", "-payment_id"],
                name="pr_feed_order",
            ),
        ]

    def save(self, *args, **kwargs):
        # если новая заявка и дедлайн не установлен — ставим на 15 минут
        if self._state.adding and not self.expires_at:
            self.expires_at = timezone.now() + timedelta(minutes=15)
        super().save(*args, **kwargs)

    @property
    def is_expired(self) -> bool:
        """Проверка: просрочена ли заявка"""
        return (
            is_expirable_status(self.status)
            and self.expires_at is not None
            and timezone.now() >= self.expires_at
        )

    def mark_rejected_timeout(self):
        """Перевести заявку в expired, если она просрочена."""
        from .models import BankDetails  # чтобы избежать цикличного импорта
        with transaction.atomic():
            pr = PaymentRequest.objects.select_for_update().get(pk=self.pk)
            if is_expirable_status(pr.status) and pr.expires_at and timezone.now() >= pr.expires_at:
                pr.status = "expired"
                pr.reject_reason = "timeout"
                pr.save(update_fields=["status", "reject_reason"])
                if pr.bank_details_id:
                    BankDetails.objects.filter(pk=pr.bank_details_id).update(is_busy=False)

class Appeal(models.Model):
    appeal_id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    payment_request = models.ForeignKey(
        PaymentRequest,
        on_delete=models.CASCADE,
        related_name='appeals',
        # Здесь мы ссылаемся на PaymentRequest, поэтому важно, чтобы
        # его первичный ключ был согласован (т.е., payment_id)
        to_field='payment_id', # <-- ДОБАВИТЬ ЭТО для явной ссылки на UUID
        help_text="The payment request this appeal is related to."
    )
    reason = models.TextField()
    status = models.CharField(
        max_length=16,
        choices=APPEAL_STATUS_CHOICES,
        default='received'
    )
    # Оригинальная замороженная сумма в USDT при создании апелляции
    # Используется при отклонении для освобождения правильной суммы долга
    frozen_amount_usdt = models.DecimalField(
        max_digits=18, 
        decimal_places=6, 
        null=True, 
        blank=True,
        help_text="Замороженная сумма в USDT при создании апелляции"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Appeal {self.appeal_id} for Payment {self.payment_request.payment_id} - {self.status}" # Изменено на payment_id




class APIToken(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='api_tokens',
        help_text="The user who owns this API token."
    )
    name = models.CharField(
        max_length=100,
        help_text="A unique name for this API integration."
    )
    key = models.CharField(
        max_length=64,
        unique=True,
        db_index=True,
        help_text="The actual API token key."
    )
    scopes = models.JSONField(
        default=list,
        help_text="List of permissions (scopes) granted to this token."
    )
    created_at = models.DateTimeField(auto_now_add=True)

    merchant = models.ForeignKey(Merchant,related_name='merchant_token',
        on_delete=models.CASCADE,null=True,
                                 
                                 )

    def save(self, *args, **kwargs):
        if not self.key:
            self.key = get_random_string(64) 
        super().save(*args, **kwargs)

    def __str__(self):
        return f"Token for {self.user.email} - {self.name}"
    

class MerchantPayout(models.Model):
    STATUS_CHOICES = [
        ('pending', 'Ожидает подтверждения'),
        ('approved', 'Подтверждено'),
        ('rejected', 'Отклонено'),
    ]

    payout_id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    merchant = models.ForeignKey(Merchant, on_delete=models.CASCADE, related_name="payouts")
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    wallet_address = models.CharField(max_length=255, blank=True, null=True)
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default='pending')
    created_at = models.DateTimeField(auto_now_add=True)
    confirmed_at = models.DateTimeField(null=True, blank=True)
    admin_comment = models.TextField(blank=True, null=True)
    finance_tg_chat_id = models.CharField(max_length=64, blank=True, default="")
    finance_tg_message_id = models.PositiveBigIntegerField(null=True, blank=True)

    def __str__(self):
        return f"Payout {self.payout_id} ({self.merchant.name}) - {self.status}"

class Partner(models.Model):
    ADAPTER_CHOICES = [
        ('standard', 'СТАНДАРТНЫЙ (RocketPay / Calypso)'),
        ('aggrepay', 'Aggrepay'),
        ('pulsar', 'Pulsar'),
    ]

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="partner_profile")
    name = models.CharField(max_length=120)
    adapter_type = models.CharField(
        max_length=32,
        choices=ADAPTER_CHOICES,
        default='standard',
        help_text="Основной тип интеграции провайдера",
    )
    api_url = models.URLField(help_text="Базовый URL API провайдера", blank=True, null=True)
    api_key = models.CharField(max_length=256, help_text="API ключ или Bearer token провайдера", blank=True, null=True)
    callback_secret = models.CharField(max_length=256, blank=True, null=True, help_text="Секрет для подписи запросов/вебхуков")
    dispute_telegram_chat_id = models.CharField(
        max_length=64,
        blank=True,
        default="",
        help_text='ID чата Telegram для диспутов',
    )
    review_telegram_chat_id = models.CharField(
        max_length=64,
        blank=True,
        default="",
        help_text='ID Telegram для статуса "На проверке"',
    )
    provider_bot_business_chat_id = models.CharField(
        max_length=64,
        blank=True,
        default="",
        help_text='ID чата ProviderBot "Бизнес чат"',
    )
    adapter_config = models.JSONField(
        default=dict,
        blank=True,
        help_text="Общие настройки интеграции провайдера: merchantId, endpoints и т.д.",
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name

class PartnerMethod(models.Model):
    ADAPTER_CHOICES = [
        ('standard', 'СТАНДАРТНЫЙ (RocketPay / Calypso)'),
        ('aggrepay', 'Aggrepay'),
        ('pulsar', 'Pulsar'),
    ]

    partner = models.ForeignKey(
        Partner, on_delete=models.CASCADE,
        related_name='methods', null=True, blank=True
    )
    # Совместимость с MethodType как у мерчантов
    method_types = models.ManyToManyField(
        MethodType, 
        related_name="partner_methods",
        verbose_name="Типы методов"
    )

    adapter_type = models.CharField(
        max_length=32, choices=ADAPTER_CHOICES, default='standard',
        help_text="Тип адаптера связи для этого метода"
    )
    adapter_config = models.JSONField(
        default=dict, blank=True,
        help_text="Доп. настройки для адаптера (merchantId, валюты и т.д.)"
    )

    display_name = models.CharField(max_length=64, blank=True, null=True)
    is_active = models.BooleanField(default=True)
    currency = models.CharField(max_length=8, default="RUB")
    commission_pct = models.DecimalField(
        max_digits=5, decimal_places=2, default=0,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
        help_text="Процент комиссии, который берет партнер"
    )
    api_url = models.URLField(help_text="Базовый URL API партнера", blank=True, null=True)
    api_key = models.CharField(max_length=256, help_text="API ключ для интеграции (или Bearer токен)", blank=True, null=True)
    callback_secret = models.CharField(max_length=256, blank=True, null=True, help_text="Секрет для вебхуков / генерации Signature")

    def __str__(self):
        types = ", ".join([t.name for t in self.method_types.all()])
        return f"{self.partner.name if self.partner else '?'}: {self.display_name or types} ({self.currency})"

class PartnerTransaction(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    payment_request = models.OneToOneField(
        'PaymentRequest', on_delete=models.CASCADE,
        related_name='partner_transaction'
    )
    partner_method = models.ForeignKey(
        PartnerMethod, on_delete=models.PROTECT,
        related_name='transactions'
    )
    external_payment_id = models.CharField(max_length=128, db_index=True)
    external_status = models.CharField(max_length=32, default='pending')
    provider_rate = models.DecimalField(
        max_digits=18,
        decimal_places=8,
        null=True,
        blank=True,
        help_text="Курс, который провайдер вернул по этой заявке"
    )
    external_bank_details = models.JSONField(
        default=dict,
        help_text="Реквизиты, выданные партнером"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"PartnerTx {self.external_payment_id} for PR {self.payment_request_id}"

class CascadeAttempt(models.Model):
    payment_request = models.ForeignKey(
        'PaymentRequest',
        on_delete=models.CASCADE,
        related_name='cascade_attempts',
    )
    partner_method = models.ForeignKey(
        PartnerMethod,
        on_delete=models.SET_NULL,
        related_name='cascade_attempts',
        null=True,
        blank=True,
    )
    method_name = models.CharField(max_length=128, blank=True, default="")
    provider_name = models.CharField(max_length=128, blank=True, default="")
    status = models.CharField(max_length=32, default="failed")
    error = models.TextField(blank=True, default="")
    http_status = models.IntegerField(null=True, blank=True)
    duration_ms = models.IntegerField(null=True, blank=True)
    external_payment_id = models.CharField(max_length=128, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]

    def __str__(self):
        return f"{self.provider_name}/{self.method_name}: {self.status}"
