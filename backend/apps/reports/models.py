from django.db import models
from django.utils import timezone
from datetime import timedelta

from apps.users.models import User, BankDetails
from apps.wallet.models import UsdtTransactionsRequest

APPEAL_STATUS_CHOICES = [
    ('waiting', 'Ожидает оператора'),
    ('rejected', 'Отклонена'),
    ('confirmed', 'Подтверждена'),
]

class Appeal(models.Model):
    status = models.CharField(max_length=20, choices=APPEAL_STATUS_CHOICES, default='waiting')
    employee = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        limit_choices_to={'role': 'worker'},
        related_name='appeals'
    )
    new_amount = models.DecimalField(max_digits=18, decimal_places=6)
    original_amount = models.DecimalField(max_digits=18, decimal_places=6)
    transaction_request = models.ForeignKey(
        UsdtTransactionsRequest,
        on_delete=models.CASCADE,
        related_name='appeals'
    )
    created_at = models.DateTimeField(auto_now_add=True)
    active_until = models.DateTimeField()
    bank_details = models.ForeignKey(BankDetails, on_delete=models.SET_NULL, null=True, blank=True)
    description = models.TextField(blank=True, null=True)

    def is_expired(self):
        return timezone.now() > self.active_until

    def save(self, *args, **kwargs):
        if not self.active_until:
            self.active_until = timezone.now() + timedelta(minutes=10)
        self.original_amount = self.transaction_request.amount
        super().save(*args, **kwargs)

    def __str__(self):
        return f"Апелляция по заявке #{self.transaction_request.id} — {self.status}"