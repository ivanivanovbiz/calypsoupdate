# apps/payments/signals.py
from django.db.models.signals import post_save, pre_save, post_delete
from django.dispatch import receiver
from django.utils import timezone
from .models import PaymentRequest
from .tasks import expire_payment_request

# @receiver(post_save, sender=PaymentRequest)
# def schedule_expire_on_create(sender, instance: PaymentRequest, created, **kwargs):
#     # Планируем задачу ровно на expires_at при создании
#     if created and instance.expires_at:
#         eta = instance.expires_at
#         if eta < timezone.now():
#             eta = timezone.now()
#         expire_payment_request.apply_async(args=[str(instance.pk)], eta=eta)

# @receiver(pre_save, sender=PaymentRequest)
# def reschedule_on_expires_change(sender, instance: PaymentRequest, **kwargs):
#     """
#     Если кто-то вручную поменял expires_at на будущую дату (ре-резерв, продление),
#     при сохранении создадим новую отложенную задачу.
#     """
#     if not instance.pk:
#         return
#     try:
#         old = PaymentRequest.objects.get(pk=instance.pk)
#     except PaymentRequest.DoesNotExist:
#         return
#     if old.expires_at != instance.expires_at and instance.expires_at:
#         eta = instance.expires_at
#         if eta < timezone.now():
#             eta = timezone.now()
#         # Ставим новую задачу. Старую отменять не обязательно — она пройдёт проверку статуса.
#         expire_payment_request.apply_async(args=[str(instance.pk)], eta=eta)

from django.db.models import Sum
from .models import ACTIVE_PAYMENT_STATUSES

def sync_bank_details_active_load(bank_details_id):
    """
    Пересчитывает и обновляет поле active_load для конкретного BankDetails.
    Вызывается при изменении или удалении связанных PaymentRequest.
    """
    if not bank_details_id:
        return
        
    from apps.users.models import BankDetails
    from decimal import Decimal
    
    total = PaymentRequest.objects.filter(
        bank_details_id=bank_details_id,
        status__in=ACTIVE_PAYMENT_STATUSES
    ).aggregate(total=Sum('amount'))['total']
    
    active_load = Decimal(total or 0).quantize(Decimal("0.01"))
    
    BankDetails.objects.filter(pk=bank_details_id).update(active_load=active_load)

@receiver(post_save, sender=PaymentRequest)
def update_active_load_on_save(sender, instance: PaymentRequest, **kwargs):
    sync_bank_details_active_load(instance.bank_details_id)

@receiver(post_save, sender=PaymentRequest)
def update_active_load_on_status_change(sender, instance: PaymentRequest, created, update_fields, **kwargs):
    # Если мы принудительно обновили статус без общего .save() (например, update_fields)
    if not created and update_fields and 'status' in update_fields:
        sync_bank_details_active_load(instance.bank_details_id)

@receiver(post_delete, sender=PaymentRequest)
def update_active_load_on_delete(sender, instance: PaymentRequest, **kwargs):
    sync_bank_details_active_load(instance.bank_details_id)
