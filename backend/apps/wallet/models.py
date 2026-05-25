from django.db import models
from apps.users.models import User
from cryptography.fernet import Fernet
from .choices import TRANSACTION_STATUS, WITHDRAW_STATUS, TRANSACTION_TYPE, USDT_TRANSACTION_STATUS
from django.conf import settings
from decimal import Decimal
from django.db import models
from django.utils import timezone


class Wallet(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='wallet')
    address = models.CharField(max_length=34, unique=True) 
    private_key_encrypted = models.BinaryField()  
    role = models.CharField(max_length=20, default='worker')  
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Wallet for {self.user.full_name}: {self.address}"

    def decrypt_private_key(self):
        """Расшифровка приватного ключа."""
        fernet = Fernet(settings.ENCRYPTION_KEY)
        return fernet.decrypt(self.private_key_encrypted).decode()

    def set_private_key(self, private_key):
        """Шифрование и сохранение приватного ключа."""
        fernet = Fernet(settings.ENCRYPTION_KEY)
        self.private_key_encrypted = fernet.encrypt(private_key.encode())

class CryptoTransaction(models.Model):
    
    sender = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name='sent_transactions', null=True, blank=True)
   

    amount = models.DecimalField(max_digits=18, decimal_places=6)
    tx_hash = models.CharField(max_length=128, blank=True, null=True, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    actions = models.CharField(
        max_length=20, default='translation', choices=TRANSACTION_TYPE
    )
    status = models.CharField(
        max_length=20, default='pending', choices=TRANSACTION_STATUS)
    
    target_address = models.CharField(max_length=128, blank=True, null=True, 
                                     help_text="Внешний адрес получателя (для вывода) или адрес депозита (для входящих транзакций)")

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        if self.actions == 'deposit':
            # Для депозитов будем указывать 'target_address' как адрес, на который поступил депозит
            return f"Deposit to {self.target_address} | {self.amount} USDT ({self.status})"
        elif self.actions == 'withdrawal':
            # Для вывода указывать отправителя и 'target_address'
            sender_name = self.sender.full_name if self.sender else "Unknown Sender"
            return f"Withdrawal by {sender_name} to {self.target_address} | {self.amount} USDT ({self.status})"
        else: # Предположительно 'translation'
            # Внутренние переводы без recipient станут сложнее.
            # Если это "translation", то sender_name -> target_address выглядит странно.
            # Возможно, для внутренних переводов вам понадобится другая модель,
            # или recipient должен быть добавлен обратно с null=True.
            sender_name = self.sender.full_name if self.sender else "Unknown"
            return f"Internal transaction from {sender_name} | {self.amount} USDT ({self.status})"

class WithdrawalRequest(models.Model):
    user = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name='withdrawals')
    amount = models.DecimalField(max_digits=18, decimal_places=6)
    destination_address = models.CharField(max_length=64)
    status = models.CharField(
        max_length=20, default='pending', choices=WITHDRAW_STATUS)
    tx_hash = models.CharField(max_length=128, blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    processed_at = models.DateTimeField(blank=True, null=True)

    def __str__(self):
        return f"{self.user.full_name} | {self.amount} USDT → {self.destination_address}"

class UsdtTransactionsRequest(models.Model):
    request_user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='transactions'
    )
    amount = models.DecimalField(max_digits=18, decimal_places=6)
    destination_address = models.CharField(max_length=64)
    status = models.CharField(
        verbose_name='Статуст транзакции',
        max_length=20,
        choices=USDT_TRANSACTION_STATUS,
        default='pending'
    )
    created_at = models.DateTimeField(auto_now_add=True)
    def __str__(self):
        return f"{self.request_user.full_name} | {self.amount} USDT → {self.destination_address}"

class DepositAccount(models.Model):
    user = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name='deposit', unique=True) 
    balance = models.IntegerField(
        verbose_name='Баланс в депозите'
    )
    
    



class Deposit(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Ожидает"
        CONFIRMED = "confirmed", "Подтверждён"
        REJECTED = "rejected", "Отклонён"
        EXPIRED = "expired", "Просрочен"

    user = models.ForeignKey("users.User", on_delete=models.CASCADE, related_name="deposits")
    base_amount = models.DecimalField(max_digits=18, decimal_places=6)      # целевая «целая» сумма
    expected_amount = models.DecimalField(max_digits=18, decimal_places=6)  # base + suffix/1e6
    short_id_tail = models.PositiveIntegerField()                           # short_id % 1_000_000 (0..999_999)
    to_address = models.CharField(max_length=64, default=settings.TRON_RECEIVE_ADDRESS)
    token_contract = models.CharField(max_length=64, default=settings.TRON_USDT_CONTRACT)
    network = models.CharField(max_length=16, default="tron")
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING)

    tx_hash = models.CharField(max_length=128, null=True, blank=True, db_index=True)
    tx_amount = models.DecimalField(max_digits=18, decimal_places=6, null=True, blank=True)
    tx_from = models.CharField(max_length=64, null=True, blank=True)
    tx_confirmations = models.IntegerField(null=True, blank=True)
    tx_timestamp = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    confirmed_at = models.DateTimeField(null=True, blank=True)
    expires_at = models.DateTimeField()

    def mark_confirmed(self):
        self.status = self.Status.CONFIRMED
        self.confirmed_at = timezone.now()
        self.save(update_fields=["status", "confirmed_at"])

    def mark_rejected(self):
        self.status = self.Status.REJECTED
        self.save(update_fields=["status"])

    def mark_expired(self):
        self.status = self.Status.EXPIRED
        self.save(update_fields=["status"])

    @staticmethod
    def build_expected_amount(base_amount: Decimal, short_id: int) -> (Decimal, int):
        tail = short_id % 10_000  # 4 знака
        return (
            base_amount.quantize(Decimal("1")) + (Decimal(tail) / Decimal("1e4")).quantize(Decimal("1.0000")),
            tail,
        )
