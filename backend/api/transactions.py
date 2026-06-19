from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import logging

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from django.utils.dateparse import parse_date, parse_datetime
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from api.users.pagination import StandardResultsSetPagination
from apps.integration.models import Appeal, PartnerTransaction, PaymentRequest
from apps.integration.settlement import reconcile_partner_payment
from apps.integration.statuses import EXPIRABLE_PAYMENT_STATUSES
from apps.integration.tasks import send_callback_task
from apps.notifications.services import TelegramDisputeService

logger = logging.getLogger(__name__)


class AllTransactionsView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = StandardResultsSetPagination

    def get(self, request):
        self._expire_overdue_payment_requests()
        qs = self._get_queryset(request)
        paginator = self.pagination_class()
        page = paginator.paginate_queryset(qs, request, view=self)
        return paginator.get_paginated_response([self._serialize_payment(payment) for payment in page])

    def patch(self, request, payment_id=None):
        if not self._is_admin(request.user):
            return Response({"detail": "Недостаточно прав."}, status=status.HTTP_403_FORBIDDEN)

        try:
            payment = self._update_payment(request, payment_id)
        except PaymentRequest.DoesNotExist:
            return Response({"detail": "Транзакция не найдена."}, status=status.HTTP_404_NOT_FOUND)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except (InvalidOperation, TypeError):
            return Response({"detail": "Некорректное числовое значение."}, status=status.HTTP_400_BAD_REQUEST)
        return Response(self._serialize_payment(payment))

    def post(self, request, payment_id=None):
        if not self._is_admin(request.user):
            return Response({"detail": "Недостаточно прав."}, status=status.HTTP_403_FORBIDDEN)

        payment = self._get_queryset(request).filter(payment_id=payment_id).first()
        if not payment:
            return Response({"detail": "Транзакция не найдена."}, status=status.HTTP_404_NOT_FOUND)

        event = request.data.get("event") or f"payment.{payment.status}"
        try:
            send_callback_task(str(payment.payment_id), event=event)
        except Exception as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"sent": True, "event": event})

    def _get_queryset(self, request):
        user = request.user
        qs = (
            PaymentRequest.objects.select_related(
                "merchant",
                "merchant__method",
                "merchant__user",
                "bank_details",
                "bank_details__user",
                "partner_transaction",
                "partner_transaction__partner_method",
                "partner_transaction__partner_method__partner",
            )
            .prefetch_related(
                "cascade_attempts",
                "cascade_attempts__partner_method",
                "cascade_attempts__partner_method__partner",
            )
        )

        if not self._is_admin(user):
            qs = qs.filter(
                Q(merchant__user=user)
                | Q(bank_details__user=user)
                | Q(partner_transaction__partner_method__partner__user=user)
            )

        qs = self._apply_source_filter(qs, request)
        qs = self._apply_status_filter(qs, request)
        qs = self._apply_search_filters(qs, request)
        qs = self._apply_invoice_filter(qs, request)
        qs = self._apply_date_filters(qs, request)
        return qs.order_by("-created_at", "-payment_id")

    def _expire_overdue_payment_requests(self, limit=200):
        payment_ids = list(
            PaymentRequest.objects
            .filter(status__in=EXPIRABLE_PAYMENT_STATUSES, expires_at__isnull=False, expires_at__lte=timezone.now())
            .order_by("expires_at")
            .values_list("payment_id", flat=True)[:limit]
        )

        for payment_id in payment_ids:
            try:
                with transaction.atomic():
                    payment = (
                        PaymentRequest.objects
                        .select_for_update()
                        .get(payment_id=payment_id)
                    )
                    if not payment.is_expired:
                        continue
                    payment.mark_rejected_timeout()
                    PartnerTransaction.objects.filter(payment_request=payment).update(external_status="expired")
                self._send_callback_safely(payment_id, "payment.expired")
            except PaymentRequest.DoesNotExist:
                continue
            except Exception as exc:
                logger.warning("[transactions_expiry_sweeper] payment_id=%s error=%s", payment_id, exc)

    def _send_callback_safely(self, payment_id, event):
        try:
            send_callback_task(str(payment_id), event=event)
        except Exception as exc:
            logger.warning("[transactions_expiry_sweeper] callback payment_id=%s error=%s", payment_id, exc)

    def _apply_source_filter(self, qs, request):
        sources = self._requested_sources(request)
        if not sources:
            return qs

        allowed = Q()
        if "payment_request" in sources:
            allowed |= Q(partner_transaction__isnull=True)
        if "partner_transaction" in sources:
            allowed |= Q(partner_transaction__isnull=False)
        return qs.filter(allowed) if allowed else qs.none()

    def _apply_status_filter(self, qs, request):
        status_value = request.query_params.get("status")
        if not status_value:
            return qs

        return qs.filter(status=status_value)

    def _apply_search_filters(self, qs, request):
        transaction_id = (request.query_params.get("transaction_id") or request.query_params.get("q") or "").strip()
        if transaction_id:
            qs = qs.filter(
                Q(payment_id__icontains=transaction_id)
                | Q(merchant_order_id__icontains=transaction_id)
                | Q(partner_transaction__id__icontains=transaction_id)
                | Q(partner_transaction__external_payment_id__icontains=transaction_id)
            )

        merchant_id = (request.query_params.get("merchant_id") or "").strip()
        if merchant_id:
            qs = qs.filter(
                Q(merchant_order_id__icontains=merchant_id)
            )

        provider_id = (request.query_params.get("provider_id") or "").strip()
        if provider_id:
            provider_query = (
                Q(partner_transaction__partner_method__partner__name__icontains=provider_id)
                | Q(partner_transaction__partner_method__display_name__icontains=provider_id)
                | Q(partner_transaction__external_payment_id__icontains=provider_id)
                | Q(cascade_attempts__provider_name__icontains=provider_id)
                | Q(cascade_attempts__method_name__icontains=provider_id)
            )
            if provider_id.isdigit():
                provider_query |= (
                    Q(partner_transaction__partner_method__partner_id=int(provider_id))
                    | Q(partner_transaction__partner_method_id=int(provider_id))
                    | Q(cascade_attempts__partner_method__partner_id=int(provider_id))
                    | Q(cascade_attempts__partner_method_id=int(provider_id))
                )
            qs = qs.filter(provider_query).distinct()

        return qs

    def _apply_invoice_filter(self, qs, request):
        value = str(request.query_params.get("only_invoice") or "").lower()
        if value not in {"1", "true", "yes", "on"}:
            return qs
        return qs.filter(Q(bank_details__isnull=False) | Q(partner_transaction__isnull=False))

    def _apply_date_filters(self, qs, request):
        date_from = self._parse_date_param(request.query_params.get("date_from"))
        if date_from:
            qs = qs.filter(created_at__gte=date_from)

        date_to = self._parse_date_param(request.query_params.get("date_to"), end_of_day=True)
        if date_to:
            qs = qs.filter(created_at__lte=date_to)

        return qs

    def _requested_sources(self, request):
        raw = request.query_params.get("source") or request.query_params.get("type")
        if not raw:
            return None
        return {item.strip() for item in raw.split(",") if item.strip()}

    def _is_admin(self, user):
        return bool(
            getattr(user, "is_staff", False)
            or getattr(user, "is_superuser", False)
            or getattr(user, "role", None) in ("admin", "superadmin")
        )

    def _parse_date_param(self, value, end_of_day=False):
        if not value:
            return None

        parsed = parse_datetime(value)
        if parsed:
            return timezone.make_aware(parsed) if timezone.is_naive(parsed) else parsed

        parsed_date = parse_date(value)
        if not parsed_date:
            return None

        suffix = "T23:59:59.999999" if end_of_day else "T00:00:00"
        parsed = parse_datetime(f"{parsed_date.isoformat()}{suffix}")
        return timezone.make_aware(parsed) if timezone.is_naive(parsed) else parsed

    def _update_payment(self, request, payment_id):
        with transaction.atomic():
            payment = (
                PaymentRequest.objects.select_for_update()
                .select_related(
                    "merchant",
                    "merchant__method",
                    "bank_details",
                    "bank_details__user",
                    "partner_transaction",
                    "partner_transaction__partner_method",
                    "partner_transaction__partner_method__partner",
                )
                .get(payment_id=payment_id)
            )

            partner_tx = getattr(payment, "partner_transaction", None)
            old_status = payment.status
            had_active_appeal = Appeal.objects.filter(payment_request=payment).exclude(status__in=["resolved", "rejected"]).exists()
            update_fields = set()

            decimal_fields = {
                "amount": "amount",
                "rate": "rate",
                "merchant_fee_pct": "merchant_fee_pct_snapshot",
                "partner_fee_pct": "partner_fee_pct_snapshot",
            }
            for incoming_field, model_field in decimal_fields.items():
                if incoming_field not in request.data:
                    continue
                setattr(payment, model_field, Decimal(str(request.data.get(incoming_field))))
                update_fields.add(model_field)

            if "status" in request.data:
                payment.status = str(request.data.get("status"))
                update_fields.add("status")

            if partner_tx:
                self._settle_partner_payment(payment, partner_tx, update_fields)
            else:
                self._settle_local_payment(payment, old_status, update_fields)

            if update_fields:
                payment.save(update_fields=list(update_fields))
            if payment.status == "paid":
                Appeal.objects.filter(payment_request=payment).exclude(status="resolved").update(status="resolved")
                if old_status == "dispute" or had_active_appeal:
                    transaction.on_commit(lambda p=payment: TelegramDisputeService.notify_dispute_success(p))
            elif payment.status in {"rejected", "expired"}:
                Appeal.objects.filter(payment_request=payment).exclude(status__in=["resolved", "rejected"]).update(status="rejected")

            partner_status = request.data.get("partner_status")
            if partner_tx and ("partner_status" in request.data or "status" in request.data):
                partner_tx.external_status = str(partner_status or payment.status)
                partner_tx.save(update_fields=["external_status", "updated_at"])

        return self._get_queryset(request).filter(payment_id=payment_id).first()

    def _settle_partner_payment(self, payment, partner_tx, update_fields):
        reconcile_partner_payment(payment, partner_tx, update_fields)

    def _settle_local_payment(self, payment, old_status, update_fields):
        if old_status != "paid" and payment.status == "paid":
            from apps.integration.views import process_payment_confirmation

            response = process_payment_confirmation(payment)
            if not response.get("status"):
                raise ValueError(response.get("message") or "Не удалось подтвердить платеж.")
            update_fields.clear()
            return

        if old_status == "paid" and payment.status != "paid":
            payment.confirmed = False
            payment.confirmed_at = None
            update_fields.update({"confirmed", "confirmed_at"})

    def _merchant_share(self, payment):
        amount = self._decimal_or_none(payment.amount) or Decimal("0")
        rate = self._decimal_or_none(payment.rate) or Decimal("0")
        if rate <= 0:
            return Decimal("0.00")

        fee_pct = self._decimal_or_none(payment.merchant_fee_pct_snapshot)
        if fee_pct is None:
            fee_pct = self._decimal_or_none(getattr(getattr(payment.merchant, "method", None), "payin_fee_pct", None)) or Decimal("0")

        gross = (amount / rate).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        return (gross * (Decimal("100") - fee_pct) / Decimal("100")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    def _platform_profit(self, payment, partner_method=None):
        amount = self._decimal_or_none(payment.amount) or Decimal("0")
        rate = self._decimal_or_none(payment.rate) or Decimal("0")
        if rate <= 0:
            return Decimal("0.00")

        merchant_fee_pct = self._decimal_or_none(payment.merchant_fee_pct_snapshot) or Decimal("0")
        partner_fee_pct = self._decimal_or_none(payment.partner_fee_pct_snapshot)
        if partner_fee_pct is None:
            partner_fee_pct = self._decimal_or_none(getattr(partner_method, "commission_pct", None)) or Decimal("0")

        gross = (amount / rate).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        return (gross * (merchant_fee_pct - partner_fee_pct) / Decimal("100")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    def _serialize_payment(self, payment):
        partner_tx = getattr(payment, "partner_transaction", None)
        is_partner = partner_tx is not None

        payload = {
            "id": str(partner_tx.id if is_partner else payment.payment_id),
            "source": "partner_transaction" if is_partner else "payment_request",
            "amount": str(payment.amount),
            "currency": payment.currency,
            "status": payment.status,
            "external_status": partner_tx.external_status if is_partner else None,
            "created_at": partner_tx.created_at if is_partner else payment.created_at,
            "confirmed_at": payment.confirmed_at,
            "expires_at": payment.expires_at,
            "reject_reason": payment.reject_reason,
            "reason": payment.reject_reason,
            "receipt_url": self._receipt_url(payment),
            "rate": str(payment.rate) if payment.rate is not None else None,
            "method": payment.method,
            "payment_request_id": str(payment.payment_id),
            "merchant_order_id": payment.merchant_order_id,
            "merchant_fee_pct_snapshot": str(payment.merchant_fee_pct_snapshot) if payment.merchant_fee_pct_snapshot is not None else None,
            "partner_fee_pct_snapshot": str(payment.partner_fee_pct_snapshot) if payment.partner_fee_pct_snapshot is not None else None,
            "merchant": self._merchant_payload(payment.merchant),
            "worker": self._worker_payload(payment.bank_details.user if payment.bank_details else None),
            "partner": None,
            "bank_details": self._bank_details_payload(payment.bank_details),
            "cascade_attempts": self._cascade_attempts_payload(payment),
            **self._payment_financials(payment),
        }

        if is_partner:
            payload.update(
                {
                    "external_payment_id": partner_tx.external_payment_id,
                    "payment_request_id": str(payment.payment_id),
                    "provider_rate": self._provider_rate_payload(partner_tx),
                    "partner": self._partner_payload(partner_tx.partner_method.partner if partner_tx.partner_method else None),
                    "external_bank_details": partner_tx.external_bank_details,
                    **self._payment_financials(payment, partner_method=partner_tx.partner_method),
                }
            )

        return payload

    def _receipt_url(self, payment):
        receipt = getattr(payment, "receipt", None)
        if not receipt:
            return None
        try:
            request = getattr(self, "request", None)
            return request.build_absolute_uri(receipt.url) if request else receipt.url
        except Exception:
            return None

    def _provider_rate_payload(self, partner_tx):
        if not partner_tx:
            return None
        rate = self._decimal_or_none(getattr(partner_tx, "provider_rate", None))
        if rate is not None:
            return str(rate)

        details = partner_tx.external_bank_details if isinstance(partner_tx.external_bank_details, dict) else {}
        for key in ("provider_rate", "rate", "exchange_rate", "course", "providerRate"):
            value = details.get(key)
            rate = self._decimal_or_none(value)
            if rate is not None:
                return str(rate)
        return None

    def _user_payload(self, user):
        if not user:
            return None
        return {
            "id": user.id,
            "full_name": user.full_name,
            "email": user.email,
            "role": user.role,
        }

    def _bank_details_payload(self, bank_details):
        if not bank_details:
            return None
        return {
            "id": bank_details.id,
            "bank_name": bank_details.bank_name,
            "full_name": bank_details.full_name,
            "user": self._user_payload(bank_details.user),
        }

    def _merchant_payload(self, merchant):
        if not merchant:
            return None
        return {
            "id": str(merchant.merchant_id),
            "name": merchant.name,
            "user": self._user_payload(merchant.user),
        }

    def _worker_payload(self, worker):
        if not worker:
            return None
        return self._user_payload(worker)

    def _partner_payload(self, partner):
        if not partner:
            return None
        return {
            "id": partner.id,
            "name": partner.name,
        }

    def _cascade_attempts_payload(self, payment):
        attempts = list(payment.cascade_attempts.all())
        if not attempts and getattr(payment, "partner_transaction", None):
            partner_tx = payment.partner_transaction
            partner_method = partner_tx.partner_method
            attempts = [
                {
                    "created_at": partner_tx.created_at,
                    "provider_name": partner_method.partner.name if partner_method and partner_method.partner else "",
                    "method_name": partner_method.display_name if partner_method else "",
                    "status": partner_tx.external_status or "success",
                    "error": "",
                    "http_status": None,
                    "duration_ms": None,
                    "external_payment_id": partner_tx.external_payment_id,
                }
            ]

        result = []
        for attempt in attempts:
            if isinstance(attempt, dict):
                result.append(attempt)
                continue

            result.append({
                "created_at": attempt.created_at,
                "provider_name": attempt.provider_name or (
                    attempt.partner_method.partner.name if attempt.partner_method and attempt.partner_method.partner else ""
                ),
                "method_name": attempt.method_name or (attempt.partner_method.display_name if attempt.partner_method else ""),
                "status": attempt.status,
                "error": attempt.error,
                "http_status": attempt.http_status,
                "duration_ms": attempt.duration_ms,
                "external_payment_id": attempt.external_payment_id,
            })
        return result

    def _decimal_or_none(self, value):
        if value in (None, ""):
            return None
        try:
            return Decimal(str(value))
        except (InvalidOperation, TypeError, ValueError):
            return None

    def _format_decimal(self, value, places="0.01"):
        dec = self._decimal_or_none(value)
        if dec is None:
            return None
        return str(dec.quantize(Decimal(places), rounding=ROUND_HALF_UP))

    def _payment_financials(self, payment, partner_method=None):
        if not payment:
            return {
                "worker_percent": None,
                "merchant_fee_pct": None,
                "partner_fee_pct": None,
                "worker_profit_fiat": None,
                "worker_profit_usdt": None,
                "partner_profit_usdt": None,
                "merchant_profit_usdt": None,
                "platform_profit_usdt": None,
            }

        amount = self._decimal_or_none(payment.amount)
        rate = self._decimal_or_none(payment.rate)
        merchant_fee_pct = self._decimal_or_none(payment.merchant_fee_pct_snapshot)
        partner_fee_pct = self._decimal_or_none(payment.partner_fee_pct_snapshot)
        worker_percent = self._decimal_or_none(payment.worker_percent_at_confirm)

        worker = getattr(getattr(payment, "bank_details", None), "user", None)
        if worker_percent is None and worker is not None:
            worker_percent = self._decimal_or_none(getattr(worker, "percent", None))

        if merchant_fee_pct is None:
            merchant_method = getattr(getattr(payment, "merchant", None), "method", None)
            merchant_fee_pct = self._decimal_or_none(getattr(merchant_method, "payin_fee_pct", None)) or Decimal("0")

        if partner_fee_pct is None:
            partner_fee_pct = self._decimal_or_none(getattr(partner_method, "commission_pct", None)) or Decimal("0")

        gross_usdt = None
        if amount is not None and rate is not None and rate > 0:
            gross_usdt = (amount / rate).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

        worker_profit_fiat = None
        worker_profit_usdt = None
        if amount is not None and worker_percent is not None:
            worker_profit_fiat = (amount * worker_percent / Decimal("100")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            if rate is not None and rate > 0:
                worker_profit_usdt = (worker_profit_fiat / rate).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

        partner_profit_usdt = None
        merchant_profit_usdt = None
        if gross_usdt is not None:
            merchant_profit_usdt = (
                gross_usdt * (Decimal("100") - (merchant_fee_pct or Decimal("0"))) / Decimal("100")
            ).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            if partner_fee_pct is not None and partner_fee_pct > 0:
                partner_profit_usdt = (
                    gross_usdt * partner_fee_pct / Decimal("100")
                ).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

        platform_profit_usdt = self._decimal_or_none(getattr(payment, "profit_usdt", None))
        if platform_profit_usdt is None and gross_usdt is not None:
            if partner_profit_usdt is not None:
                platform_profit_usdt = (
                    gross_usdt * ((merchant_fee_pct or Decimal("0")) - partner_fee_pct) / Decimal("100")
                ).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            elif worker_profit_usdt is not None:
                total_fee_usdt = (
                    gross_usdt * (merchant_fee_pct or Decimal("0")) / Decimal("100")
                ).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
                platform_profit_usdt = (
                    total_fee_usdt - worker_profit_usdt
                ).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

        return {
            "worker_percent": self._format_decimal(worker_percent),
            "merchant_fee_pct": self._format_decimal(merchant_fee_pct),
            "partner_fee_pct": self._format_decimal(partner_fee_pct),
            "worker_profit_fiat": self._format_decimal(worker_profit_fiat),
            "worker_profit_usdt": self._format_decimal(worker_profit_usdt),
            "partner_profit_usdt": self._format_decimal(partner_profit_usdt),
            "merchant_profit_usdt": self._format_decimal(merchant_profit_usdt),
            "platform_profit_usdt": self._format_decimal(platform_profit_usdt),
        }
