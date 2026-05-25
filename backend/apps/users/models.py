from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models
from .choices import ROLE_CHOICES, STATUS_CHOICES
from django.utils.timezone import now
from decimal import Decimal
import random
from django.core.exceptions import ValidationError
from django.db.models import Q, F
from django.core.validators import MinValueValidator
from django.db.models import Sum

from django.db import IntegrityError, transaction
import uuid
from django.conf import settings
from cryptography.fernet import Fernet
import secrets
import hashlib

class CustomUserManager(BaseUserManager):
    def create_user(self, full_name, password=None, **extra_fields):
        if not full_name:
            raise ValueError('Поле "ФИО" обязательно для логина.')
        user = self.model(full_name=full_name, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, full_name, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        return self.create_user(full_name, password, **extra_fields)


class User(AbstractUser):
    username = None

    # --- СЛУЧАЙНЫЙ ЧИСЛОВОЙ ID 4 цифры ---
    short_id = models.PositiveIntegerField(
        unique=True, db_index=True, editable=False, null=True, blank=True,
        help_text="Случайный числовой ID длиной 4 цифры (1000–9999)."
    )
    # --------------------------------------

    full_name = models.CharField(max_length=45, unique=True, verbose_name='ФИО')
    email = models.CharField(max_length=45, unique=True, verbose_name='Почта')
    role = models.CharField(max_length=10, choices=ROLE_CHOICES)
    percent = models.DecimalField(
        max_digits=5, decimal_places=2, null=True, blank=True,
        help_text="Индивидуальный процент, назначается только работникам (6-8% и более)"
    )
    telegram_id = models.CharField(
        max_length=64, blank=True, null=True,
        help_text="Telegram ID для уведомлений"
    )
    is_online = models.BooleanField(default=False)
    is_blocked = models.BooleanField(default=False)
    is_deleted = models.BooleanField(default=False)

    usdt_collateral = models.DecimalField(
        max_digits=18, decimal_places=6, default=Decimal('0.00'),
        verbose_name='Залог USDT',
        help_text='Сумма, которая блокируется в качестве залога.'
    )

    # Основной рабочий депозит
    usdt_deposit = models.DecimalField(
        max_digits=18, decimal_places=6, default=Decimal('0.00'),
        verbose_name='Основной депозит USDT',
        help_text='Депозит сотрудника в USDT, доступный для работы с реквизитами.'
    )

    deposit_target_usdt = models.DecimalField(
        max_digits=18, decimal_places=6, default=Decimal('0.00'),
        verbose_name='Требуемый залог (USDT)',
        help_text='Минимальная сумма, которую сотрудник обязан залить как залог.'
    )

    total_worked_amount = models.DecimalField(
        max_digits=18, decimal_places=6, default=Decimal('0.00'),
        verbose_name='Отработанная сумма',
        help_text='Сумма, "отработанная" сотрудником через подтвержденные заявки.'
    )

    worker_share = models.DecimalField(
        max_digits=18, decimal_places=2, default=Decimal('0.00'),
        verbose_name='Доля сотрудника',
        help_text=''
    )

    usdt_debt = models.DecimalField(
        max_digits=18, decimal_places=6, default=Decimal('0.00'),
        validators=[MinValueValidator(Decimal('0.0'))],
        verbose_name='Долг по реквизитам (USDT)',
        help_text='Сумма активных заявок, выданных на реквизиты пользователя.'
    )

    allowed_method_types = models.ManyToManyField(
        "integration.MethodType",
        blank=True,
        related_name="allowed_workers",
        help_text="Какие методы доступны сотруднику: c2c, sbp или оба.",
    )

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = ['role', 'full_name']

    objects = CustomUserManager()

    # ===== Бизнес-метрики/вспомогательные методы =====
    @property
    def collateral_deficit(self):
        """Сколько ещё нужно внести в залог до целевого значения."""
        need = self.deposit_target_usdt - self.usdt_collateral
        return need if need > 0 else Decimal('0.00')

    def accrue_debt(self, amount: Decimal):
        """
        Увеличить долг (когда выдали реквизит под заявку).
        """
        if amount <= 0:
            return
        amount = amount.quantize(Decimal("0.000001"))
        with transaction.atomic():
            u = type(self).objects.select_for_update().get(pk=self.pk)
            u.usdt_debt = (u.usdt_debt + amount).quantize(Decimal("0.000001"))
            u.save(update_fields=["usdt_debt"])

    def release_debt(self, amount: Decimal):
        """
        Снизить долг (когда заявка подтверждена/отклонена/истекла). Не даём уйти в минус.
        """
        if amount <= 0:
            return
        amount = amount.quantize(Decimal("0.000001"))
        with transaction.atomic():
            u = type(self).objects.select_for_update().get(pk=self.pk)
            new_val = u.usdt_debt - amount
            if new_val < 0:
                new_val = Decimal("0.000000")
            u.usdt_debt = new_val.quantize(Decimal("0.000001"))
            u.save(update_fields=["usdt_debt"])

    def apply_topup_usdt(self, amount: Decimal) -> dict:
        """
        Пополнение баланса: сперва добиваем залог (usdt_collateral),
        остаток уходит в основной депозит (usdt_deposit).
        """
        if amount <= 0:
            raise ValueError("Сумма пополнения должна быть > 0")

        amount = amount.quantize(Decimal("0.000001"))

        with transaction.atomic():
            user = type(self).objects.select_for_update().get(pk=self.pk)

            deficit = user.deposit_target_usdt - user.usdt_collateral
            if deficit < 0:
                deficit = Decimal("0.00")

            to_collateral = min(amount, deficit)
            to_main = amount - to_collateral

            if to_collateral > 0:
                user.usdt_collateral += to_collateral
            if to_main > 0:
                user.usdt_deposit += to_main

            user.save(update_fields=["usdt_collateral", "usdt_deposit"])

            return {"to_collateral": to_collateral, "to_main": to_main}

    # -------- генерация short_id --------
    @staticmethod
    def _gen_short_id() -> int:
        # 1000..9999 (ровно 4 цифры)
        return random.randint(1000, 9999)

    def _ensure_short_id(self, max_attempts: int = 10):
        if self.short_id:
            return
        for _ in range(max_attempts):
            candidate = self._gen_short_id()
            if not type(self).objects.filter(short_id=candidate).exists():
                self.short_id = candidate
                return
        raise RuntimeError("Не удалось сгенерировать уникальный short_id после нескольких попыток.")
    # ------------------------------------

    @property
    def available_working_balance(self) -> Decimal:
        """Сколько доступно для новых лимитов с учётом долга."""
        v = self.usdt_deposit - self.usdt_debt
        return v if v > 0 else Decimal('0.00')

    def save(self, *args, **kwargs):
        self._ensure_short_id()
        # на случай гонки – перехватим уникальный конфликт и попробуем ещё раз
        for _ in range(3):
            try:
                with transaction.atomic():
                    return super().save(*args, **kwargs)
            except IntegrityError as e:
                # если упали по unique(short_id) – пересоздадим и повторим
                self.short_id = None
                self._ensure_short_id()
                last_error = e
        
        # если три раза не повезло – отдаём ошибку
        raise last_error

    def recompute_debt_from_db(self) -> Decimal:
        """
        Пересчитать долг из БД: сумма amounts всех PENDING заявок,
        выданных на мои активные реквизиты. Полезно как санитарная операция.
        """
        from apps.integration.models import PaymentRequest
        total = (
            PaymentRequest.objects.filter(
                status="pending",
                bank_details__user=self,
            ).aggregate(s=Sum("amount")).get("s") or Decimal("0")
        )
        total = Decimal(total).quantize(Decimal("0.000001"))
        with transaction.atomic():
            u = type(self).objects.select_for_update().get(pk=self.pk)
            u.usdt_debt = total
            u.save(update_fields=["usdt_debt"])
        return total

    # Роли
    def is_admin(self):
        return self.role == 'admin'

    def is_worker(self):
        return self.role == 'worker'

    def can_create_bank_details_for_amount(self, requested_max_limit):
        current_total_bank_details_limit = self.bank_details.filter(
            status=True
        ).aggregate(total_limit=models.Sum('max_limit'))['total_limit'] or 0
        return (current_total_bank_details_limit + requested_max_limit) <= self.usdt_deposit

    def __str__(self):
        return self.full_name

class LoginLog(models.Model):
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    timestamp = models.DateTimeField(auto_now_add=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.TextField(null=True, blank=True)
    device = models.CharField(max_length=128, null=True, blank=True)
    browser = models.CharField(max_length=128, null=True, blank=True)
    os = models.CharField(max_length=128, null=True, blank=True)
    location = models.CharField(max_length=128, null=True, blank=True)
    status = models.CharField(max_length=16, choices=[('success', 'Успех'), ('fail', 'Ошибка')])

class BankDetails(models.Model):
    user = models.ForeignKey(
        'users.User', on_delete=models.CASCADE,
        related_name='bank_details'
    )

    token = models.TextField(
        verbose_name="Секретный токен",
        blank=True,
        editable=False,
        help_text="Зашифрованный токен для PUSH-уведомлений."
    )

    token_hash = models.CharField(
        max_length=64,
        unique=True,
        null=True, blank=True, # Разрешаем NULL временно для существующих записей
        db_index=True,
        editable=False
    )
    is_deleted = models.BooleanField(
        default=False, 
        verbose_name="В архиве (удалён)", 
        db_index=True
    )
    # Кто владелец реквизита (ФИО)
    full_name = models.CharField(max_length=64, verbose_name="ФИО")

    # Одно из этих полей должно быть заполнено
    account_number = models.CharField(
        max_length=64, blank=True, null=True, verbose_name="Номер счёта"
    )
    card_number = models.CharField(
        max_length=32, blank=True, null=True, verbose_name="Номер карты"
    )
    phone_sbp = models.CharField(
        max_length=25, blank=True, null=True, verbose_name="Номер телефона (СБП)"
    )

    # Лимиты одной транзакции
    txn_min_limit = models.DecimalField(
        max_digits=18, decimal_places=2, default=Decimal("0.00"),
        verbose_name="Минимальный лимит транзакции"
    )
    txn_max_limit = models.DecimalField(
        max_digits=18, decimal_places=2,
        verbose_name="Максимальный лимит транзакции"
    )

    # Курсы
    created_rate = models.DecimalField(
        max_digits=18, decimal_places=8, null=True, blank=True,
        verbose_name="Курс при создании (USDT→RUB)"
    )
    rate = models.DecimalField(max_digits=18, decimal_places=8, null=True, blank=True, verbose_name="Курс")

    # Служебные поля
    status = models.BooleanField(default=True, verbose_name="Активен")
    is_busy = models.BooleanField(
        default=False,
        help_text="Реквизит временно занят в текущей выдаче."
    )
    last_used_at = models.DateTimeField(
        auto_now=True,
        help_text="Дата/время последнего использования."
    )
    created_date = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField(
        null=True,
        blank=True,
        db_index=True,
        help_text="When set, the requisite is not eligible for new payments after this time.",
    )

    bank_name = models.CharField(max_length=100, blank=True, null=True)

    # Общий лимит и его заполнение (в RUB).
    # max_limit = 0 -> безлимит.
    max_limit = models.DecimalField(
        max_digits=18, decimal_places=2, default=Decimal("0.00"),
        verbose_name="Общий лимит реквизита (RUB)"
    )
    
    # Денормализованная "Активная Нагрузка" для быстрого поиска
    active_load = models.DecimalField(
        max_digits=18, decimal_places=2, default=Decimal("0.00"),
        verbose_name="Текущая активная нагрузка (RUB)",
        db_index=True
    )
    
    limit_fill = models.DecimalField(
        max_digits=18, decimal_places=2, default=Decimal("0.00"),
        verbose_name="Сколько уже проведено по лимиту (RUB)"
    )

    busy_reserved_amount = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    busy_reserved_debt_usdt = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    # Опционально: срок брони, если у тебя есть это поле
    # busy_expires_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "Реквизит"
        verbose_name_plural = "Реквизиты"
        indexes = [
            # Основной индекс для BankDetailsExternalView — фильтр кандидатов
            models.Index(
                fields=["status", "is_deleted", "user_id"],
                name="bd_candidate_lookup",
            ),
            # Индекс для ORDER BY last_used_at ASC NULLS FIRST, created_date
            models.Index(
                fields=["last_used_at", "created_date"],
                name="bd_last_used_ordering",
            ),
        ]
        constraints = [
            # txn_min_limit >= 0
            models.CheckConstraint(
                check=Q(txn_min_limit__gte=0),
                name="bankdetails_txn_min_ge_0",
            ),
            # txn_max_limit > 0
            models.CheckConstraint(
                check=Q(txn_max_limit__gt=0),
                name="bankdetails_txn_max_gt_0",
            ),
            # txn_max_limit >= txn_min_limit
            models.CheckConstraint(
                check=Q(txn_max_limit__gte=F("txn_min_limit")),
                name="bankdetails_txn_max_ge_min",
            ),
            # хотя бы одно из (account_number | card_number | phone_sbp) не NULL
            models.CheckConstraint(
                check=(
                    Q(account_number__isnull=False) |
                    Q(card_number__isnull=False) |
                    Q(phone_sbp__isnull=False)
                ),
                name="bankdetails_one_of_identifiers_not_null",
            ),
            # max_limit >= 0
            models.CheckConstraint(
                check=Q(max_limit__gte=0),
                name="bankdetails_max_limit_ge_0",
            ),
            # limit_fill >= 0
            models.CheckConstraint(
                check=Q(limit_fill__gte=0),
                name="bankdetails_limit_fill_ge_0",
            ),
            # Constraint для max_limit удален, чтобы апелляции могли превышать лимит
        ]

    def clean(self):
        # На уровне модели не допускаем все три пустыми/пустыми строками
        if not any([
            (self.account_number or "").strip(),
            (self.card_number or "").strip(),
            (self.phone_sbp or "").strip(),
        ]):
            raise ValidationError(
                "Заполните одно из полей: номер счёта, номер карты или телефон СБП."
            )

        # Локальные валидации
        if self.txn_min_limit is not None and self.txn_max_limit is not None:
            if self.txn_min_limit < 0:
                raise ValidationError("Минимальный лимит транзакции не может быть отрицательным.")
            if self.txn_max_limit <= 0:
                raise ValidationError("Максимальный лимит транзакции должен быть больше 0.")
            if self.txn_max_limit < self.txn_min_limit:
                raise ValidationError("Максимальный лимит не может быть меньше минимального.")

        if self.max_limit and self.max_limit < 0:
            raise ValidationError("Общий лимит не может быть отрицательным.")
        if self.limit_fill and self.limit_fill < 0:
            raise ValidationError("Заполнение общего лимита не может быть отрицательным.")
        if (self.max_limit or 0) > 0 and (self.limit_fill or 0) > (self.max_limit or 0):
            raise ValidationError("Заполнение общего лимита не может превышать общий лимит.")

    def _encrypt_token(self, raw_token: str) -> str:
        """Шифрует токен с использованием секретного ключа проекта."""
        f = Fernet(settings.ENCRYPTION_KEY.encode())
        return f.encrypt(raw_token.encode()).decode()

    def decrypt_token(self) -> str:
        """Расшифровывает токен."""
        if not self.token:
            return ""
        try:
            f = Fernet(settings.ENCRYPTION_KEY.encode())
            return f.decrypt(self.token.encode()).decode()
        except Exception:
            # В случае ошибки (например, неверный ключ) возвращаем пустую строку
            return ""

    def save(self, *args, **kwargs):
        # Генерируем и шифруем токен только при создании нового объекта
        if not self.pk and not self.token:
            raw_token = secrets.token_urlsafe(32)
            self.token = self._encrypt_token(raw_token)
            self.token_hash = hashlib.sha256(raw_token.encode()).hexdigest()
        super().save(*args, **kwargs)

    @property
    def display_identifier(self) -> str:
        """Удобный идентификатор для отображения в админке/логах."""
        if (self.card_number or "").strip():
            cn = self.card_number.strip()
            return f"Карта •••• {cn[-4:]}" if len(cn) >= 4 else f"Карта {cn}"
        if (self.account_number or "").strip():
            an = self.account_number.strip()
            return f"Счёт {an}"
        if (self.phone_sbp or "").strip():
            return f"СБП {self.phone_sbp.strip()}"
        return "—"

    @property
    def available_limit(self):
        """
        Доступный остаток общего лимита (RUB) или None, если max_limit == 0 (безлимит).
        """
        if not self.max_limit or self.max_limit <= 0:
            return None
        return (self.max_limit - (self.limit_fill or Decimal("0.00"))).quantize(Decimal("0.01"))

    def __str__(self):
        return f"{self.user} — {self.display_identifier}"
    
    @property
    def is_expired(self) -> bool:
        return bool(self.expires_at and now() >= self.expires_at)

class UserActionLog(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    action = models.CharField(max_length=255)
    path = models.CharField(max_length=255)
    method = models.CharField(max_length=10)
    timestamp = models.DateTimeField(default=now)

    def __str__(self):
        return f"{self.user.username} {self.method} {self.path} at {self.timestamp}"


class AllowedIP(models.Model):
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='allowed_ip'
    )
    ip_adress = models.CharField(
        verbose_name="Разрешённый IP"
    )
    
class Transaction(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    sender = models.ForeignKey(
        'BankDetails', related_name='sent_transactions',
        on_delete=models.CASCADE
    )
    receiver = models.ForeignKey(
        'BankDetails', related_name='received_transactions',
        on_delete=models.CASCADE
    )
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    status = models.CharField(max_length=12, choices=STATUS_CHOICES, default='new')
    profit = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    def save(self, *args, **kwargs):
        # Запрещаем переводы самому себе
        if self.sender_id == self.receiver_id:
            raise ValueError("Нельзя переводить самому себе")

        # Доход вычисляется из процента отправителя
        percent = self.sender.user.percent or 0
        self.profit = self.amount * (percent / 100)

        super().save(*args, **kwargs)

    def __str__(self):
        return f"Заявка {self.id} от {self.sender} к {self.receiver}"
    

class PaymentRequest(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="payment_requests")
    requested_sum = models.PositiveIntegerField()
    bank_detail = models.ForeignKey(
        'BankDetails',
        on_delete=models.PROTECT,
        related_name='integration_requests'  # уникальное имя
    )
    created_at = models.DateTimeField(auto_now_add=True)
    confirmed = models.BooleanField(default=False)
    confirmed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']
