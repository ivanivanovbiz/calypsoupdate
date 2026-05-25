from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from .models import MerchantPayout


def approve_merchant_payout(payout: MerchantPayout) -> MerchantPayout:
    with transaction.atomic():
        locked = (
            MerchantPayout.objects.select_for_update()
            .select_related("merchant")
            .get(pk=payout.pk)
        )
        if locked.status != "pending":
            raise ValidationError("Request already processed.")

        merchant = locked.merchant
        if merchant.balance < locked.amount:
            raise ValidationError("Insufficient balance.")

        merchant.balance -= locked.amount
        merchant.save(update_fields=["balance"])

        locked.status = "approved"
        locked.confirmed_at = timezone.now()
        locked.save(update_fields=["status", "confirmed_at"])
        return locked


def reject_merchant_payout(payout: MerchantPayout, admin_comment: str = "") -> MerchantPayout:
    with transaction.atomic():
        locked = (
            MerchantPayout.objects.select_for_update()
            .select_related("merchant")
            .get(pk=payout.pk)
        )
        if locked.status != "pending":
            raise ValidationError("Request already processed.")

        locked.status = "rejected"
        locked.admin_comment = admin_comment or ""
        locked.save(update_fields=["status", "admin_comment"])
        return locked
