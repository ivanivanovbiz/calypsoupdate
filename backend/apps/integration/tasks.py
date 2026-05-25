# apps/payments/tasks.py
from celery import shared_task
from django.utils import timezone
from apps.users.models import BankDetails
from .models import PaymentRequest
from .statuses import EXPIRABLE_PAYMENT_STATUSES, is_expirable_status
from .logging_utils import mask_secret, redact_payload
import logging
logger = logging.getLogger(__name__)

from decimal import Decimal, ROUND_HALF_UP
from django.db import transaction

import json, hmac, hashlib, requests

@shared_task(bind=True)
def send_callback_task(self, payment_request_id, event="payment.paid"):
    logger.info("send callback start %s", event)

    # 1) Получаем платёж
    try:
        payment = (PaymentRequest.objects
                   .select_related("merchant")
                   .get(pk=payment_request_id))
    except PaymentRequest.DoesNotExist:
        logger.warning("[callback] PaymentRequest %s not found.", payment_request_id)
        return

    merchant = payment.merchant
    callback_url = (merchant.callback_url if merchant else None) or payment.callback_url
    if not merchant or not callback_url:
        logger.warning("[callback] No merchant or callback URL for payment %s.", payment_request_id)
        return

    # 2) Готовим payload (приводим UUID к строке)
    appeals = list(payment.appeals.values("appeal_id", "status", "reason"))
    for a in appeals:
        # appeal_id может быть UUID → делаем str
        a["appeal_id"] = str(a["appeal_id"])

    body = {
        "event": event,
        "payment_id": str(payment.payment_id),     # UUID → str
        "orderId": payment.merchant_order_id or str(payment.payment_id),
        "amount": str(payment.amount),             # Decimal → str (или float по требованиям API)
        "currency": payment.currency,
        "status": payment.status,
        "appeals": appeals,
        "created_at": payment.created_at.isoformat(),
    }

    # 3) Каноничный JSON → байты (то же уходит в сеть и подписывается)
    raw = json.dumps(
        body,
        ensure_ascii=False,            # оставляем UTF-8
        separators=(",", ":"),         # без лишних пробелов
        sort_keys=True                 # стабильный порядок ключей
    ).encode("utf-8")

    # 4) Подпись
    signature = hmac.new(
        merchant.secret_key.encode("utf-8"),
        raw,
        hashlib.sha256
    ).hexdigest()

    headers = {
        "Content-Type": "application/json",
        "X-Signature": signature,
    }

    logger.info("[callback] payload payment_id=%s event=%s body=%s", payment.payment_id, event, redact_payload(body))

    # 5) Отправляем
    try:
        r = requests.post(callback_url, data=raw, headers=headers, timeout=5)
        r.raise_for_status()
        logger.info(
            "[callback] response payment_id=%s url=%s status_code=%s body=%s signature=%s",
            payment.payment_id,
            callback_url,
            r.status_code,
            r.text[:1000],
            mask_secret(signature),
        )
    except requests.RequestException as exc:
        logger.exception("[callback] %s → ERROR: %s", payment.payment_id, exc)
        raise self.retry(exc=exc, countdown=30)


@shared_task(name="apps.integration.tasks.expire_payment_request", bind=True, max_retries=1, default_retry_delay=10)
def expire_payment_request(self, payment_pk: str):
    """
    Если заявка протухла (pending + expires_at <= now):
      1) переводим её в rejected (timeout),
      2) снимаем с работника резерв долга (usdt_debt -= reserved),
         где reserved определяется так:
           - pr.debt_reserved_usdt (если есть),
           - иначе pr.amount_usdt (если есть),
           - иначе amount / pr.rate (если rate > 0),
           - иначе 0.
      3) Не уходим ниже нуля.
    """
    logger.info("expire start", extra={"task_id": self.request.id, "payment_id": payment_pk})
    from .models import PartnerTransaction

    
    # with transaction.atomic():
    #     n = (PaymentRequest.objects
    #          .filter(pk=payment_pk, status="pending")
    #          .update(status="expired", expires_at=timezone.now()))
    # logger.info("expire result", extra={"payment_id": payment_pk, "updated_rows": n})



    try:
        # берём связанные сущности сразу
        pr = (
            PaymentRequest.objects
            .select_related("bank_details__user")
            .get(payment_id=payment_pk)
        )
    except PaymentRequest.DoesNotExist:
        logger.info("expire_payment_request: payment %s not found, skip", payment_pk)
        return

    now = timezone.now()
    logger.info(
        "expire_payment_request: pk=%s, expires_at=%s, now=%s, status=%s",
        payment_pk, getattr(pr, "expires_at", None), now, pr.status
    )

    # условия протухания
    if not is_expirable_status(pr.status) or not pr.expires_at or now < pr.expires_at:
        logger.info("expire_payment_request: pk=%s not expired or not expirable, skip", payment_pk)
        return 

    # Рассчитываем сумму к освобождению долга
    release_usdt = Decimal("0.00")

    # Всегда считаем по курсу заявки
    # if hasattr(pr, "debt_reserved_usdt") and pr.debt_reserved_usdt:
    #     release_usdt = Decimal(pr.debt_reserved_usdt)
    # elif hasattr(pr, "amount_usdt") and pr.amount_usdt:
    #     release_usdt = Decimal(pr.amount_usdt)
    # else:
    # пробуем посчитать по зафиксированному курсу заявки (если он был сохранён)
    try:
        amt = Decimal(pr.amount or 0)
        rate = Decimal(pr.rate or 0)
        if amt > 0 and rate > 0:
            release_usdt = (amt / rate).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    except Exception:
        release_usdt = Decimal("0.00")

    worker = getattr(getattr(pr, "bank_details", None), "user", None)

    with transaction.atomic():
        # 1) Снимаем долг с работника (не уходим ниже 0)
        if worker and release_usdt > 0:
            # лочим строку пользователя
            u_model = type(worker)
            u_locked = u_model.objects.select_for_update().get(pk=worker.pk)
            current_debt = Decimal(u_locked.usdt_debt or 0)
            new_debt = current_debt - release_usdt
            if new_debt < 0:
                new_debt = Decimal("0.00")
            u_locked.usdt_debt = new_debt.quantize(Decimal("0.01"))
            u_locked.save(update_fields=["usdt_debt"])
    
            logger.info(
                "expire_payment_request: pk=%s released_usdt=%s worker_debt_after=%s",
                payment_pk, str(release_usdt), str(u_locked.usdt_debt)
            )
        else:
            logger.info(
                "expire_payment_request: pk=%s no worker or zero release_usdt=%s",
                payment_pk, str(release_usdt)
            )

        # 2) Переводим заявку в expired по таймауту
        if hasattr(pr, "mark_rejected_timeout"):
            pr.mark_rejected_timeout()
            PartnerTransaction.objects.filter(payment_request=pr).update(external_status="expired")
            transaction.on_commit(
                lambda: send_callback_task.delay(str(pr.pk), event="payment.expired")
            )

        else:
            pr.status = "expired"
            pr.reject_reason = "timeout" if hasattr(pr, "reject_reason") else getattr(pr, "reject_reason", None)
            pr.rejected_at = now if hasattr(pr, "rejected_at") else getattr(pr, "rejected_at", None)
            pr.save(update_fields=[f for f in ["status", "reject_reason", "rejected_at"] if hasattr(pr, f)])
            PartnerTransaction.objects.filter(payment_request=pr).update(external_status="expired")
            transaction.on_commit(
                lambda: send_callback_task.delay(str(pr.pk), event="payment.expired")
            )


@shared_task(name="apps.integration.tasks.expire_stale_payment_requests")
def expire_stale_payment_requests(limit: int = 200):
    """
    Fallback sweeper for pending payments whose one-off ETA task was missed.
    """
    expired_ids = list(
        PaymentRequest.objects
        .filter(status__in=EXPIRABLE_PAYMENT_STATUSES, expires_at__isnull=False, expires_at__lte=timezone.now())
        .order_by("expires_at")
        .values_list("pk", flat=True)[:limit]
    )
    for payment_id in expired_ids:
        expire_payment_request.delay(str(payment_id))

    if expired_ids:
        logger.info("expire_stale_payment_requests: scheduled=%s", len(expired_ids))
    return len(expired_ids)


@shared_task(name="apps.integration.tasks.expire_bank_details", bind=True, max_retries=1, default_retry_delay=10)
def expire_bank_details(self, bank_details_id: int):
    logger.info("expire_bank_details start", extra={"task_id": self.request.id, "bank_details_id": bank_details_id})

    now = timezone.now()
    with transaction.atomic():
        try:
            bank_details = BankDetails.objects.select_for_update().get(pk=bank_details_id)
        except BankDetails.DoesNotExist:
            logger.info("expire_bank_details: bank_details %s not found, skip", bank_details_id)
            return

        if not bank_details.status:
            logger.info("expire_bank_details: bank_details %s already inactive, skip", bank_details_id)
            return

        if not bank_details.expires_at or now < bank_details.expires_at:
            logger.info(
                "expire_bank_details: bank_details %s not expired, expires_at=%s now=%s, skip",
                bank_details_id,
                bank_details.expires_at,
                now,
            )
            return

        bank_details.status = False
        bank_details.save(update_fields=["status"])
        logger.info("expire_bank_details: bank_details %s status set to inactive", bank_details_id)


@shared_task(name="apps.integration.tasks.sync_partner_transactions")
def sync_partner_transactions():
    """
    Периодический опрос партнеров о зависших транзакциях,
    на случай если вебхук не дошел.
    """
    from datetime import timedelta
    from .models import PartnerTransaction
    from .adapters.factory import get_adapter
    from .settlement import reconcile_partner_payment

    # Ищем транзакции, которые висят больше 5 минут
    time_threshold = timezone.now() - timedelta(minutes=5)
    
    pending_txs = PartnerTransaction.objects.select_related(
        "partner_method", "payment_request"
    ).filter(
        external_status__in=["pending", "created", "process", "processing", "in_check", "new"],
        created_at__lte=time_threshold
    )

    for tx in pending_txs:
        try:
            adapter = get_adapter(tx.partner_method)
            logger.info(
                "[partner_status_sync] poll partner_tx_id=%s payment_id=%s partner_method_id=%s adapter_type=%s external_id=%s current_status=%s",
                tx.id,
                tx.payment_request_id,
                tx.partner_method_id,
                tx.partner_method.adapter_type,
                tx.external_payment_id,
                tx.external_status,
            )
            new_status = adapter.get_status(tx)
            logger.info(
                "[partner_status_sync] result partner_tx_id=%s external_id=%s old_status=%s new_status=%s",
                tx.id,
                tx.external_payment_id,
                tx.external_status,
                new_status,
            )
            
            if new_status and new_status != tx.external_status:
                with transaction.atomic():
                    locked_tx = (
                        PartnerTransaction.objects
                        .select_for_update()
                        .select_related("payment_request", "payment_request__merchant", "partner_method")
                        .get(pk=tx.pk)
                    )
                    pr = locked_tx.payment_request
                    update_fields = {"status"}
                    pr.status = new_status
                    reconcile_partner_payment(pr, locked_tx, update_fields)
                    pr.save(update_fields=list(update_fields))

                    locked_tx.external_status = new_status
                    locked_tx.save(update_fields=["external_status", "updated_at"])
                
        except Exception as e:
            logger.exception("Failed to sync partner transaction %s: %s", tx.id, e)



