from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

from django.db.models import F
from django.utils import timezone

from .models import Merchant
from .statuses import is_success_status


def decimal_or_none(value):
    if value in (None, ""):
        return None
    try:
        return Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        return None


def merchant_share(payment):
    amount = decimal_or_none(payment.amount) or Decimal("0")
    rate = decimal_or_none(payment.rate) or Decimal("0")
    if rate <= 0:
        return Decimal("0.00")

    fee_pct = decimal_or_none(payment.merchant_fee_pct_snapshot)
    if fee_pct is None:
        fee_pct = decimal_or_none(getattr(getattr(payment.merchant, "method", None), "payin_fee_pct", None)) or Decimal("0")

    gross = (amount / rate).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return (gross * (Decimal("100") - fee_pct) / Decimal("100")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def platform_profit(payment, partner_method=None):
    amount = decimal_or_none(payment.amount) or Decimal("0")
    rate = decimal_or_none(payment.rate) or Decimal("0")
    if rate <= 0:
        return Decimal("0.00")

    merchant_fee_pct = decimal_or_none(payment.merchant_fee_pct_snapshot) or Decimal("0")
    partner_fee_pct = decimal_or_none(payment.partner_fee_pct_snapshot)
    if partner_fee_pct is None:
        partner_fee_pct = decimal_or_none(getattr(partner_method, "commission_pct", None)) or Decimal("0")

    gross = (amount / rate).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return (gross * (merchant_fee_pct - partner_fee_pct) / Decimal("100")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def reconcile_partner_payment(payment, partner_tx, update_fields=None):
    fields = update_fields if update_fields is not None else set()
    applied_share = decimal_or_none(getattr(payment, "merchant_balance_applied_usdt", None)) or Decimal("0.00")
    target_share = merchant_share(payment) if is_success_status(payment.status) else Decimal("0.00")
    balance_delta = (target_share - applied_share).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    if balance_delta and payment.merchant_id:
        Merchant.objects.filter(pk=payment.merchant_id).update(balance=F("balance") + balance_delta)

    payment.merchant_balance_applied_usdt = target_share
    fields.add("merchant_balance_applied_usdt")

    if is_success_status(payment.status):
        payment.confirmed = True
        if not payment.confirmed_at:
            payment.confirmed_at = timezone.now()
        fields.update({"confirmed", "confirmed_at"})
    elif applied_share:
        payment.confirmed = False
        payment.confirmed_at = None
        fields.update({"confirmed", "confirmed_at"})

    payment.profit_usdt = platform_profit(payment, partner_tx.partner_method if partner_tx else None)
    fields.add("profit_usdt")
    return fields
