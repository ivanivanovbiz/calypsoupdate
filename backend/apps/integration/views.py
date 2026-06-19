# api/views.py
from asyncio import exceptions
from apps.integration.tasks import expire_payment_request
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.views import APIView
from rest_framework import serializers, viewsets, permissions
from rest_framework.parsers import JSONParser, MultiPartParser, FormParser
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.pagination import PageNumberPagination
from rest_framework.filters import SearchFilter, OrderingFilter
from api.users.pagination import StandardResultsSetPagination
from datetime import datetime, time
from .models import MethodType
from .serializers import MethodTypeSerializer
import re
import functools
from django.core.exceptions import FieldDoesNotExist
import hashlib

from django.conf import settings
from rest_framework.exceptions import APIException

from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, NotFound, ValidationError
from rest_framework.authentication import SessionAuthentication
from rest_framework_simplejwt.authentication import JWTAuthentication
from django.shortcuts import get_object_or_404
from django.db import transaction
from django.db.models import Sum, F, Q, Value as V, Exists, OuterRef

from decimal import ROUND_DOWN,ROUND_HALF_UP
import decimal
from secrets import token_urlsafe
from apps.users.models import BankDetails, User # Предполагаем, что BankDetails здесь
from .models import APIToken, PaymentRequest, Appeal,MerchantMethod,Merchant, RateProvider,MerchantPayout, Partner, PartnerMethod, PartnerTransaction, CascadeAttempt
from .serializers import (
    APITokenCreateSerializer, APITokenListSerializer, AppealReadSerializer,APITokenSerializer, BankDetailsPublicSerializer,
    RateProviderSerializer, PaymentRequestSerializer, AppealSerializer,MerchantMethodSerializer,MerchantSerializer,MerchantCreateSerializer,
    MerchantMeSerializer, MerchantMeUpdateSerializer, MerchantPayoutSerializer,
    PartnerSerializer, PartnerCreateSerializer, PartnerMethodAdminSerializer, 
    PartnerProfileSerializer, PartnerTransactionSerializer, PartnerTransactionAdminSerializer
)
from apps.wallet.models import Deposit
from django.db import models
from rest_framework import viewsets

from apps.users.permissions import IsAdminRole, IsMerchant, IsPartner
from django.db import transaction # Импортируем transaction для атомарности

from decimal import Decimal # Импортируем Decimal

from .authentication import APITokenAuthentication, HasAPITokenScope
from .choices import API_TOKEN_SCOPES, PAYMENT_STATUS_CHOICES
from .logging_utils import redact_payload
from django.utils import timezone
import uuid # <-- Добавляем импорт uuid
from .utils import PROVIDER_CHOICES, get_hybrid_rate
from apps.notifications.utils import notify_appeal_status
from apps.notifications.services import TelegramDisputeService
from typing import Optional, Tuple
from .tasks import send_callback_task
from .settlement import reconcile_partner_payment
from .statuses import EXPIRABLE_PAYMENT_STATUSES, is_success_status
from .payouts import approve_merchant_payout, reject_merchant_payout
from apps.notifications.finance import FinanceTelegramService
import logging
from price_parser import Price
from time import monotonic



logger = logging.getLogger(__name__)


def _extract_provider_rate(*payloads):
    keys = ("provider_rate", "rate", "exchange_rate", "course", "providerRate")
    for payload in payloads:
        if not isinstance(payload, dict):
            continue
        for key in keys:
            value = payload.get(key)
            if value in (None, ""):
                continue
            try:
                parsed = Decimal(str(value))
                if parsed > 0:
                    return parsed
            except (decimal.InvalidOperation, TypeError, ValueError):
                continue
        for nested_key in ("result", "data", "payment", "bank_details", "bankDetails", "details"):
            nested = _extract_provider_rate(payload.get(nested_key))
            if nested is not None:
                return nested
    return None



class APITokenCreateView(generics.CreateAPIView):
    serializer_class = APITokenCreateSerializer
    permission_classes = [IsAuthenticated]

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        merchant_id = request.data.get("merchant")
        if not merchant_id:
            raise ValidationError({"detail": "Field 'merchant' is required."})

        merchant = get_object_or_404(Merchant, merchant_id=merchant_id)

        # Создаем токен напрямую, минуя serializer.save()
        token = APIToken.objects.create(
            user=request.user,
            merchant=merchant,
            name=serializer.validated_data.get('name') or f"{merchant.name}-token",
            scopes=list(serializer.validated_data.get('scopes') or dict(API_TOKEN_SCOPES).keys())
        )

        print(token.merchant, 'tokeeen')  # Теперь не None

        return Response(
            {
                "token": token.key,
                "merchant_id": str(merchant.merchant_id),
            },
            status=status.HTTP_201_CREATED
        )
PROVIDER_CHOICES = set(PROVIDER_CHOICES)

class APITokenListView(generics.ListAPIView):
    serializer_class = APITokenSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        merchant_id = self.request.query_params.get("merchant")

        if merchant_id:
            return APIToken.objects.filter(merchant_id=merchant_id)

        # Если merchant_id не указан — фильтруем по мерчанту текущего пользователя
        return APIToken.objects.filter(merchant=getattr(self.request.user, "merchant", None))


class PartnerWebhookView(APIView):
    """
    Вебхук: сюда партнерская платформа шлет запросы об изменении статусов.
    """
    permission_classes = [AllowAny]

    def post(self, request, *args, **kwargs):
        import json
        import time
        from decimal import Decimal, ROUND_HALF_UP
        from django.db.models import F
        from django.utils import timezone
        from .models import PartnerTransaction, Merchant
        from .adapters.factory import get_adapter

        raw_body = request.body
        try:
            payload = json.loads(raw_body)
        except json.JSONDecodeError:
            return Response({"detail": "Invalid JSON"}, status=400)

        external_payment_id = payload.get("payment_id") or payload.get("orderId") or payload.get("id")
        external_payment_ids = []

        def collect_external_ids(data):
            if not isinstance(data, dict):
                return
            for key in ("payment_id", "paymentId", "orderId", "order_id", "id"):
                value = data.get(key)
                if value and str(value) not in external_payment_ids:
                    external_payment_ids.append(str(value))
            for nested_key in ("result", "data", "payment", "order"):
                collect_external_ids(data.get(nested_key))

        collect_external_ids(payload)
        logger.info(
            "[partner_webhook] received external_payment_id=%s external_payment_ids=%s payload=%s",
            external_payment_id,
            external_payment_ids,
            redact_payload(payload),
        )
        if not external_payment_ids:
            return Response({"detail": "Missing payment_id, paymentId, orderId or id"}, status=400)

        partner_tx = None
        for lookup_attempt in range(6):
            partner_tx = (
                PartnerTransaction.objects
                .select_related("partner_method", "payment_request", "payment_request__merchant")
                .filter(external_payment_id__in=external_payment_ids)
                .first()
            )
            if partner_tx:
                break
            if lookup_attempt < 5:
                logger.info(
                    "[partner_webhook] partner_transaction_lookup_retry attempt=%s external_payment_ids=%s",
                    lookup_attempt + 1,
                    external_payment_ids,
                )
                time.sleep(0.25)

        if not partner_tx:
            logger.warning("[partner_webhook] partner_transaction_not_found external_payment_ids=%s", external_payment_ids)
            return Response({"detail": "Partner transaction not found"}, status=404)

        partner = partner_tx.partner_method
        adapter = get_adapter(partner)
        logger.info(
            "[partner_webhook] matched partner_tx_id=%s payment_id=%s partner_method_id=%s adapter_type=%s",
            partner_tx.id,
            partner_tx.payment_request_id,
            partner.id,
            partner.adapter_type,
        )
        
        # Делегируем проверку валидности (подписи) адаптеру
        validation = adapter.handle_webhook(request)
        logger.info(
            "[partner_webhook] validation partner_tx_id=%s result=%s",
            partner_tx.id,
            redact_payload(validation),
        )
        if not validation.get("is_valid"):
            return Response({"detail": "Invalid signature or request format"}, status=403)

        new_status = validation.get("status") or payload.get("status")
        raw_status = validation.get("raw_status")
        if not raw_status:
            for status_key in ("state", "status"):
                value = payload.get(status_key)
                if isinstance(value, str) and value:
                    raw_status = value
                    break
        raw_status_normalized = str(raw_status or new_status or "").strip().lower()
        event_map = {
            "finished": "payment.paid",
            "paid": "payment.paid",
            "success": "payment.paid",
            "successful": "payment.paid",
            "succeeded": "payment.paid",
            "completed": "payment.paid",
            "confirmed": "payment.paid",
            "approved": "payment.paid",
            "canceled": "payment.canceled",
            "cancelled": "payment.canceled",
            "expired": "payment.expired",
            "failed": "payment.failed",
            "rejected": "payment.rejected",
            "dispute": "payment.dispute",
            "in_check": "payment.pending",
            "created": "payment.pending",
            "pending": "payment.pending",
        }
        event = payload.get("event") or event_map.get(raw_status_normalized) or f"payment.{new_status}"
        pr = partner_tx.payment_request
        provider_rate = _extract_provider_rate(validation, payload)
        provider_amount = None
        raw_amount = validation.get("amount")
        if raw_amount in (None, ""):
            raw_amount = payload.get("amount")
        if raw_amount not in (None, ""):
            try:
                provider_amount = Decimal(str(raw_amount)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
                if provider_amount <= 0:
                    provider_amount = None
            except (decimal.InvalidOperation, TypeError, ValueError):
                logger.warning(
                    "[partner_webhook] invalid_amount partner_tx_id=%s payment_id=%s raw_amount=%s",
                    partner_tx.id,
                    pr.payment_id,
                    raw_amount,
                )

        if new_status or provider_amount is not None or provider_rate is not None:
            old_status = pr.status
            old_amount = Decimal(pr.amount or 0).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            amount_changed = False
            with transaction.atomic():
                pr_locked = PaymentRequest.objects.select_for_update().get(pk=pr.pk)
                old_status = pr_locked.status
                old_amount = Decimal(pr_locked.amount or 0).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
                amount_changed = provider_amount is not None and old_amount != provider_amount
                if amount_changed:
                    pr_locked.amount = provider_amount

                if new_status and pr_locked.status != new_status:
                    pr_locked.status = new_status
                    if new_status in {"rejected", "expired"} and hasattr(pr_locked, "reject_reason"):
                        pr_locked.reject_reason = str(raw_status or "provider_rejected")[:64]

                should_reconcile_merchant_balance = (
                    is_success_status(new_status)
                    or amount_changed
                    or is_success_status(old_status)
                    or Decimal(getattr(pr_locked, "merchant_balance_applied_usdt", 0) or 0) > 0
                )
                if should_reconcile_merchant_balance:
                    reconcile_partner_payment(pr_locked, partner_tx)

                pr_locked.save()

            partner_tx_update_fields = []
            if new_status and partner_tx.external_status != new_status:
                partner_tx.external_status = new_status
                partner_tx_update_fields.append("external_status")
            if provider_rate is not None and partner_tx.provider_rate != provider_rate:
                partner_tx.provider_rate = provider_rate
                partner_tx_update_fields.append("provider_rate")
            if partner_tx_update_fields:
                partner_tx_update_fields.append("updated_at")
                partner_tx.save(update_fields=partner_tx_update_fields)
            logger.info(
                "[partner_webhook] payment_updated partner_tx_id=%s payment_id=%s old_status=%s new_status=%s old_amount=%s new_amount=%s amount_changed=%s external_status=%s",
                partner_tx.id,
                pr.payment_id,
                old_status,
                new_status,
                old_amount,
                provider_amount or old_amount,
                amount_changed,
                partner_tx.external_status,
            )

        if event:
            from .tasks import send_callback_task
            from apps.notifications.services import TelegramDisputeService
            callback_payment_id = str(pr.payment_id)
            callback_event = event

            def notify_dispute_chat(payment_id=callback_payment_id, event_name=callback_event):
                try:
                    payment = PaymentRequest.objects.select_related("merchant").get(pk=payment_id)
                    TelegramDisputeService.notify_payment_result(payment, event_name)
                except Exception:
                    logger.exception("[partner_webhook] telegram dispute notification failed payment_id=%s", payment_id)

            transaction.on_commit(
                lambda: send_callback_task.delay(callback_payment_id, event=callback_event)
            )
            transaction.on_commit(notify_dispute_chat)
            logger.info(
                "[partner_webhook] callback_scheduled partner_tx_id=%s payment_id=%s event=%s",
                partner_tx.id,
                pr.payment_id,
                event,
            )

        return Response({"status": "ok"})



def resolve_rate_provider(merchant_or_method) -> str:
    """
    Аккуратно достаём провайдера курса из MerchantMethod или legacy merchant.method.
    Поддерживаем возможные опечатки в названии поля.
    """
    method = merchant_or_method if isinstance(merchant_or_method, MerchantMethod) else getattr(merchant_or_method, "method", None)
    if not method:
        return "hybrid"
    provider = (
        getattr(method, "rate_provider", None)
        or getattr(method, "rate_privder", None)  # вдруг так названо
        or "hybrid"
    )
    provider = str(provider).lower().strip()
    return provider if provider in PROVIDER_CHOICES else "hybrid"

def get_merchant_methods_qs(merchant: Merchant):
    methods_manager = getattr(merchant, "methods", None)
    if methods_manager is not None:
        methods_qs = methods_manager.filter(is_active=True).prefetch_related("method_types")
        if methods_qs.exists() or getattr(merchant, "method_id", None) is None:
            return methods_qs
    primary_method = getattr(merchant, "method", None)
    if primary_method:
        return MerchantMethod.objects.filter(pk=primary_method.pk).prefetch_related("method_types")
    return MerchantMethod.objects.none()

def get_merchant_method_for_type(merchant: Merchant, method_slug: str):
    return (
        get_merchant_methods_qs(merchant)
        .filter(method_types__slug=method_slug)
        .order_by("id")
        .first()
    )

def get_merchant_methods_for_type(merchant: Merchant, method_slug: str):
    return list(
        get_merchant_methods_qs(merchant)
        .filter(method_types__slug=method_slug)
        .order_by("id")
    )

def get_merchant_method_setting(merchant: Merchant, method_slug: str, merchant_method=None) -> dict:
    settings_map = getattr(merchant, "method_settings", None) or {}
    if not isinstance(settings_map, dict):
        return {}
    setting = settings_map.get(method_slug) or settings_map.get(str(method_slug).lower())
    if not isinstance(setting, dict):
        return {}

    base_setting = {key: value for key, value in setting.items() if key != "methods"}
    if merchant_method is None:
        return base_setting

    method_settings = setting.get("methods") or {}
    method_setting = method_settings.get(str(merchant_method.id)) or method_settings.get(merchant_method.id)
    if isinstance(method_setting, dict):
        return {**base_setting, **method_setting}
    return base_setting

def get_merchant_method_routes(merchant: Merchant, method_slug: str):
    routes = []
    for merchant_method in get_merchant_methods_for_type(merchant, method_slug):
        method_setting = get_merchant_method_setting(merchant, method_slug, merchant_method)
        if method_setting.get("enabled") is False:
            continue
        routes.append((merchant_method, method_setting))

    def route_sort_key(route):
        merchant_method, method_setting = route
        try:
            priority = int(method_setting.get("route_priority") or 999)
        except (TypeError, ValueError):
            priority = 999
        return priority, merchant_method.id

    return sorted(routes, key=route_sort_key)

def method_setting_decimal(method_setting: dict | None, key: str) -> Decimal | None:
    value = (method_setting or {}).get(key)
    if value in (None, ""):
        return None
    try:
        return Decimal(str(value).replace(",", "."))
    except (decimal.InvalidOperation, TypeError, ValueError):
        return None

def apply_rate_markup(rate: Decimal, method_setting: dict | None) -> Decimal:
    markup_pct = method_setting_decimal(method_setting, "rate_markup_pct")
    if markup_pct is None or markup_pct == 0:
        return rate
    multiplier = Decimal("1") + (markup_pct / Decimal("100"))
    return (rate * multiplier).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

def method_setting_accepts_amount(method_setting: dict | None, amount: Decimal) -> bool:
    min_amount = method_setting_decimal(method_setting, "min_amount")
    max_amount = method_setting_decimal(method_setting, "max_amount")
    if min_amount is not None and amount < min_amount:
        return False
    if max_amount is not None and max_amount > 0 and amount > max_amount:
        return False
    return True

def get_merchant_allowed_method_slugs(merchant: Merchant) -> list[str]:
    return list(
        get_merchant_methods_qs(merchant)
        .values_list("method_types__slug", flat=True)
        .distinct()
    )


def expire_overdue_payment_requests(limit: int = 200) -> int:
    def enqueue_expired_callback(payment_id: str):
        try:
            send_callback_task.delay(payment_id, event="payment.expired")
        except Exception as exc:
            logger.warning("[payment_expiry_sweeper] callback queue failed payment_id=%s error=%s", payment_id, exc)
            try:
                send_callback_task(payment_id, event="payment.expired")
            except Exception as direct_exc:
                logger.warning(
                    "[payment_expiry_sweeper] callback direct failed payment_id=%s error=%s",
                    payment_id,
                    direct_exc,
                )

    expired_ids = list(
        PaymentRequest.objects
        .filter(status__in=EXPIRABLE_PAYMENT_STATUSES, expires_at__isnull=False, expires_at__lte=timezone.now())
        .order_by("expires_at")
        .values_list("pk", flat=True)[:limit]
    )
    for payment_id in expired_ids:
        try:
            pr = PaymentRequest.objects.get(pk=payment_id)
            pr.mark_rejected_timeout()
            PartnerTransaction.objects.filter(payment_request_id=payment_id).update(external_status="expired")
            transaction.on_commit(
                lambda pid=str(payment_id): enqueue_expired_callback(pid)
            )
        except PaymentRequest.DoesNotExist:
            continue
        except Exception as exc:
            logger.warning("[payment_expiry_sweeper] failed payment_id=%s error=%s", payment_id, exc)
    if expired_ids:
        logger.info("[payment_expiry_sweeper] expired=%s", len(expired_ids))
    return len(expired_ids)



from .models import ACTIVE_PAYMENT_STATUSES, ACTIVE_PAYMENT_STATUSES_CONFLICT


# -------------------------------------------------------------------------------------
# BankDetailsExternalView — ВЫДАЧА РЕКВИЗИТА БЕЗ is_busy c мгновенным созданием PaymentRequest
# -------------------------------------------------------------------------------------


class BankDetailsExternalView(generics.GenericAPIView):
    """
    GET /api/v1/bank-details/external?sum=123.45&method=sbp|c2c&senderBank=sber|all&currency=KGS|RUB|USDT|all

    Логика:
      - Фильтруем кандидатов по статусам, по полям способа (sbp/c2c), банку отправителя (senderBank), валюте.
      - Проверяем пер-транзакционные лимиты: txn_min_limit <= sum <= txn_max_limit.
      - Исключаем реквизиты, у которых уже есть активная заявка на такую же сумму.
      - Считаем активную нагрузку реквизита по ACTIVE_PAYMENT_STATUSES и проверяем общий лимит (max_limit).
      - Грубо проверяем рабочий депозит владельца через префетч-курс, финально — под транзакционной блокировкой.
      - Выбираем первый подходящий реквизит (last_used_at ASC NULLS FIRST, затем created_date).
      - Начисляем долг владельцу сразу, создаём PaymentRequest('pending') и возвращаем payload.
    """
    serializer_class = BankDetailsPublicSerializer
    authentication_classes = [APITokenAuthentication]
    permission_classes = [HasAPITokenScope]
    required_scopes = ['read_bank_details']

    # ---------- helpers ----------
    def get_merchant_from_token(self, request):
        auth_header = request.META.get('HTTP_AUTHORIZATION', '')
        if not auth_header.startswith('Bearer '):
            raise PermissionDenied({"detail": "Authorization header is missing or invalid."})
        token_key = auth_header.split('Bearer ')[1].strip()
        
        # Оптимизация запроса с prefetch_related для связанных MethodType
        token = (
            APIToken.objects.select_related('merchant__method')
            .prefetch_related(
                'merchant__method__method_types',
                'merchant__methods__method_types',
                'merchant__assigned_workers',
                'merchant__assigned_partners',
                'merchant__assigned_workers__allowed_method_types',
            )
            .filter(key=token_key).first()
        )
        
        if not token:
            raise PermissionDenied({"detail": "Invalid API token."})
        if not token.merchant or not token.merchant.is_active:
            raise PermissionDenied({"detail": "Merchant is inactive."})
        if not token.merchant or not get_merchant_methods_qs(token.merchant).exists():
            raise PermissionDenied({"detail": "Merchant or its method is not linked to this API token."})
        return token.merchant

    @staticmethod
    @functools.lru_cache(maxsize=None)
    def _model_has_field(model, field_name: str) -> bool:
        from django.core.exceptions import FieldDoesNotExist
        try:
            model._meta.get_field(field_name)
            return True
        except FieldDoesNotExist:
            return False

    @staticmethod
    def _validate_sender_bank_slug(sender_bank: str) -> str:
        slug = (sender_bank or "").strip().lower()
        if slug and slug != "all":
            if not re.fullmatch(r"[a-z0-9_-]{1,32}", slug):
                raise serializers.ValidationError({"detail": "Неверный формат 'senderBank' (слаг [a-z0-9_-], до 32 символов)."})
        return slug

    @staticmethod
    def _decimal_or_zero(v: Optional[Decimal]) -> Decimal:
        try:
            return Decimal(v or 0).quantize(Decimal("0.01"))
        except Exception:
            return Decimal("0.00")

    @staticmethod
    def _extract_request_ip(request) -> Optional[str]:
        forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR", "")
        if forwarded_for:
            client_ip = forwarded_for.split(",")[0].strip()
            if client_ip:
                return client_ip
        remote_addr = (request.META.get("REMOTE_ADDR") or "").strip()
        return remote_addr or None

    @staticmethod
    def _parse_int_or_none(value) -> Optional[int]:
        if value in (None, ""):
            return None
        try:
            return max(0, int(value))
        except (TypeError, ValueError):
            return None

    @staticmethod
    def _request_params(request):
        if request.method == "POST" and isinstance(request.data, dict):
            return request.data
        return request.query_params

    @staticmethod
    def _clean_url(value) -> str:
        return str(value or "").strip()

    def _payment_flow_url(self, merchant, payment: PaymentRequest) -> str:
        payment_id = str(getattr(payment, "payment_id", None) or payment.pk)
        configured = (
            getattr(merchant, "flow_url", None)
            or getattr(settings, "CALYPSO_FLOW_URL", None)
            or getattr(settings, "CALYPSO_PUBLIC_BASE_URL", None)
            or "https://calypso.gold"
        )
        base = str(configured or "").strip() or "https://calypso.gold"
        if "{payment_id}" in base or "{id}" in base:
            return base.replace("{payment_id}", payment_id).replace("{id}", payment_id)
        return f"{base.rstrip('/')}/{payment_id}"

    def _response_with_flow_url(self, payload: dict, payment: PaymentRequest, *, extra: Optional[dict] = None) -> Response:
        flow_url = self._payment_flow_url(payment.merchant, payment)
        payload["url"] = flow_url
        payload["flow_url"] = flow_url
        payment_info = payload.get("payment_request")
        if isinstance(payment_info, dict):
            payment_info["url"] = flow_url
            payment_info["flow_url"] = flow_url
        body = {"status": True, "result": payload, "url": flow_url, "flow_url": flow_url}
        if extra:
            body.update(extra)
        return Response(body)

    def _merchant_request_meta(self, request) -> dict:
        params = self._request_params(request)
        return {
            "merchant_order_id": str(params.get("orderId") or params.get("order_id") or "").strip(),
            "callback_url": self._clean_url(params.get("callbackUri") or params.get("callback_url")),
            "success_url": self._clean_url(params.get("successUri") or params.get("success_url")),
            "fail_url": self._clean_url(params.get("failUri") or params.get("fail_url")),
        }

    def _build_partner_payer_kwargs(self, request, merchant, sender_bank_slug: str) -> dict:
        query = self._request_params(request)
        merchant_user = getattr(merchant, "user", None)

        successful_count = self._parse_int_or_none(query.get("payerSuccessful"))
        expired_count = self._parse_int_or_none(query.get("payerExpired"))
        if successful_count is None:
            successful_count = PaymentRequest.objects.filter(merchant=merchant, status="paid").count()
        if expired_count is None:
            expired_count = PaymentRequest.objects.filter(merchant=merchant, status="expired").count()

        payer_type = (query.get("payerType") or "").strip().lower()
        if payer_type not in {"ftd", "std", "trusted"}:
            if successful_count <= 0:
                payer_type = "ftd"
            elif successful_count >= 5:
                payer_type = "trusted"
            else:
                payer_type = "std"

        payer_user_id = (
            (query.get("userId") or "").strip()
            or
            (query.get("payerUserId") or "").strip()
            or (f"u-{merchant_user.short_id}" if merchant_user and merchant_user.short_id else "")
            or str(merchant.merchant_id)
        )
        payer_customer_name = (
            (query.get("payerCustomerName") or "").strip()
            or (merchant_user.full_name if merchant_user and merchant_user.full_name else "")
            or merchant.name
        )
        payer_email = (
            (query.get("payerEmail") or "").strip()
            or (merchant_user.email if merchant_user and merchant_user.email else "")
        )
        payer_phone = (query.get("payerPhone") or "").strip()
        payer_user_ip = (
            (query.get("payerUserIp") or "").strip()
            or self._extract_request_ip(request)
        )
        payer_fingerprint = (
            (query.get("payerFingerprint") or "").strip()
            or request.META.get("HTTP_USER_AGENT", "rp_generated")[:64]
        )

        return {
            "sender_bank": sender_bank_slug or "all",
            "payer_user_id": payer_user_id,
            "payer_user_ip": payer_user_ip,
            "payer_customer_name": payer_customer_name,
            "payer_phone": payer_phone,
            "payer_email": payer_email,
            "payer_fingerprint": payer_fingerprint,
            "payer_type": payer_type,
            "payer_payments": {
                "successful": successful_count,
                "expired": expired_count,
            },
        }

    def _sum_active_amount_for_bd(self, bd_id) -> Decimal:
        agg = PaymentRequest.objects.filter(
            bank_details_id=bd_id,
            status__in=ACTIVE_PAYMENT_STATUSES
        ).aggregate(total=Sum("amount"))
        return self._decimal_or_zero(agg["total"])

    @staticmethod
    def _deep_get(data, path, default=None):
        current = data
        for key in path:
            if not isinstance(current, dict):
                return default
            current = current.get(key)
            if current is None:
                return default
        return current

    def _pick_first(self, data, *paths, default=None):
        for path in paths:
            value = self._deep_get(data, path)
            if value not in (None, ""):
                return value
        return default

    def _build_partner_response_payload(
        self,
        partner_result: dict,
        pr: PaymentRequest,
        requested_sum: Decimal,
        rate: Decimal,
        external_status: str,
        method: str,
    ) -> dict:
        partner_result = partner_result or {}

        address = self._pick_first(
            partner_result,
            ("address",),
            ("card_number",),
            ("cardNumber",),
            ("phone_sbp",),
            ("phone",),
            ("account_number",),
            ("accountNumber",),
            ("bank_details", "address"),
            ("bank_details", "card_number"),
            ("bank_details", "cardNumber"),
            ("bank_details", "phone_sbp"),
            ("bank_details", "phone"),
            ("bank_details", "account_number"),
            ("bank_details", "accountNumber"),
            ("result", "address"),
            ("result", "card_number"),
            ("result", "cardNumber"),
            ("result", "phone_sbp"),
            ("result", "phone"),
            ("result", "account_number"),
            ("result", "accountNumber"),
        )
        bank_name = self._pick_first(
            partner_result,
            ("bank",),
            ("bank_name",),
            ("bankName",),
            ("bank_details", "bank"),
            ("bank_details", "bank_name"),
            ("bank_details", "bankName"),
            ("result", "bank"),
            ("result", "bank_name"),
            ("result", "bankName"),
        )
        recipient = self._pick_first(
            partner_result,
            ("recipient",),
            ("recipient_name",),
            ("recipientName",),
            ("full_name",),
            ("fullName",),
            ("holder",),
            ("holder_name",),
            ("holderName",),
            ("bank_details", "recipient"),
            ("bank_details", "recipient_name"),
            ("bank_details", "recipientName"),
            ("bank_details", "full_name"),
            ("bank_details", "fullName"),
            ("result", "recipient"),
            ("result", "recipient_name"),
            ("result", "recipientName"),
            ("result", "full_name"),
            ("result", "fullName"),
        )

        payment_info = {"id": str(pr.payment_id)}
        for field in ("status", "amount", "currency", "expires_at", "method", "sender_bank"):
            if self._model_has_field(PaymentRequest, field) and hasattr(pr, field):
                value = getattr(pr, field)
                if isinstance(value, Decimal):
                    value = str(value.quantize(Decimal("0.01")))
                payment_info[field] = value

        return {
            "id": str(pr.payment_id),
            "state": external_status or "pending",
            "address": address,
            "bank": bank_name,
            "recipient": recipient,
            "rate": str(rate),
            "amount": requested_sum,
            "init_amount": requested_sum,
            "bankName": bank_name,
            "expires_at": pr.expires_at,
            "payment_request": payment_info,
            "method": method,
        }

    def _existing_payment_response(self, request, pr: PaymentRequest, method: str) -> Response:
        partner_tx = (
            PartnerTransaction.objects
            .select_related("partner_method__partner")
            .filter(payment_request=pr)
            .first()
        )
        amount = Decimal(pr.amount or 0).quantize(Decimal("0.01"))
        rate = Decimal(pr.rate or 0)
        response_method = method or pr.method or ""

        if partner_tx:
            partner_result = partner_tx.external_bank_details or {}
            payload = self._build_partner_response_payload(
                partner_result=partner_result,
                pr=pr,
                requested_sum=amount,
                rate=rate,
                external_status=partner_tx.external_status or pr.status,
                method=response_method,
            )
            payload["duplicate"] = True
            return self._response_with_flow_url(payload, pr)

        if pr.bank_details_id:
            payload = self.serializer_class(
                pr.bank_details,
                context={"request": request, "method": response_method},
            ).data
        else:
            payload = {}

        payload["amount"] = amount
        payload["init_amount"] = amount
        payload["rate_used"] = str(rate)
        payload["expires_at"] = pr.expires_at
        payload["duplicate"] = True

        payment_info = {"id": pr.pk}
        for field in (
            "short_id", "short_id_tail", "status", "amount", "amount_rub", "amount_usdt",
            "currency", "expires_at", "method", "sender_bank"
        ):
            if self._model_has_field(PaymentRequest, field) and hasattr(pr, field):
                val = getattr(pr, field)
                if isinstance(val, Decimal):
                    val = str(val.quantize(Decimal("0.01")))
                payment_info[field] = val
        payload["payment_request"] = payment_info

        return self._response_with_flow_url(payload, pr)

    def _find_existing_merchant_payment(self, merchant, merchant_order_id: str) -> PaymentRequest | None:
        if not merchant_order_id:
            return None
        return (
            PaymentRequest.objects
            .select_related("bank_details")
            .filter(merchant=merchant, merchant_order_id=merchant_order_id)
            .order_by("-created_at", "-payment_id")
            .first()
        )

    @staticmethod
    def _calc_fee_usdt(amount: Decimal, rate: Decimal, fee_pct: Decimal) -> Decimal:
        if not amount or not rate or rate <= 0 or not fee_pct:
            return Decimal("0.00")
        gross_usdt = (Decimal(amount) / Decimal(rate)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        return (gross_usdt * Decimal(fee_pct) / Decimal("100")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    def _calc_local_profit_usdt(self, amount: Decimal, rate: Decimal, merchant_fee_pct: Decimal, worker_pct: Decimal) -> Decimal:
        merchant_fee_usdt = self._calc_fee_usdt(amount, rate, merchant_fee_pct)
        worker_fee_usdt = self._calc_fee_usdt(amount, rate, worker_pct)
        return (merchant_fee_usdt - worker_fee_usdt).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    def _calc_partner_profit_usdt(self, amount: Decimal, rate: Decimal, merchant_fee_pct: Decimal, partner_fee_pct: Decimal) -> Decimal:
        merchant_fee_usdt = self._calc_fee_usdt(amount, rate, merchant_fee_pct)
        partner_fee_usdt = self._calc_fee_usdt(amount, rate, partner_fee_pct)
        return (merchant_fee_usdt - partner_fee_usdt).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    def _apply_worker_routing(self, qs, merchant):
        assigned_worker_ids = list(merchant.assigned_workers.values_list("id", flat=True))

        if assigned_worker_ids:
            return qs.filter(user_id__in=assigned_worker_ids).annotate(
                worker_priority=models.Value(0, output_field=models.IntegerField())
            )

        return qs.annotate(
            worker_priority=models.Value(0, output_field=models.IntegerField())
        )

    def _apply_worker_method_restrictions(self, qs, method: str):
        restricted_qs = qs.filter(user__allowed_method_types__slug=method)
        unrestricted_qs = qs.exclude(user__allowed_method_types__isnull=False)
        return (restricted_qs | unrestricted_qs).distinct()

    @staticmethod
    def _merchant_requisite_ttl_minutes(merchant, method_setting: dict | None = None) -> int:
        try:
            setting = method_setting or {}
            timer_seconds = setting.get("timerSeconds") or setting.get("timer_seconds")
            if timer_seconds:
                ttl = int((Decimal(str(timer_seconds)) / Decimal("60")).to_integral_value(rounding=ROUND_HALF_UP))
            else:
                ttl = int(setting.get("requisite_ttl_minutes") or getattr(merchant, "requisite_ttl_minutes", 15) or 15)
        except (TypeError, ValueError):
            ttl = 15
        return min(max(ttl, 1), 1440)

    def _partner_candidates_qs(
        self,
        merchant,
        method: str,
        currency: str,
        currency_slug: str,
        merchant_fee_pct: Decimal,
        merchant_method=None,
        method_setting: dict | None = None,
    ):
        assigned_partner_ids = list(merchant.assigned_partners.values_list("id", flat=True))
        explicit_partner_method_ids = []
        setting_partner_method_ids = (method_setting or {}).get("partner_method_ids") or []
        if setting_partner_method_ids:
            explicit_partner_method_ids = [int(item) for item in setting_partner_method_ids if str(item).isdigit()]
        elif merchant_method is not None:
            explicit_partner_method_ids = list(merchant_method.partner_methods.values_list("id", flat=True))

        qs = PartnerMethod.objects.filter(
            is_active=True,
            commission_pct__lt=merchant_fee_pct,
            method_types__slug=method,
        )
        if currency and currency_slug != "all":
            qs = qs.filter(currency__iexact=currency)

        if explicit_partner_method_ids:
            qs = qs.filter(id__in=explicit_partner_method_ids)
            qs = qs.annotate(partner_priority=models.Value(0, output_field=models.IntegerField()))
        elif assigned_partner_ids:
            qs = qs.filter(partner_id__in=assigned_partner_ids)
            qs = qs.annotate(partner_priority=models.Value(0, output_field=models.IntegerField()))
        else:
            qs = qs.annotate(
                partner_priority=models.Value(0, output_field=models.IntegerField())
            )

        return qs.select_related("partner").distinct().order_by("partner_priority", "commission_pct", "id")

    def _persist_failed_payment_request(
        self,
        *,
        merchant,
        method: str,
        requested_sum: Decimal,
        currency: str,
        currency_slug: str,
        sender_bank_slug: str,
        rate: Decimal,
        merchant_method,
        method_setting: dict,
        merchant_request_meta: dict,
        cascade_attempts: list,
        failure_detail: str,
    ):
        merchant_fee_pct = Decimal(str(method_setting.get("payin_fee_pct") or getattr(merchant_method, "payin_fee_pct", 0) or 0))
        pr_kwargs = {
            "merchant": merchant,
            "bank_details": None,
            "amount": requested_sum,
            "status": "rejected",
            "method": method,
            "rate": rate,
            "expires_at": timezone.now(),
            "reject_reason": str(failure_detail)[:64],
            "merchant_fee_pct_snapshot": merchant_fee_pct,
            "partner_fee_pct_snapshot": Decimal("0.00"),
            "profit_usdt": Decimal("0.00"),
        }
        if self._model_has_field(PaymentRequest, "currency") and currency_slug != "all":
            pr_kwargs["currency"] = currency
        if self._model_has_field(PaymentRequest, "sender_bank") and sender_bank_slug != "all":
            pr_kwargs["sender_bank"] = sender_bank_slug
        if self._model_has_field(PaymentRequest, "amount_rub"):
            pr_kwargs["amount_rub"] = requested_sum
        if self._model_has_field(PaymentRequest, "amount_usdt") and rate and rate > 0:
            pr_kwargs["amount_usdt"] = (requested_sum / rate).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        for meta_field, meta_value in merchant_request_meta.items():
            if meta_value and self._model_has_field(PaymentRequest, meta_field):
                pr_kwargs[meta_field] = meta_value

        attempts = list(cascade_attempts)
        if not attempts:
            attempts.append({
                "partner_method": None,
                "method_name": getattr(merchant_method, "display_name", "") or method,
                "provider_name": "",
                "status": "failed",
                "error": failure_detail,
            })

        with transaction.atomic():
            pr = PaymentRequest.objects.create(**pr_kwargs)
            for attempt in attempts:
                CascadeAttempt.objects.create(
                    payment_request=pr,
                    partner_method=attempt.get("partner_method"),
                    method_name=attempt.get("method_name", ""),
                    provider_name=attempt.get("provider_name", ""),
                    status=attempt.get("status", "failed"),
                    error=attempt.get("error", ""),
                    http_status=attempt.get("http_status"),
                    duration_ms=attempt.get("duration_ms"),
                    external_payment_id=attempt.get("external_payment_id", ""),
                )

        logger.info(
            "[payment_create_failed] persisted rejected payment_id=%s merchant=%s method=%s amount=%s attempts=%s reason=%s",
            pr.payment_id,
            merchant.name if merchant else None,
            method,
            requested_sum,
            len(attempts),
            failure_detail,
        )
        return pr

    # ---------- main ----------
    def post(self, request, *args, **kwargs):
        return self.get(request, *args, **kwargs)

    def get(self, request, *args, **kwargs):
        params = self._request_params(request)
        merchant_request_meta = self._merchant_request_meta(request)
        # 1) Сумма
        raw_sum = params.get('sum') or params.get('amount')
        if not raw_sum:
            raise serializers.ValidationError({"detail": "Параметр 'sum' обязателен."})
        try:
            requested_sum = Decimal(raw_sum).quantize(Decimal("0.01"))
            if requested_sum <= 0:
                raise ValueError
        except Exception:
            raise serializers.ValidationError({"detail": "Неверный параметр 'sum'. Должно быть положительным числом."})

        # 2) Сначала получаем Мерчанта по токену
        merchant = self.get_merchant_from_token(request)

        # 3) Проверяем Способ (sbp|c2c) и доступен ли он этому мерчанту
        method = (params.get("method") or "").lower()
        if not method:
            raise serializers.ValidationError({"detail": "Параметр 'method' обязателен."})

        existing_payment = self._find_existing_merchant_payment(
            merchant,
            merchant_request_meta["merchant_order_id"],
        )
        if existing_payment:
            logger.info(
                "[payment_create_duplicate] merchant=%s merchant_order_id=%s existing_payment_id=%s",
                merchant.pk,
                merchant_request_meta["merchant_order_id"],
                existing_payment.payment_id,
            )
            return self._existing_payment_response(request, existing_payment, method)

        merchant_method_routes = [
            route for route in get_merchant_method_routes(merchant, method)
            if method_setting_accepts_amount(route[1], requested_sum)
        ]
        merchant_method = merchant_method_routes[0][0] if merchant_method_routes else None
        method_setting = merchant_method_routes[0][1] if merchant_method_routes else {}
        allowed_methods = get_merchant_allowed_method_slugs(merchant)
        
        if not merchant_method:
            raise serializers.ValidationError({
                "detail": f"Метод '{method}' не существует, недоступен или не подходит под сумму.",
                "allowed_methods": allowed_methods
            })
        requisite_ttl_minutes = self._merchant_requisite_ttl_minutes(merchant, method_setting)
        if getattr(merchant, "callback_url", None):
            merchant_request_meta["callback_url"] = merchant.callback_url
        if getattr(merchant, "success_url", None):
            merchant_request_meta["success_url"] = merchant.success_url
        if getattr(merchant, "fail_url", None):
            merchant_request_meta["fail_url"] = merchant.fail_url

        # 4) Банк-отправитель и валюта
        sender_bank_raw = params.get("senderBank")
        sender_bank_slug = self._validate_sender_bank_slug(sender_bank_raw or "all")
        currency_raw = params.get("currency")
        currency = (currency_raw or "all").strip()
        currency_slug = currency.lower()

        # 5) Провайдер курса (мерчант уже получен)
        rate_provider = str(method_setting.get("rate_provider") or resolve_rate_provider(merchant_method)).lower()
        if rate_provider not in PROVIDER_CHOICES:
            rate_provider = resolve_rate_provider(merchant_method)

        # 5.1) Запускаем получение курса параллельно, пока база строит запрос
        import concurrent.futures
        executor = concurrent.futures.ThreadPoolExecutor(max_workers=1)
        rate_future = executor.submit(get_hybrid_rate, provider=rate_provider)

        # 6) Базовый queryset кандидатов
        from django.db.models.functions import Coalesce
        
        base_qs = (
            BankDetails.objects.select_related("user")
            .filter(
                status=True,
                is_deleted=False,
                user__is_blocked=False,
                user__is_deleted=False,
                user__is_online=True,
            )
            .filter(Q(expires_at__isnull=True) | Q(expires_at__gt=timezone.now()))
            .filter(txn_max_limit__gt=F("txn_min_limit"))
            .filter(Q(txn_min_limit__lte=requested_sum), Q(txn_max_limit__gte=requested_sum))
        )

        # active_load теперь хранится прямо в БД (денормализовано)
        # Нам не нужны тяжелые подзапросы или GROUP BY. 
        # Достаточно просто обращаться к полю F('active_load').

        # Фильтруем по max_limit прямо в SQL: (лимита нет) ИЛИ (свободный остаток >= запрошенная сумма)
        base_qs = base_qs.filter(
            Q(max_limit__lte=0) | 
            Q(max_limit__gte=F('active_load') + V(requested_sum))
        )

        # Метод: требуем наличие нужного поля, НЕ исключая другое
        if method == "sbp":
            base_qs = base_qs.filter(phone_sbp__isnull=False).exclude(phone_sbp="")
        else:  # c2c
            base_qs = base_qs.filter(card_number__isnull=False).exclude(card_number="")

        base_qs = self._apply_worker_method_restrictions(base_qs, method)

        # senderBank
        if sender_bank_slug and sender_bank_slug != "all":
            if self._model_has_field(BankDetails, "sender_bank"):
                base_qs = base_qs.filter(sender_bank__iexact=sender_bank_slug)
            elif self._model_has_field(BankDetails, "bank_name"):
                base_qs = base_qs.filter(bank_name__iexact=sender_bank_slug)
            else:
                raise serializers.ValidationError({"detail": "Фильтр senderBank не поддерживается этой схемой BankDetails."})

        # currency
        if currency and currency_slug != "all":
            if self._model_has_field(BankDetails, "currency"):
                base_qs = base_qs.filter(currency__iexact=currency)

        # Проверка на уникальность суммы в активных заявках
        conflicting_payments = PaymentRequest.objects.filter(
            bank_details_id=OuterRef('pk'),
            amount=requested_sum,
            status__in=ACTIVE_PAYMENT_STATUSES_CONFLICT
        )
        base_qs = base_qs.exclude(Exists(conflicting_payments))

        # Предпочтение «давно не использованных»
        base_qs = self._apply_worker_routing(base_qs, merchant)
        base_qs = base_qs.order_by("worker_priority", F("last_used_at").asc(nulls_first=True), "created_date")

        # Теперь дожидаемся курса (запрос в бэкграунде уже должен был выполниться или выполняется)
        try:
            rate_val = rate_future.result(timeout=10)
            rate_prefetch = apply_rate_markup(Decimal(rate_val), method_setting)
        except Exception as e:
            executor.shutdown(wait=False)
            raise serializers.ValidationError({"detail": f"Ошибка получения курса: {e}"})
        finally:
            executor.shutdown(wait=False)

        if rate_prefetch <= 0:
            raise serializers.ValidationError({"detail": "Провайдер вернул некорректный курс (<= 0)."})

        new_debt_usdt_prefetch = (requested_sum / rate_prefetch).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

        # Добавляем финальный фильтр по депозиту пользователя с учетом полученного курса
        base_qs = base_qs.filter(user__usdt_deposit__gte=F("user__usdt_debt") + V(new_debt_usdt_prefetch))

        # 7) Выбор кандидата (БД уже сделала всю сортировку и фильтрацию)
        # Нам достаточно просто взять первого кандидата
        candidate_bd = base_qs.first()

        if not candidate_bd:
            # 7.1) Пробуем маршрутизацию на партнера (провайдера)
            from .models import PartnerMethod, PartnerTransaction
            import requests

            partner_route_pairs = []
            for route_merchant_method, route_method_setting in merchant_method_routes:
                route_merchant_fee_pct = Decimal(str(route_method_setting.get("payin_fee_pct") or getattr(route_merchant_method, "payin_fee_pct", 0) or 0))
                route_partner_candidates = self._partner_candidates_qs(
                    merchant=merchant,
                    method=method,
                    currency=currency,
                    currency_slug=currency_slug,
                    merchant_fee_pct=route_merchant_fee_pct,
                    merchant_method=route_merchant_method,
                    method_setting=route_method_setting,
                )
                partner_route_pairs.extend(
                    (route_merchant_method, route_method_setting, route_merchant_fee_pct, partner)
                    for partner in route_partner_candidates
                )

            cascade_attempts = []

            for route_merchant_method, route_method_setting, merchant_fee_pct, partner in partner_route_pairs:
                attempt_started_at = monotonic()
                try:
                    route_ttl_minutes = self._merchant_requisite_ttl_minutes(merchant, route_method_setting)
                    partner_fee_pct = Decimal(partner.commission_pct or 0)
                    estimated_partner_profit_usdt = self._calc_partner_profit_usdt(
                        amount=requested_sum,
                        rate=rate_prefetch,
                        merchant_fee_pct=merchant_fee_pct,
                        partner_fee_pct=partner_fee_pct,
                    )
                    if estimated_partner_profit_usdt <= 0:
                        logger.warning(
                            "[partner_route] skipped partner_method_id=%s because estimated_profit_usdt=%s merchant_fee_pct=%s partner_fee_pct=%s",
                            partner.id,
                            estimated_partner_profit_usdt,
                            merchant_fee_pct,
                            partner_fee_pct,
                        )
                        cascade_attempts.append({
                            "partner_method": partner,
                            "method_name": partner.display_name or route_merchant_method.display_name or method,
                            "provider_name": partner.partner.name if partner.partner else "",
                            "status": "skipped",
                            "error": "estimated profit <= 0",
                            "duration_ms": int((monotonic() - attempt_started_at) * 1000),
                        })
                        continue

                    from .adapters.factory import get_adapter
                    adapter = get_adapter(partner)
                    logger.info(
                            "[partner_route] selected merchant_method_id=%s partner_method_id=%s adapter_type=%s method=%s amount=%s currency=%s sender_bank=%s merchant=%s",
                            route_merchant_method.id,
                            partner.id,
                            partner.adapter_type,
                            method,
                            requested_sum,
                            currency,
                        sender_bank_slug,
                        merchant.name if merchant else None,
                    )

                    adapter_kwargs = {
                        "currency": currency_raw or "all",
                        "merchant_name": merchant.name if merchant else "",
                        "orderId": merchant_request_meta["merchant_order_id"] or None,
                        **self._build_partner_payer_kwargs(request, merchant, sender_bank_slug),
                    }
                    logger.info(
                        "[partner_route] create_payment_payload merchant_method_id=%s partner_method_id=%s adapter_type=%s payload=%s",
                        route_merchant_method.id,
                        partner.id,
                        partner.adapter_type,
                        redact_payload(
                            {
                                "amount": str(requested_sum),
                                "method": method,
                                **adapter_kwargs,
                            }
                        ),
                    )
                    partner_resp = adapter.create_payment(amount=requested_sum, method=method, **adapter_kwargs)
                    attempt_duration_ms = int((monotonic() - attempt_started_at) * 1000)
                    logger.info(
                        "[partner_route] create_payment_response partner_method_id=%s adapter_type=%s response=%s",
                        partner.id,
                        partner.adapter_type,
                        redact_payload(partner_resp),
                    )

                    if partner_resp.get("status"):
                        cascade_attempts.append({
                            "partner_method": partner,
                            "method_name": partner.display_name or route_merchant_method.display_name or method,
                            "provider_name": partner.partner.name if partner.partner else "",
                            "status": "success",
                            "external_payment_id": partner_resp.get("external_id") or "",
                            "duration_ms": attempt_duration_ms,
                        })
                        logger.info(
                            "[partner_route] create_payment_success partner_method_id=%s external_id=%s external_status=%s url=%s",
                            partner.id,
                            partner_resp.get("external_id"),
                            partner_resp.get("external_status"),
                            partner_resp.get("url", ""),
                        )
                        partner_result = partner_resp.get("bank_details", {})

                        expires_at = timezone.now() + timezone.timedelta(minutes=route_ttl_minutes)
                        new_debt_usdt = (requested_sum / rate_prefetch).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

                        pr_kwargs = {
                            "merchant": merchant,
                            "bank_details": None, # Партнерская заявка
                            "amount": requested_sum,
                            "status": "pending",
                            "method": method,
                            "rate": rate_prefetch,
                            "expires_at": expires_at,
                            "merchant_fee_pct_snapshot": merchant_fee_pct,
                            "partner_fee_pct_snapshot": partner_fee_pct,
                            "profit_usdt": estimated_partner_profit_usdt,
                        }
                        if self._model_has_field(PaymentRequest, "currency") and currency_slug != "all":
                            pr_kwargs["currency"] = currency
                        if self._model_has_field(PaymentRequest, "sender_bank") and sender_bank_slug != "all":
                            pr_kwargs["sender_bank"] = sender_bank_slug
                        if self._model_has_field(PaymentRequest, "amount_rub"):
                            pr_kwargs["amount_rub"] = requested_sum
                        if self._model_has_field(PaymentRequest, "amount_usdt"):
                            pr_kwargs["amount_usdt"] = new_debt_usdt
                        if self._model_has_field(PaymentRequest, "rate_provider"):
                            pr_kwargs["rate_provider"] = rate_provider
                        for meta_field, meta_value in merchant_request_meta.items():
                            if meta_value and self._model_has_field(PaymentRequest, meta_field):
                                pr_kwargs[meta_field] = meta_value

                        with transaction.atomic():
                            pr = PaymentRequest.objects.create(**pr_kwargs)
                            ext_id = partner_resp.get("external_id") or str(uuid.uuid4())
                            external_status = partner_resp.get("external_status") or "pending"

                            partner_tx = PartnerTransaction.objects.create(
                                payment_request=pr,
                                partner_method=partner,
                                external_payment_id=ext_id,
                                external_status=external_status,
                                provider_rate=_extract_provider_rate(partner_resp, partner_result),
                                external_bank_details=partner_result
                            )
                            for attempt in cascade_attempts:
                                CascadeAttempt.objects.create(
                                    payment_request=pr,
                                    partner_method=attempt.get("partner_method"),
                                    method_name=attempt.get("method_name", ""),
                                    provider_name=attempt.get("provider_name", ""),
                                    status=attempt.get("status", "failed"),
                                    error=attempt.get("error", ""),
                                    http_status=attempt.get("http_status"),
                                    duration_ms=attempt.get("duration_ms"),
                                    external_payment_id=attempt.get("external_payment_id", ""),
                                )
                            logger.info(
                                "[partner_route] persisted payment_id=%s partner_tx_id=%s partner_method_id=%s external_id=%s external_status=%s expires_at=%s",
                                pr.payment_id,
                                partner_tx.id,
                                partner.id,
                                ext_id,
                                external_status,
                                pr.expires_at,
                            )

                        if pr.expires_at:
                            try:
                                expire_payment_request.apply_async((str(pr.payment_id),), eta=pr.expires_at)
                            except Exception as exc:
                                logger.warning(
                                    "[payment_expiry_task] schedule_failed payment_id=%s error=%s",
                                    pr.payment_id,
                                    exc,
                                )

                        payload = self._build_partner_response_payload(
                            partner_result=partner_result,
                            pr=pr,
                            requested_sum=requested_sum,
                            rate=rate_prefetch,
                            external_status=external_status,
                            method=method,
                        )

                        provider_url = partner_resp.get("url", "")
                        if provider_url:
                            payload["provider_url"] = provider_url
                        return self._response_with_flow_url(
                            payload,
                            pr,
                            extra={"provider_url": provider_url} if provider_url else None,
                        )

                    logger.warning(
                        "[partner_route] create_payment_rejected partner_method_id=%s error=%s",
                        partner.id,
                        partner_resp.get("error"),
                    )
                    cascade_attempts.append({
                        "partner_method": partner,
                        "method_name": partner.display_name or route_merchant_method.display_name or method,
                        "provider_name": partner.partner.name if partner.partner else "",
                        "status": "failed",
                        "error": str(partner_resp.get("error") or "request rejected"),
                        "http_status": partner_resp.get("http_status"),
                        "duration_ms": attempt_duration_ms,
                    })
                except Exception as e:
                    cascade_attempts.append({
                        "partner_method": partner,
                        "method_name": partner.display_name or route_merchant_method.display_name or method,
                        "provider_name": partner.partner.name if partner.partner else "",
                        "status": "error",
                        "error": str(e),
                        "duration_ms": int((monotonic() - attempt_started_at) * 1000),
                    })
                    logger.exception(
                        "[partner_route] create_payment_failed partner_method_id=%s error=%s",
                        partner.id,
                        e,
                    )

            # Если партнера нет или запрос упал - выполняем старую логику проверки
            prelim = (
                BankDetails.objects.filter(
                    status=True,
                    is_deleted=False,
                    user__is_blocked=False,
                    user__is_deleted=False,
                    user__is_online=True,
                    txn_max_limit__gt=F("txn_min_limit"),
                    txn_min_limit__lte=requested_sum,
                    txn_max_limit__gte=requested_sum,
                )
                .filter(Q(expires_at__isnull=True) | Q(expires_at__gt=timezone.now()))
            )
            if method == "sbp":
                prelim = prelim.filter(phone_sbp__isnull=False).exclude(phone_sbp="")
            else:
                prelim = prelim.filter(card_number__isnull=False).exclude(card_number="")
            if sender_bank_slug and sender_bank_slug != "all":
                if self._model_has_field(BankDetails, "sender_bank"):
                    prelim = prelim.filter(sender_bank__iexact=sender_bank_slug)
                elif self._model_has_field(BankDetails, "bank_name"):
                    prelim = prelim.filter(bank_name__iexact=sender_bank_slug)
            if currency and currency_slug != "all" and self._model_has_field(BankDetails, "currency"):
                prelim = prelim.filter(currency__iexact=currency)

            if prelim.exists():
                failure_detail = "Реквизиты есть, но они заняты заявкой с такой же суммой, либо у них нет остаточной ёмкости общего лимита или рабочего депозита владельца."
            else:
                failure_detail = "Нет реквизитов, соответствующих фильтрам и сумме."

            self._persist_failed_payment_request(
                merchant=merchant,
                method=method,
                requested_sum=requested_sum,
                currency=currency,
                currency_slug=currency_slug,
                sender_bank_slug=sender_bank_slug,
                rate=rate_prefetch,
                merchant_method=merchant_method,
                method_setting=method_setting,
                merchant_request_meta=merchant_request_meta,
                cascade_attempts=cascade_attempts,
                failure_detail=failure_detail,
            )
            raise serializers.ValidationError({"detail": failure_detail})

        # 8) Финал: проверка + начисление долга + создание заявки
        with transaction.atomic():
            # Лочим реквизит и владельца
            bd_locked = BankDetails.objects.select_for_update().select_related("user").get(pk=candidate_bd.pk)
            owner_locked = User.objects.select_for_update().get(pk=bd_locked.user_id)

            if bd_locked.expires_at and timezone.now() >= bd_locked.expires_at:
                raise serializers.ValidationError({"detail": "Срок действия реквизита истёк."})

            # Пересчёт лимита под блокировкой
            max_limit = self._decimal_or_zero(getattr(bd_locked, "max_limit", 0))
            if max_limit > 0:
                # Берем свежее значение active_load, которое поддерживается сигналами
                active_sum = bd_locked.active_load
                available_now = (max_limit - active_sum).quantize(Decimal("0.01"))
                if available_now < requested_sum:
                    raise serializers.ValidationError({"detail": f"Недостаточно общего лимита реквизита: доступно {available_now}, запрошено {requested_sum}."})

            # Курс используем тот же, что загрузили в кэше (так как время прошло минимально)
            rate = rate_prefetch
            merchant_fee_pct = Decimal(str(method_setting.get("payin_fee_pct") or getattr(merchant_method, "payin_fee_pct", 0) or 0))
            worker_pct = Decimal(getattr(owner_locked, "percent", 0) or 0)
            estimated_local_profit_usdt = self._calc_local_profit_usdt(
                amount=requested_sum,
                rate=rate,
                merchant_fee_pct=merchant_fee_pct,
                worker_pct=worker_pct,
            )

            # Проверка депозита + начисление долга
            owner_usdt_deposit = Decimal(owner_locked.usdt_deposit or 0)
            owner_usdt_debt = Decimal(owner_locked.usdt_debt or 0)
            new_debt_usdt = (requested_sum / rate).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

            if owner_usdt_deposit < (owner_usdt_debt + new_debt_usdt):
                raise serializers.ValidationError({"detail": "Недостаточно рабочего депозита (usdt_deposit < usdt_debt + долг)."})

            owner_locked.usdt_debt = (owner_usdt_debt + new_debt_usdt).quantize(Decimal("0.01"))
            owner_locked.save(update_fields=["usdt_debt"])

            # Обновим распределение
            bd_locked.last_used_at = timezone.now()
            bd_locked.save(update_fields=["last_used_at"])

            # TTL на оплату
            expires_at = timezone.now() + timezone.timedelta(minutes=requisite_ttl_minutes)

            # Создаём заявку
            pr_kwargs = {
                "bank_details": bd_locked,
                "merchant": merchant,
                "merchant_fee_pct_snapshot": merchant_fee_pct,
                "partner_fee_pct_snapshot": Decimal("0.00"),
                "profit_usdt": estimated_local_profit_usdt,
            }
            if self._model_has_field(PaymentRequest, "amount"):
                pr_kwargs["amount"] = requested_sum
            if self._model_has_field(PaymentRequest, "rate"):
                pr_kwargs["rate"] = rate
            if self._model_has_field(PaymentRequest, "status"):
                pr_kwargs["status"] = "pending"
            if self._model_has_field(PaymentRequest, "expires_at"):
                pr_kwargs["expires_at"] = expires_at

            # Производные поля
            pr_kwargs["method"] = method

            if self._model_has_field(PaymentRequest, "currency") and currency_slug != "all":
                pr_kwargs["currency"] = currency
            if self._model_has_field(PaymentRequest, "sender_bank") and sender_bank_slug != "all":
                pr_kwargs["sender_bank"] = sender_bank_slug
            if self._model_has_field(PaymentRequest, "amount_rub"):
                pr_kwargs["amount_rub"] = requested_sum
            if self._model_has_field(PaymentRequest, "amount_usdt"):
                pr_kwargs["amount_usdt"] = new_debt_usdt
            if self._model_has_field(PaymentRequest, "rate_provider"):
                pr_kwargs["rate_provider"] = rate_provider
            for meta_field, meta_value in merchant_request_meta.items():
                if meta_value and self._model_has_field(PaymentRequest, meta_field):
                    pr_kwargs[meta_field] = meta_value
            # if self._model_has_field(PaymentRequest, "debt_reserved_usdt"):
            #     pr_kwargs["debt_reserved_usdt"] = new_debt_usdt

            pr = PaymentRequest.objects.create(**pr_kwargs)

            # Планируем истечение заявки на момент expires_at (если используешь ETA-подход)
            if pr.expires_at:
                try:
                    expire_payment_request.apply_async((str(pr.payment_id),), eta=pr.expires_at)
                except Exception as exc:
                    logger.warning(
                        "[payment_expiry_task] schedule_failed payment_id=%s error=%s",
                        pr.payment_id,
                        exc,
                    )

            # Опционально — зафиксировать использованный курс в реквизите
            if self._model_has_field(BankDetails, "rate"):
                if getattr(bd_locked, "rate", None) != rate:
                    bd_locked.rate = rate
                    bd_locked.save(update_fields=["rate"])

        # 9) Ответ — ВАЖНО: передаём method в контекст сериализатора, чтобы адрес был под нужный способ
        payload = self.serializer_class(
            bd_locked,
            context={'request': request, 'method': method}
        ).data

        payload['amount'] = requested_sum
        payload['init_amount'] = requested_sum
        payload['rate_used'] = str(rate)
        payload['debt_added_usdt'] = str(new_debt_usdt)
        payload['owner_usdt_debt_after'] = str(owner_locked.usdt_debt)
        payload['expires_at'] = pr.expires_at

        if max_limit > 0:
            bd_locked.refresh_from_db(fields=["active_load"])
            available_after = (max_limit - bd_locked.active_load).quantize(Decimal("0.01"))
            payload['available_limit_total'] = str(max_limit)
            payload['available_limit_after'] = str(available_after)

        # Блок с данными заявки
        payment_info = {"id": pr.pk}
        for field in (
            "short_id", "short_id_tail", "status", "amount", "amount_rub", "amount_usdt",
            "currency", "expires_at", "method", "sender_bank"
        ):
            if self._model_has_field(PaymentRequest, field) and hasattr(pr, field):
                val = getattr(pr, field)
                if isinstance(val, Decimal):
                    val = str(val.quantize(Decimal("0.01")))
                payment_info[field] = val
        payload['payment_request'] = payment_info

        return self._response_with_flow_url(payload, pr)


class MerchantTestPaymentCreateView(BankDetailsExternalView):
    authentication_classes = [JWTAuthentication, SessionAuthentication]
    permission_classes = [IsAuthenticated, IsMerchant]
    required_scopes = []

    def get_merchant_from_token(self, request):
        merchant = getattr(request.user, "merchant", None)
        if not merchant:
            raise NotFound({"detail": "Нет профиля мерчанта."})

        params = self._request_params(request)
        merchant_id = str(params.get("merchant_id") or params.get("merchant") or "").strip()
        if merchant_id and merchant_id != str(merchant.merchant_id):
            raise PermissionDenied({"detail": "Нельзя создать платеж от лица другого мерчанта."})

        if not merchant.is_active:
            raise PermissionDenied({"detail": "Merchant is inactive."})
        if not get_merchant_methods_qs(merchant).exists():
            raise serializers.ValidationError({"detail": "У мерчанта нет привязанных методов."})
        return merchant


class MerchantTestPaymentMethodsView(APIView):
    permission_classes = [IsAuthenticated, IsMerchant]

    def get(self, request):
        merchant = getattr(request.user, "merchant", None)
        if not merchant:
            raise NotFound({"detail": "Нет профиля мерчанта."})

        method_slugs = sorted(
            slug
            for slug in set(get_merchant_allowed_method_slugs(merchant))
            if slug and get_merchant_method_routes(merchant, slug)
        )
        return Response([
            {"value": slug, "label": slug}
            for slug in method_slugs
        ])


def _parse_date(d: str):
    try:
        return datetime.strptime(d, "%Y-%m-%d").date()
    except Exception:
        return None

def _dt_range(df, dt):
    tz = timezone.get_current_timezone()
    start = timezone.make_aware(datetime.combine(df, time.min), tz) if df else None
    end   = timezone.make_aware(datetime.combine(dt, time.max), tz) if dt else None
    return start, end


def _is_role_admin(user) -> bool:
    # нормализуем и сравниваем только по полю user.role
    role = (getattr(user, "role", None) or "").strip().lower()
    return role in {"admin", "superadmin"}  # ← только эти два значения

class ConfirmPaymentListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user

        qs = (
            PaymentRequest.objects
            .select_related("bank_details", "merchant")
            .order_by("-created_at")
        )

        # --- РОЛИ ---
        if not _is_role_admin(user):
            qs = qs.filter(bank_details__user=user)

        # --- ФИЛЬТРЫ ---
        status = request.query_params.get("status")
        if status:
            qs = qs.filter(status=status)

        df = _parse_date(request.query_params.get("date_from", ""))
        dt = _parse_date(request.query_params.get("date_to", ""))
        if df or dt:
            start, end = _dt_range(df or dt, dt or df)
            if start:
                qs = qs.filter(created_at__gte=start)
            if end:
                qs = qs.filter(created_at__lte=end)

        paginator = PageNumberPagination()
        paginator.page_size = int(request.query_params.get("page_size", 50))
        paginator.page_size_query_param = "page_size"

        page = paginator.paginate_queryset(qs, request, view=self)
        data = PaymentRequestSerializer(page, many=True).data
        return paginator.get_paginated_response(data)


class MethodTypeListView(generics.ListAPIView):
    """
    View для получения списка всех доступных типов методов (MethodType).
    Например, C2C, СБП и т.д.
    """
    queryset = MethodType.objects.all().order_by('name')
    serializer_class = MethodTypeSerializer
    permission_classes = [IsAuthenticated] # Доступ только для авторизованных пользователей
    pagination_class = None # Отключаем пагинацию, чтобы всегда получать полный список



class MethodTypeViewSet(viewsets.ModelViewSet):
    queryset = MethodType.objects.all().order_by("name")
    serializer_class = MethodTypeSerializer
    permission_classes = [IsAdminRole]
    pagination_class = None
    lookup_field = "slug"

    @transaction.atomic
    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        old_slug = instance.slug
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        new_slug = serializer.validated_data.get("slug", old_slug)
        new_name = serializer.validated_data.get("name", instance.name)

        if new_slug == old_slug:
            serializer.save()
            return Response(serializer.data)

        if MethodType.objects.filter(slug=new_slug).exists():
            raise ValidationError({"slug": "Тип метода с таким кодом уже существует."})

        new_type = MethodType.objects.create(slug=new_slug, name=new_name)
        for method in MerchantMethod.objects.filter(method_types=instance):
            method.method_types.add(new_type)
            method.method_types.remove(instance)
        for method in PartnerMethod.objects.filter(method_types=instance):
            method.method_types.add(new_type)
            method.method_types.remove(instance)
        for user in User.objects.filter(allowed_method_types=instance):
            user.allowed_method_types.add(new_type)
            user.allowed_method_types.remove(instance)
        instance.delete()

        return Response(self.get_serializer(new_type).data)


class ConfirmPaymentDetailView(APIView):
    """
    Подтверждение заявки сотрудником (workers/admin).

    Действия:
        - Проверяем и лочим pending-заявку;
        - Фиксируем заполняемость реквизита (limit_fill), снимаем busy/резервы;
        - Получаем ТЕКУЩИЙ курс, считаем usdt_amount = amount / rate_now;
        - Рассчитываем долю сотрудника, НАЧИСЛЯЕМ её на депозит;
        - Списываем с депозита работника (worker.usdt_deposit -= usdt_amount);
        - СНИМАЕМ ДОЛГ (worker.usdt_debt -= reserved_or_current_usdt), не ниже 0;
        - Начисляем доход мерчанта (после комиссии), финализируем заявку.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        try:
            with transaction.atomic():
                # 1) Ищем pending-заявку и БЛОКИРУЕМ ТОЛЬКО СЕБЯ (без джойнов!)
                payment = (
                    PaymentRequest.objects
                    .select_for_update(of=('self',), skip_locked=True)
                    .get(payment_id=pk, status="pending")
                )

                # 1a) Гард по времени
                force_expired = request.query_params.get("force_expired") == "true"

                if getattr(payment, "is_expired", False) and payment.is_expired and not force_expired:
                    # Если срок истек и НЕТ флага принудительного подтверждения ->
                    # возвращаем 400, чтобы фронт мог спросить "Точно?".
                    # НЕ отклоняем заявку сразу, чтобы оставить возможность подтвердить.
                    return Response(
                        {"detail": "Время на оплату истекло. Подтвердить принудительно?", "code": "expired"},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                # 2) Проверки реквизита/сотрудника
                if not payment.bank_details_id:
                    raise ValueError("У заявки отсутствуют банковские реквизиты.")

                # Лочим реквизит отдельно (для корректного пересчёта лимитов)
                bd = (
                    BankDetails.objects
                    .select_for_update()
                    .select_related("user")
                    .get(pk=payment.bank_details_id)
                )
                worker: User = bd.user
                if not worker:
                    raise ValueError("К реквизитам не привязан сотрудник.")
                
                amount = Decimal(payment.amount or 0)
                if amount <= 0:
                    raise ValueError("Сумма заявки некорректна.")

                # 3) Инкремент общего лимита реквизита (в фиате)
                inc_rub = Decimal(getattr(bd, "busy_reserved_amount", 0) or 0)
                if inc_rub <= 0:
                    inc_rub = amount

                bd_limit_fill = Decimal(bd.limit_fill or 0)
                bd_max_limit = Decimal(getattr(bd, "max_limit", 0) or 0)
                if bd_max_limit > 0 and (bd_limit_fill + inc_rub) > bd_max_limit:
                    raise ValueError(
                        f"Подтверждение превышает общий лимит реквизита: "
                        f"текущ. заполнение {bd_limit_fill}, инкремент {inc_rub}, лимит {bd_max_limit}."
                    )

                # 4) Снимаем busy/резервы и обновляем limit_fill
                bd.is_busy = False
                bd.limit_fill = (bd_limit_fill + inc_rub).quantize(Decimal("0.01"))
                
                update_fields = ["is_busy", "limit_fill"]
                if hasattr(bd, "busy_reserved_amount"):
                    bd.busy_reserved_amount = Decimal("0.00")
                    update_fields.append("busy_reserved_amount")
                if hasattr(bd, "busy_reserved_debt_usdt"):
                    bd.busy_reserved_debt_usdt = Decimal("0.00")
                    update_fields.append("busy_reserved_debt_usdt")
                if hasattr(bd, "busy_expires_at"):
                    bd.busy_expires_at = None
                    update_fields.append("busy_expires_at")
                bd.save(update_fields=update_fields)

                # 5) ТЕКУЩИЙ курс
                merchant = payment.merchant
                if not merchant:
                    raise ValueError("У заявки отсутствует мерчант.")

                provider = resolve_rate_provider(merchant)
                try:
                    rate_now = Decimal(get_hybrid_rate(provider=provider))
                except Exception as e:
                    raise ValueError(f"Не удалось получить курс ({provider}): {e}")

                if rate_now <= 0:
                    raise ValueError("Провайдер вернул некорректный курс (<= 0).")

                # 6) USDT по текущему курсу
                usdt_amount = (amount / rate_now).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

                # 6a) Резерв долга для корректного снятия долга
                # Всегда используем текущий курс для расчёта долга
                # reserved_debt_usdt = None
                # if hasattr(payment, "debt_reserved_usdt") and payment.debt_reserved_usdt:
                #     reserved_debt_usdt = Decimal(payment.debt_reserved_usdt)
                # elif hasattr(payment, "amount_usdt") and payment.amount_usdt:
                #     reserved_debt_usdt = Decimal(payment.amount_usdt)

                # debt_to_release = reserved_debt_usdt if reserved_debt_usdt is not None else usdt_amount
                debt_to_release = usdt_amount
                debt_to_release = debt_to_release.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

                # 7) Получаем текущий депозит до всех операций
                current_deposit = Decimal(worker.usdt_deposit or 0)

                # 8) Доля сотрудника и учёт отработанной суммы
                worker_percent = Decimal(worker.percent or 0)
                worker_share_fiat = (amount * worker_percent / Decimal("100")).quantize(
                    Decimal("0.01"), rounding=ROUND_HALF_UP
                )

                # Конвертируем долю сотрудника в USDT по текущему курсу
                worker_share_usdt = (worker_share_fiat / rate_now).quantize(
                    Decimal("0.01"), rounding=ROUND_HALF_UP
                )

                # Сначала начисляем долю сотрудника, а потом списываем сумму заявки
                new_worker_deposit = (current_deposit + worker_share_usdt - usdt_amount).quantize(Decimal("0.01"))

                if new_worker_deposit < 0:
                    raise ValueError(f"Недостаточно средств на депозите сотрудника. Требуется: {usdt_amount}, начислено: {worker_share_usdt}, итоговый баланс: {new_worker_deposit}")

                # 8a) Снятие долга (не ниже 0)
                current_debt = Decimal(worker.usdt_debt or 0)
                new_worker_debt = (current_debt - debt_to_release)
                if new_worker_debt < 0:
                    new_worker_debt = Decimal("0.00")
                new_worker_debt = new_worker_debt.quantize(Decimal("0.01"))

                # Фиксируем депозит и долг
                worker.usdt_deposit = new_worker_deposit
                worker.usdt_debt = new_worker_debt

                # Учет фиатных сумм
                worker.worker_share = (Decimal(worker.worker_share or 0) + worker_share_fiat).quantize(
                    Decimal("0.01"), rounding=ROUND_HALF_UP
                )
                worker.total_worked_amount = (Decimal(worker.total_worked_amount or 0) + amount).quantize(
                    Decimal("0.01"), rounding=ROUND_HALF_UP
                )
                worker.save(update_fields=["worker_share", "total_worked_amount", "usdt_deposit", "usdt_debt"])

                
                ### >>> ИЗМЕНЕНИЕ НАЧАЛО ###

                # 9) Доход мерчанта и комиссия платформы
                # fee_pct - это ОБЩАЯ комиссия, которая включает в себя долю сотрудника
                fee_pct = Decimal(
                    payment.merchant_fee_pct_snapshot
                    if getattr(payment, "merchant_fee_pct_snapshot", None) is not None
                    else (getattr(merchant.method, "payin_fee_pct", 0) or 0)
                )
                
                # Рассчитываем общий размер комиссии в USDT
                total_fee_usdt = (usdt_amount * fee_pct / Decimal("100")).quantize(Decimal("0.01"))
                
                # Доход мерчанта - это общая сумма за вычетом ОБЩЕЙ комиссии
                merchant_income_usdt = (usdt_amount - total_fee_usdt).quantize(Decimal("0.01"))
                
                # "Чистый" доход платформы - это общая комиссия за вычетом доли сотрудника
                platform_fee_usdt = (total_fee_usdt - worker_share_usdt).quantize(Decimal("0.01"))

                merchant.balance = (Decimal(merchant.balance or 0) + merchant_income_usdt).quantize(Decimal("0.01"))
                merchant.save(update_fields=["balance"])

                ### <<< ИЗМЕНЕНИЕ КОНЕЦ ###


                # 10) Финализация заявки
                payment.status = "paid"
                payment.confirmed = True
                payment.confirmed_at = timezone.now()

                payment_update_fields = ["status", "confirmed", "confirmed_at"]
                if hasattr(payment, "profit_usdt"):
                    payment.profit_usdt = platform_fee_usdt
                    payment_update_fields.append("profit_usdt")
                if hasattr(payment, "rate_at_confirmation"):
                    payment.rate_at_confirmation = rate_now
                    payment_update_fields.append("rate_at_confirmation")
                elif hasattr(payment, "rate"):
                    payment.rate = rate_now
                    payment_update_fields.append("rate")
                # Фиксируем процент сотрудника в момент подтверждения
                if hasattr(payment, "worker_percent_at_confirm"):
                    payment.worker_percent_at_confirm = worker_percent
                    payment_update_fields.append("worker_percent_at_confirm")
                payment.save(update_fields=payment_update_fields)

                # 11) Коллбэк после коммита
                transaction.on_commit(
                    lambda: send_callback_task.delay(str(payment.payment_id), event="payment.paid")
                )

        except PaymentRequest.DoesNotExist:
            return Response(
                {"detail": "Заявка не найдена или уже обработана."},
                status=status.HTTP_404_NOT_FOUND,
            )
        except ValueError as err:
            return Response({"detail": str(err)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as exc:
            # В рабочей среде лучше логировать ошибку
            # import logging
            # logging.error(f"Failed to confirm payment {pk}: {exc}", exc_info=True)
            return Response(
                {"detail": f"Не удалось подтвердить заявку: {exc}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        # 12) Ответ
        return Response(
            {
                "detail": "Заявка успешно подтверждена.",
                "payment_id": str(payment.payment_id),
                "amount": str(amount),
                "rate_used": str(rate_now),
                "usdt_amount": str(usdt_amount),
                "merchant_income_usdt": str(merchant_income_usdt),
                "platform_fee_usdt": str(platform_fee_usdt),
                "worker_share_fiat": str(worker_share_fiat),
                "worker_share_usdt": str(worker_share_usdt),
                "worker_percent": str(worker_percent),
                "worker_deposit_after": str(new_worker_deposit),
                "worker_debt_released": str(debt_to_release),
                "worker_debt_after": str(new_worker_debt),
                "limit_fill_increment": str(inc_rub),
                "limit_fill_after": str(bd.limit_fill),
                "rate_provider": provider,
            },
            status=status.HTTP_200_OK,
        )





class PaymentSubmitView(generics.CreateAPIView):
    serializer_class = PaymentRequestSerializer
    authentication_classes = [APITokenAuthentication]
    permission_classes = [HasAPITokenScope]
    required_scopes = ['submit_payment']

    def get_merchant_from_token(self, request):
        # Достаём Bearer-токен из заголовка
        auth_header = request.META.get('HTTP_AUTHORIZATION', '')
        if not auth_header.startswith('Bearer '):
            raise PermissionDenied({"detail": "Authorization header is missing or invalid."})

        token_key = auth_header.split('Bearer ')[1].strip()
        print(token_key)
        token = get_object_or_404(APIToken.objects.select_related('merchant'), key=token_key)

        print(token)

        if not token.merchant:
            raise PermissionDenied({"detail": "Merchant not linked to this API token."})
        if not token.merchant.is_active:
            raise PermissionDenied({"detail": "Merchant is inactive."})

        return token.merchant

    def perform_create(self, serializer):
        # Получаем реквизит банка
        bank_details_id = self.kwargs.get('bank_details_id')
        if not bank_details_id:
            raise ValidationError({"detail": "Bank details ID is required in the URL."})

        # Получаем объект BankDetails, включая поле rate
        bank_details = get_object_or_404(BankDetails, pk=bank_details_id)

        # Проверяем, что курс (rate) существует в объекте BankDetails
        if not bank_details.rate:
            raise ValidationError({"detail": "Курс для этого реквизита не установлен. Попробуйте обновить реквизит."})

        # Получаем мерчанта через токен
        merchant = self.get_merchant_from_token(self.request)

        # Сохраняем PaymentRequest, передавая ему полученные объекты
        # и привязывая курс из bank_details
        serializer.save(
            bank_details=bank_details,
            merchant=merchant,
            rate=bank_details.rate
        )



class PaymentStatusView(generics.GenericAPIView):
    """
    GET /api/v1/payments/<payment_id>/status/
    Вернёт статус заявки и связанные ключевые поля.
    """
    authentication_classes = [APITokenAuthentication]
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    # permission_classes = [HasAPITokenScope]
    # required_scopes = ['submit_payment']  # можно завести отдельный scope 'read_payment' при желании

    # def get_merchant_from_token(self, request):
    #     auth_header = request.META.get('HTTP_AUTHORIZATION', '')
    #     if not auth_header.startswith('Bearer '):
    #         raise PermissionDenied({"detail": "Authorization header is missing or invalid."})

    #     token_key = auth_header.split('Bearer ')[1].strip()
    #     token = get_object_or_404(APIToken.objects.select_related('merchant'), key=token_key)
    #     if not token.merchant:
    #         raise PermissionDenied({"detail": "Merchant not linked to this API token."})
    #     return token.merchant

    def _receipt_url(self, request, payment):
        receipt = getattr(payment, "receipt", None)
        if not receipt:
            return None
        try:
            return request.build_absolute_uri(receipt.url)
        except Exception:
            return None

    def _serialize_public_payment(self, request, payment):
        partner_tx = getattr(payment, "partner_transaction", None)
        external_details = getattr(partner_tx, "external_bank_details", None) or {}
        bank_details = payment.bank_details
        return {
            "payment_id": str(payment.payment_id),
            "status": payment.status,
            "amount": str(payment.amount),
            "currency": payment.currency,
            "description": payment.description,
            "method": payment.method,
            "merchant_order_id": payment.merchant_order_id,
            "bank_details_id": payment.bank_details_id,
            "bank_details": {
                "bank_name": getattr(bank_details, "bank_name", "") if bank_details else "",
                "full_name": getattr(bank_details, "full_name", "") if bank_details else "",
                "card_number": getattr(bank_details, "card_number", "") if bank_details else "",
                "phone_number": getattr(bank_details, "phone_sbp", "") if bank_details else "",
                "account_number": getattr(bank_details, "account_number", "") if bank_details else "",
            },
            "external_bank_details": external_details,
            "receipt_url": self._receipt_url(request, payment),
            "created_at": payment.created_at,
            "updated_at": payment.updated_at if hasattr(payment, "updated_at") else None,
            "expires_at": payment.expires_at,
            "success_uri": payment.success_url,
            "fail_uri": payment.fail_url,
        }

    def _get_payment_for_public_status(self, payment_id):
        return get_object_or_404(
            PaymentRequest.objects.select_related(
                "bank_details",
                "merchant",
                "partner_transaction",
                "partner_transaction__partner_method",
                "partner_transaction__partner_method__partner",
            ),
            pk=payment_id,
        )

    def get(self, request, payment_id, *args, **kwargs):
        # merchant = self.get_merchant_from_token(request)
        
        # Достаём заявку ТОЛЬКО своего мерчанта
        pr = self._get_payment_for_public_status(payment_id)

        # Можно добавить расчет expires_at, если у модели есть TTL
        # Пример: expires_at = pr.created_at + timedelta(seconds=300)

        return Response({
            "status": True,
            "result": self._serialize_public_payment(request, pr),
        })

    def patch(self, request, payment_id, *args, **kwargs):
        return self._update_client_status(request, payment_id)

    def post(self, request, payment_id, *args, **kwargs):
        return self._update_client_status(request, payment_id)

    def _update_client_status(self, request, payment_id):
        raw_status = str(request.data.get("status") or "checking").strip().lower()
        status_aliases = {
            "in_check": "checking",
            "paid_check": "checking",
            "client_paid": "checking",
            "canceled": "rejected",
            "cancelled": "rejected",
        }
        new_status = status_aliases.get(raw_status, raw_status)
        if new_status not in {"checking", "rejected", "expired"}:
            return Response(
                {"status": False, "detail": "Недопустимый статус для платежного окна."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        receipt = request.FILES.get("file") or request.FILES.get("receipt") or request.FILES.get("check")
        with transaction.atomic():
            payment = (
                PaymentRequest.objects.select_for_update()
                .select_related(
                    "bank_details",
                    "merchant",
                    "partner_transaction",
                    "partner_transaction__partner_method",
                    "partner_transaction__partner_method__partner",
                )
                .get(pk=payment_id)
            )
            update_fields = []
            if new_status and payment.status not in {"paid", "rejected", "expired"}:
                payment.status = new_status
                update_fields.append("status")
            if receipt:
                payment.receipt = receipt
                update_fields.append("receipt")
            if update_fields:
                payment.save(update_fields=update_fields)

        if receipt:
            self._forward_receipt(payment, request)
            transaction.on_commit(lambda p=payment: TelegramDisputeService.notify_client_receipt(p))

        payment = self._get_payment_for_public_status(payment_id)
        return Response({"status": True, "result": self._serialize_public_payment(request, payment)})

    def _forward_receipt(self, payment, request):
        partner_tx = getattr(payment, "partner_transaction", None)
        if not partner_tx:
            return
        try:
            from .adapters.factory import get_adapter

            receipt_url = self._receipt_url(request, payment)
            adapter = get_adapter(partner_tx.partner_method)
            adapter.submit_appeal(
                partner_transaction=partner_tx,
                reason="Клиент предоставил чек по заявке",
                amount=payment.amount,
                extra_payload={
                    "receipt_url": receipt_url,
                    "receipt": receipt_url,
                    "check_url": receipt_url,
                    "rocketpay_id": str(payment.payment_id),
                },
            )
        except Exception:
            logger.exception("Failed to forward client receipt payment_id=%s", payment.payment_id)


class AppealSubmitView(generics.CreateAPIView):
    serializer_class = AppealSerializer
    authentication_classes = [APITokenAuthentication]
    permission_classes = [HasAPITokenScope]
    required_scopes = ['submit_appeal']

    def create(self, request, *args, **kwargs):
        # Используем 'payment_id' из тела запроса
        payment_id_str = request.data.get('payment_request')
        if not payment_id_str:
            return Response(
                {"payment_id": "This field is required."},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        try:
            # Преобразуем строку в UUID для поиска
            payment_id_uuid = uuid.UUID(payment_id_str)
            # Ищем PaymentRequest по UUID (primary_key=payment_id) с подгрузкой связанных данных
            payment_request = PaymentRequest.objects.select_related(
                'bank_details__user'
            ).get(payment_id=payment_id_uuid)
        except (ValueError, PaymentRequest.DoesNotExist):
            return Response(
                {"payment_id": "Payment request not found or invalid UUID format."},
                status=status.HTTP_404_NOT_FOUND
            )

        # Проверяем наличие реквизита и сотрудника
        from .models import PartnerTransaction
        partner_tx = PartnerTransaction.objects.filter(payment_request=payment_request).first()
        is_partner_tx = partner_tx is not None

        if not payment_request.bank_details and not is_partner_tx:
            return Response(
                {"detail": "Payment request has no bank details."},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        worker = payment_request.bank_details.user if payment_request.bank_details else None
        if not worker and not is_partner_tx:
            return Response(
                {"detail": "Bank details have no associated worker."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Рассчитываем сумму апелляции в USDT
        try:
            rate = Decimal(payment_request.rate or 0)
            amount = Decimal(payment_request.amount or 0)
            
            if rate <= 0:
                return Response(
                    {"detail": "Payment request has invalid rate."},
                    status=status.HTTP_400_BAD_REQUEST
                )
            
            appeal_usdt = (amount / rate).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        except (ValueError, decimal.InvalidOperation):
            return Response(
                {"detail": "Failed to calculate appeal amount."},
                status=status.HTTP_400_BAD_REQUEST
            )

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        from .adapters.factory import get_adapter

        appeal = None
        try:
            with transaction.atomic():
                payment_request = (
                    PaymentRequest.objects.select_for_update()
                    .select_related("bank_details__user")
                    .get(pk=payment_request.pk)
                )

                if worker:
                    # Замораживаем сумму апелляции в долге сотрудника только после лока.
                    worker_locked = User.objects.select_for_update().get(pk=worker.pk)
                    current_debt = Decimal(worker_locked.usdt_debt or 0)
                    worker_locked.usdt_debt = (current_debt + appeal_usdt).quantize(Decimal("0.000001"))
                    worker_locked.save(update_fields=["usdt_debt"])

                payment_request.status = "dispute"
                payment_request.save(update_fields=["status"])

                if is_partner_tx:
                    partner_tx = (
                        PartnerTransaction.objects.select_for_update()
                        .select_related("partner_method", "payment_request")
                        .get(pk=partner_tx.pk)
                    )
                    adapter = get_adapter(partner_tx.partner_method)
                    extra_payload = {}
                    for key, value in request.data.items():
                        if key in {"payment_request", "reason", "amount"}:
                            continue
                        extra_payload[key] = value
                    logger.info(
                        "[partner_appeal] submit_payload partner_tx_id=%s payment_id=%s partner_method_id=%s payload=%s",
                        partner_tx.id,
                        payment_request.payment_id,
                        partner_tx.partner_method_id,
                        redact_payload(
                            {
                                "reason": serializer.validated_data["reason"],
                                "amount": serializer.validated_data.get("amount"),
                                "extra_payload": extra_payload,
                            }
                        ),
                    )
                    submit_result = adapter.submit_appeal(
                        partner_transaction=partner_tx,
                        reason=serializer.validated_data["reason"],
                        amount=serializer.validated_data.get("amount"),
                        extra_payload=extra_payload,
                    )
                    logger.info(
                        "[partner_appeal] submit_response partner_tx_id=%s payment_id=%s partner_method_id=%s response=%s",
                        partner_tx.id,
                        payment_request.payment_id,
                        partner_tx.partner_method_id,
                        redact_payload(submit_result),
                    )
                    if not submit_result.get("status"):
                        raise ValidationError(
                            {
                                "detail": "Partner appeal submission failed.",
                                "partner_error": submit_result.get("error") or "Unknown partner error.",
                            }
                        )

                appeal = serializer.save(
                    payment_request=payment_request,
                    frozen_amount_usdt=appeal_usdt,
                )
        except ValidationError:
            raise
        except Exception as e:
            return Response(
                {"detail": f"Failed to process appeal: {str(e)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

        # === Отправляем уведомление о том, что апелляция получена ===
        if worker:
            try:
                notify_appeal_status(worker, appeal, "received")
            except Exception:
                pass  # Не блокируем создание апелляции из-за ошибки уведомления

        response_data = {
            "appeal_id": appeal.appeal_id,
            "status": appeal.status,
            "frozen_amount_usdt": str(appeal_usdt),
            "message": "Апелляция успешно отправлена и сумма заморожена в депозите."
        }
        return Response(response_data, status=status.HTTP_201_CREATED)
    











          
class RejectPaymentDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        user = request.user

        try:
            payment = PaymentRequest.objects.select_related('bank_details', 'bank_details__user').get(
                pk=pk,
                confirmed=False,
                status='pending',  
                # bank_details__user=user
            )
        except PaymentRequest.DoesNotExist:
            return Response(
                {"detail": "Заявка не найдена, уже обработана или доступ запрещен."},
                status=status.HTTP_404_NOT_FOUND
            )

        with transaction.atomic():
            # 1) Рассчитываем долг к освобождению по курсу заявки
            release_usdt = Decimal("0.00")
            try:
                amt = Decimal(payment.amount or 0)
                rate = Decimal(payment.rate or 0)
                if amt > 0 and rate > 0:
                    release_usdt = (amt / rate).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            except Exception:
                release_usdt = Decimal("0.00")

            # 2) Освобождаем долг у сотрудника
            worker = getattr(payment.bank_details, "user", None) if payment.bank_details else None
            if worker and release_usdt > 0:
                worker_locked = User.objects.select_for_update().get(pk=worker.pk)
                current_debt = Decimal(worker_locked.usdt_debt or 0)
                new_debt = current_debt - release_usdt
                if new_debt < 0:
                    new_debt = Decimal("0.00")
                worker_locked.usdt_debt = new_debt.quantize(Decimal("0.01"))
                worker_locked.save(update_fields=["usdt_debt"])

            # 3) Обновляем статус заявки
            payment.status = 'rejected'
            payment.save(update_fields=["status"])

            # 4) Освобождаем реквизит
            if payment.bank_details:
                payment.bank_details.is_busy = False
                payment.bank_details.save(update_fields=["is_busy"])

        return Response({"detail": "Заявка успешно отклонена."}, status=status.HTTP_200_OK)
    



class RateProviderViewSet(viewsets.ModelViewSet):
    """
    CRUD источников курса.
    """
    queryset         = RateProvider.objects.all().order_by("-created_at")
    serializer_class = RateProviderSerializer
    filter_backends  = [DjangoFilterBackend]
    filterset_fields = ("is_active", "name")





# ------- Мерчанты (админка) ----------------------------------------

class MerchantViewSet(viewsets.ModelViewSet):
    """
    Админ-CRUD мерчантов. При POST автоматически создаёт пользователя.
    """
    queryset         = Merchant.objects.select_related("user", "method").prefetch_related(
        "assigned_workers", "assigned_partners"
    ).order_by("-created_at")
    permission_classes = [IsAdminRole]           # только админ
    filterset_fields = ("is_active", "name")

    def get_serializer_class(self):
        return MerchantCreateSerializer if self.action == "create" else MerchantSerializer

    def create(self, request, *args, **kwargs):
        """
        Ожидает JSON:
        {
          "name":        "Shop #1",
          "email":       "merchant@mail.com",
          "full_name":   "ООО «Шоп»",
          "secret_key":  "abc123",
          "callback_url":"https://shop/pay/cb",
          "method_id":   "<pk MerchantMethod>"
        }
        """
        ser = self.get_serializer(data=request.data)
        ser.is_valid(raise_exception=True)

        # 1. создаём пользователя-мерчанта
        raw_password = token_urlsafe(10)                        # генерируем пароль
        user = User.objects.create_user(
            email     = ser.validated_data.pop("email"),
            password  = raw_password,
            role      = "merchant",                             # или 'admin' / 'worker' — как нужно
            full_name = ser.validated_data.pop("full_name"),
        )

        if not ser.validated_data.get("secret_key"):
            ser.validated_data["secret_key"] = str(uuid.uuid4())

        # 2. создаём профиль Merchant
        merchant: Merchant = ser.save(user=user)

        headers = self.get_success_headers(ser.data)
        return Response(
            {
                "merchant_id": merchant.merchant_id,
                "secret_key":  merchant.secret_key,
                "email":       user.email,
                "password":    raw_password,            # показываем один раз!
            },
            status=status.HTTP_201_CREATED,
            headers=headers
        )

# ------- Методы мерчанта ------------------------------------------
class MerchantMethodViewSet(viewsets.ModelViewSet):
    queryset = MerchantMethod.objects
    serializer_class = MerchantMethodSerializer
    filter_backends  = [DjangoFilterBackend]
    filterset_fields = ( "method_types", "currency", "is_active")

# ------- Партнеры (админка) ----------------------------------------

class PartnerAdminViewSet(viewsets.ModelViewSet):
    """
    Админ-CRUD самих партнеров. При создании заводит юзера.
    """
    queryset = Partner.objects.all().order_by("-created_at")
    permission_classes = [IsAdminRole]
    filterset_fields = ("is_active", "name")

    def get_serializer_class(self):
        return PartnerCreateSerializer if self.action == "create" else PartnerSerializer

    def create(self, request, *args, **kwargs):
        ser = self.get_serializer(data=request.data)
        ser.is_valid(raise_exception=True)

        raw_password = token_urlsafe(10)
        from apps.users.models import User
        user = User.objects.create_user(
            email=ser.validated_data.pop("email"),
            password=raw_password,
            role="partner",
            full_name=ser.validated_data.pop("full_name", "") or ser.validated_data.get("name", ""),
        )
        partner = ser.save(user=user)
        
        return Response({
            "id": partner.id,
            "name": partner.name,
            "adapter_type": partner.adapter_type,
            "api_url": partner.api_url,
            "api_key": partner.api_key,
            "callback_secret": partner.callback_secret,
            "adapter_config": partner.adapter_config,
            "is_active": partner.is_active,
            "email": user.email,
            "password": raw_password
        }, status=status.HTTP_201_CREATED)

class PartnerMethodAdminViewSet(viewsets.ModelViewSet):
    """
    Админ-CRUD методов партнеров.
    """
    queryset = PartnerMethod.objects.all().order_by("-id")
    serializer_class = PartnerMethodAdminSerializer
    permission_classes = [IsAdminRole]
    pagination_class = StandardResultsSetPagination
    filterset_fields = ("partner", "is_active", "currency")


class PartnerTransactionAdminViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = PartnerTransaction.objects.select_related(
        "partner_method",
        "partner_method__partner",
        "payment_request",
        "payment_request__merchant",
    ).order_by("-id")
    serializer_class = PartnerTransactionAdminSerializer
    permission_classes = [IsAdminRole]
    pagination_class = StandardResultsSetPagination
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = (
        "external_status",
        "partner_method",
        "partner_method__partner",
        "payment_request__merchant",
        "payment_request__currency",
    )
    search_fields = (
        "external_payment_id",
        "payment_request__payment_id",
        "partner_method__display_name",
        "partner_method__partner__name",
        "payment_request__merchant__name",
    )
    ordering_fields = (
        "id",
        "created_at",
        "payment_request__created_at",
        "payment_request__amount",
        "external_status",
    )
    ordering = ("-id",)

    def get_queryset(self):
        expire_overdue_payment_requests()
        return super().get_queryset()

# ------- Транзакции (админ) ---------------------------------------
class PaymentRequestViewSet(viewsets.ModelViewSet):
    queryset = PaymentRequest.objects.select_related(
        "merchant",      # мерчант
        "bank_details"   # банковские реквизиты
    )
    serializer_class = PaymentRequestSerializer
    filter_backends  = [DjangoFilterBackend]
    filterset_fields = ("status", "merchant", "currency")

    def get_queryset(self):
        expire_overdue_payment_requests()
        return super().get_queryset()

    def partial_update(self, request, *args, **kwargs):
        status_aliases = {
            "success": "paid",
            "successful": "paid",
            "succeeded": "paid",
            "finished": "paid",
            "cancelled": "rejected",
            "canceled": "rejected",
        }
        allowed_statuses = {choice[0] for choice in PAYMENT_STATUS_CHOICES}

        with transaction.atomic():
            payment = (
                PaymentRequest.objects
                .select_for_update()
                .select_related("merchant", "bank_details", "bank_details__user")
                .get(pk=kwargs.get(self.lookup_url_kwarg or self.lookup_field))
            )

            update_fields = set()
            decimal_fields = {
                "amount": "amount",
                "rate": "rate",
                "merchant_fee_pct": "merchant_fee_pct_snapshot",
                "partner_fee_pct": "partner_fee_pct_snapshot",
            }
            for input_field, model_field in decimal_fields.items():
                if input_field not in request.data:
                    continue
                value = request.data.get(input_field)
                if value in (None, ""):
                    continue
                try:
                    setattr(payment, model_field, Decimal(str(value)))
                except (decimal.InvalidOperation, TypeError, ValueError):
                    raise serializers.ValidationError({input_field: "Некорректное число."})
                update_fields.add(model_field)

            raw_status = request.data.get("status") or request.data.get("partner_status")
            new_status = status_aliases.get(str(raw_status or "").strip().lower(), str(raw_status or "").strip().lower())
            status_changed = bool(new_status) and new_status != payment.status
            old_status = payment.status
            had_active_appeal = (
                Appeal.objects
                .filter(payment_request=payment)
                .exclude(status__in=["resolved", "rejected"])
                .exists()
            )

            partner_tx = (
                PartnerTransaction.objects
                .select_related("partner_method")
                .filter(payment_request=payment)
                .first()
            )

            if status_changed:
                if new_status not in allowed_statuses:
                    raise serializers.ValidationError({"status": "Недопустимый статус."})

                if new_status == "paid" and payment.bank_details_id:
                    payment.save(update_fields=list(update_fields)) if update_fields else None
                    result = process_payment_confirmation(payment)
                    payment.refresh_from_db()
                    serializer = self.get_serializer(payment)
                    return Response({**serializer.data, "detail": result.get("detail")})
                if new_status == "paid" and not partner_tx:
                    raise serializers.ValidationError({
                        "status": "Заявку без реквизита нельзя перевести в успех. Для нее доступна отмена."
                    })

                payment.status = new_status
                update_fields.add("status")
                if new_status == "paid":
                    payment.confirmed = True
                    payment.confirmed_at = payment.confirmed_at or timezone.now()
                    update_fields.update({"confirmed", "confirmed_at"})
                elif new_status in {"rejected", "expired", "dispute"}:
                    payment.confirmed = False
                    update_fields.add("confirmed")

            if partner_tx and (status_changed or update_fields):
                update_fields = reconcile_partner_payment(payment, partner_tx, update_fields)
                if status_changed and partner_tx.external_status != new_status:
                    partner_tx.external_status = new_status
                    partner_tx.save(update_fields=["external_status", "updated_at"])
            if update_fields:
                payment.save(update_fields=list(update_fields))
                if payment.status == "paid":
                    Appeal.objects.filter(payment_request=payment).exclude(status="resolved").update(status="resolved")
                    if old_status == "dispute" or had_active_appeal:
                        transaction.on_commit(lambda p=payment: TelegramDisputeService.notify_dispute_success(p))
                elif payment.status in {"rejected", "expired"}:
                    Appeal.objects.filter(payment_request=payment).exclude(status__in=["resolved", "rejected"]).update(status="rejected")
                if status_changed:
                    transaction.on_commit(
                        lambda pid=str(payment.payment_id), event=f"payment.{new_status}": send_callback_task.delay(pid, event=event)
                    )

        serializer = self.get_serializer(payment)
        return Response(serializer.data)

    @action(detail=True, methods=["post"])
    def send_callback(self, request, pk=None):
        payment = self.get_object()
        send_callback_task.delay(str(payment.pk))  # Celery
        return Response({"queued": True})


# ------- Апелляции -------------------------------------------------
# class AppealViewSet(viewsets.ModelViewSet):
#     queryset = Appeal.objects.select_related("payment_request__merchant")
#     serializer_class = AppealSerializer
#     filter_backends = [DjangoFilterBackend]
#     filterset_fields = ("status", )

#     def perform_update(self, serializer):
#         old = self.get_object()
#         new = serializer.save()

#         # Проверяем изменение статуса
#         if old.status != new.status:
#             event_map = {
#                 "received": "appeal.received",
#                 "under_review": "appeal.under_review",
#                 "resolved": "appeal.resolved",
#                 "rejected": "appeal.rejected",
#                 "paid": "appeal.paid",
#                 "failed": "appeal.failed",
#             }
#             event = event_map.get(new.status)
#             if event:
#                 # Отправляем коллбек мерчанту
#                 send_callback_task.delay(new.payment_request.pk, event=event)

#             # === Отправляем уведомление сотруднику ===
#             worker = getattr(new.payment_request.bank_details, "user", None)
#             print(worker)
#             if worker:
#                 notify_appeal_status(worker, new, new.status)
#                 print(worker, new, new.status)


# ------- Кабинет мерчанта -----------------------------------------
class MerchantPaymentViewSet(viewsets.ReadOnlyModelViewSet):
    """
    /api/v1/merchant/payments/ (заголовки X-Merchant-Id + X-Signature)
    """
    permission_classes = [IsMerchant]
    serializer_class   = PaymentRequestSerializer
    filter_backends    = [DjangoFilterBackend]
    filterset_fields   = ("status", "currency")

    def get_queryset(self):
        expire_overdue_payment_requests()
        return PaymentRequest.objects.filter(merchant=self.request.merchant).order_by("-created_at", "-payment_id")

class BalanceView(viewsets.ViewSet):
    permission_classes = [IsMerchant]

    def list(self, request):
        return Response({"balance": request.merchant.balance})

class WithdrawalViewSet(viewsets.GenericViewSet):
    permission_classes = [IsMerchant]
    serializer_class   = serializers.Serializer  # dummy

    def create(self, request):
        addr   = request.data.get("address")
        amount = decimal.Decimal(request.data.get("amount", 0))
        if amount <= 0 or amount > request.merchant.balance:
            return Response({"detail": "Недостаточно средств"}, status=400)
        # списываем и создаём запись вывода (упрощённо)
        request.merchant.balance -= amount
        request.merchant.save(update_fields=["balance"])
        # send notification / tx
        return Response({"ok": True})
    


class MyMerchantView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not hasattr(request.user, "merchant"):
            return Response({"detail":"Нет профиля мерчанта"}, status=404)
        ser = MerchantMeSerializer(request.user.merchant)
        return Response(ser.data)

    def patch(self, request):
        if not hasattr(request.user, "merchant"):
            return Response({"detail":"Нет профиля мерчанта"}, status=404)
        ser = MerchantMeUpdateSerializer(
            request.user.merchant,
            data=request.data,
            partial=True,
        )
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(MerchantMeSerializer(request.user.merchant).data)


class MyPaymentsView(generics.ListAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class   = PaymentRequestSerializer

    def get_queryset(self):
        expire_overdue_payment_requests()
        merchant = getattr(self.request.user, "merchant", None)
        if merchant is None:
            return PaymentRequest.objects.none()
        return PaymentRequest.objects.filter(
            merchant=merchant
        ).select_related("merchant", "partner_transaction").order_by("-created_at", "-payment_id")
    


# api/views.py
class MerchantPayoutViewSet(viewsets.ModelViewSet):
    """
    /api/v1/merchant-payouts/

    •   GET  – мерчант → только свои заявки  
    •   POST – мерчант создаёт заявку  
    •   PATCH /<id>/approve|reject/ – админ подтверждает/отклоняет
    """
    serializer_class   = MerchantPayoutSerializer
    permission_classes = [IsAuthenticated]
    queryset           = MerchantPayout.objects.select_related("merchant").order_by("-created_at", "-payout_id")  # fallback

    # --- главный фильтр --------------------------------------------------
    def get_queryset(self):
        """Мерчант видит только свои заявки, админ – все."""
        merchant = getattr(self.request.user, "merchant", None)
        if merchant:                                            # пользователь-мерчант
            return self.queryset.filter(merchant=merchant).order_by("-created_at", "-payout_id")
        return self.queryset.order_by("-created_at", "-payout_id")                                    # админ / сотрудник

    # --- создание --------------------------------------------------------
    def perform_create(self, serializer):
        merchant = getattr(self.request.user, "merchant", None)
        if not merchant:
            raise ValidationError("Only merchants can create payout requests.")

        amount = serializer.validated_data.get("amount")
        if merchant.balance < amount:
            raise ValidationError("Insufficient funds on merchant balance.")

        wallet_address = (
            serializer.validated_data.get("wallet_address")
            or self.request.data.get("wallet_address")
            or self.request.data.get("wallet")
            or self.request.data.get("walletAddress")
        )
        wallet_address = str(wallet_address or "").strip()
        if not wallet_address:
            raise ValidationError({"wallet_address": "Укажите кошелек для вывода."})

        payout = serializer.save(merchant=merchant, status="pending", wallet_address=wallet_address)
        try:
            FinanceTelegramService.notify_payout_created(payout)
        except Exception:
            logger.exception("Failed to notify finance Telegram about payout=%s", payout.payout_id)

    # --- админские экшены -------------------------------------------------
    @action(detail=True, methods=["patch"])
    def approve(self, request, pk=None):
        """Админ подтверждает заявку на вывод"""
        payout = self.get_object()

        try:
            payout = approve_merchant_payout(payout)
        except ValidationError as exc:
            return Response({"detail": exc.detail}, status=status.HTTP_400_BAD_REQUEST)
        FinanceTelegramService.edit_payout_message(payout)

        return Response({"detail": "Payout approved."})

    @action(detail=True, methods=["patch"])
    def reject(self, request, pk=None):
        """Админ отклоняет заявку на вывод"""
        payout = self.get_object()

        try:
            payout = reject_merchant_payout(payout, request.data.get("admin_comment", ""))
        except ValidationError as exc:
            return Response({"detail": exc.detail}, status=status.HTTP_400_BAD_REQUEST)
        FinanceTelegramService.edit_payout_message(payout)

        return Response({"detail": "Payout rejected."})


class HybridRateView(APIView):
    """
    Возвращает текущий курс от выбранного провайдера курса.
    Пример: /api/v1/rates/?provider=rapira
    """

    def get(self, request, *args, **kwargs):
        provider = request.query_params.get("provider", "rapira").lower()
        if provider not in PROVIDER_CHOICES:
            return Response({"error": "Invalid provider."},
                            status=status.HTTP_400_BAD_REQUEST)

        try:
            rate = get_hybrid_rate(provider)
            if not rate:
                return Response({"error": f"Rate for {provider} not found"},
                                status=status.HTTP_404_NOT_FOUND)
            
            return Response({
                "provider": provider,
                "rate": rate
            })
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
        








# APPEAL_RESOLVED = "resolved"
# APPEAL_PAID = "paid"
# PAYMENT_PAID = "paid"

# APPEAL_RECEIVED   = "received"
# APPEAL_UNDER_REV  = "under_review"
# APPEAL_RESOLVED   = "resolved"
# APPEAL_REJECTED   = "rejected"
# APPEAL_PAID       = "paid"
# APPEAL_FAILED     = "failed"  # если есть у вас

Q2 = Decimal("0.01")       # 2 знака после запятой для USDT операций
Q6 = Decimal("0.000001")   # согласовано с полями пользователя

APPEAL_RECEIVED = "received"
APPEAL_UNDER_REVIEW = "under_review"
APPEAL_RESOLVED = "resolved"
APPEAL_REJECTED = "rejected"



class AppealViewSet(viewsets.ModelViewSet):
    queryset = Appeal.objects.all().order_by("-created_at")
    permission_classes = [IsAuthenticated]

    def get_serializer_class(self):
        return AppealReadSerializer if self.request.method == "GET" else AppealSerializer

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx.update({"request": self.request})
        return ctx

    def _is_admin(self, user):
        if getattr(user, "role", "") == "superadmin" or user.is_superuser:
            return True
        return bool(getattr(user, "is_admin", lambda: False)())

    def _is_worker(self, user):
        return bool(getattr(user, "is_worker", lambda: False)())

    def get_queryset(self):
        qs = self.queryset.select_related(
            "payment_request",
            "payment_request__merchant",
            "payment_request__merchant__method",
            "payment_request__bank_details",
            "payment_request__bank_details__user",
        ).exclude(status__in=[APPEAL_RESOLVED, APPEAL_REJECTED])
        u = self.request.user
        if self._is_admin(u):
            return qs
        if self._is_worker(u):
            return qs.filter(payment_request__bank_details__user=u)
        return qs.none()

    @transaction.atomic
    def destroy(self, request, *args, **kwargs):
        obj = self.get_object()
        if not self._is_admin(request.user):
            raise PermissionDenied("Удалять апелляции может только админ.")
        pr = obj.payment_request
        resp = super().destroy(request, *args, **kwargs)
        try:
            send_callback_task.delay(str(pr.pk), event="appeal.deleted")
        except Exception:
            pass
        return resp

    @transaction.atomic
    def perform_update(self, serializer):
        obj = self.get_object()
        user = self.request.user

        if self._is_worker(user) and obj.payment_request.bank_details.user_id != user.id:
            raise PermissionDenied("Нет доступа к этой апелляции.")

        new_status = serializer.validated_data.get("status", obj.status)
        old_status = obj.status

        if new_status == APPEAL_REJECTED and not self._is_admin(user):
            raise PermissionDenied("Отклонять апелляции может только админ.")

        updated = serializer.save()
        pr = updated.payment_request

        if old_status != new_status:
            # event_map = {
            #     APPEAL_RECEIVED: "appeal.received",
            #     APPEAL_REJECTED: "appeal.rejected",
            # }
            # ev = event_map.get(new_status)
            try:
                send_callback_task.delay(str(pr.pk), event='appeal.'+new_status)
            except Exception:
                pass

        if old_status != new_status and new_status == APPEAL_REJECTED:
            self._release_appeal_debt(updated)
            self._sync_payment_from_appeal(updated, "rejected")
            return

        if old_status != new_status and new_status == APPEAL_RESOLVED:
            self._settle_on_resolve(updated)
            return

        if old_status != new_status and new_status in {APPEAL_RECEIVED, APPEAL_UNDER_REVIEW}:
            self._sync_payment_from_appeal(updated, "dispute")

    def _get_merchant_share_pct(self, pr: "PaymentRequest") -> Decimal:
        try:
            m_method = getattr(pr.merchant, "method", None)
            val = getattr(m_method, "merchant_method_payin_fee_pct", None)
            if val is not None:
                return Decimal(str(val))
        except Exception:
            pass
        if hasattr(pr, "merchant_method_payin_fee_pct") and pr.merchant_method_payin_fee_pct is not None:
            try:
                return Decimal(str(pr.merchant_method_payin_fee_pct))
            except Exception:
                return Decimal("0")
        if hasattr(pr.merchant, "payin_fee_pct") and pr.merchant.payin_fee_pct is not None:
            try:
                return Decimal(str(pr.merchant.payin_fee_pct))
            except Exception:
                return Decimal("0")
        return Decimal("0")

    def _release_appeal_debt(self, appeal: "Appeal"):
        """
        Освобождает замороженную сумму апелляции из долга сотрудника при отклонении апелляции.
        Депозит не затрагивается, только уменьшается usdt_debt.
        Использует сохранённую frozen_amount_usdt для точной суммы.
        """
        pr = appeal.payment_request
        if not pr.bank_details or not pr.bank_details.user:
            return
        
        worker = pr.bank_details.user
        
        # Используем сохранённую замороженную сумму, если она есть
        # Иначе рассчитываем из текущей суммы заявки (для обратной совместимости)
        if appeal.frozen_amount_usdt:
            appeal_usdt = Decimal(appeal.frozen_amount_usdt).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        else:
            # Fallback: рассчитываем сумму апелляции в USDT (для старых апелляций без frozen_amount_usdt)
            try:
                rate = Decimal(pr.rate or 0)
                amount = Decimal(pr.amount or 0)
                
                if rate <= 0:
                    # Если курс некорректный, не можем рассчитать - пропускаем
                    return
                
                appeal_usdt = (amount / rate).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            except (ValueError, decimal.InvalidOperation):
                # Если не удалось рассчитать - пропускаем
                return
        
        # Освобождаем замороженную сумму из долга
        with transaction.atomic():
            worker_locked = User.objects.select_for_update().get(pk=worker.pk)
            current_debt = Decimal(worker_locked.usdt_debt or 0)
            new_debt = max(Decimal("0"), current_debt - appeal_usdt)
            worker_locked.usdt_debt = new_debt.quantize(Decimal("0.000001"))
            worker_locked.save(update_fields=["usdt_debt"])

    def _notify_merchant_appeal_success(self, pr: "PaymentRequest"):
        transaction.on_commit(lambda: TelegramDisputeService.notify_dispute_success(pr))

    def _sync_payment_from_appeal(self, appeal: "Appeal", payment_status: str):
        pr = (
            PaymentRequest.objects
            .select_for_update(of=("self",))
            .select_related("partner_transaction")
            .get(pk=appeal.payment_request_id)
        )
        partner_tx = getattr(pr, "partner_transaction", None)
        update_fields = set()

        if pr.status != payment_status:
            pr.status = payment_status
            update_fields.add("status")

        if payment_status in {"rejected", "expired", "dispute"}:
            pr.confirmed = False
            update_fields.add("confirmed")

        if payment_status == "rejected" and hasattr(pr, "reject_reason") and not pr.reject_reason:
            pr.reject_reason = (appeal.reason or "appeal_rejected")[:64]
            update_fields.add("reject_reason")

        if update_fields:
            pr.save(update_fields=list(update_fields))

        if partner_tx and partner_tx.external_status != payment_status:
            partner_tx.external_status = payment_status
            partner_tx.save(update_fields=["external_status", "updated_at"])

        if payment_status == "rejected":
            Appeal.objects.filter(payment_request=pr).exclude(status__in=[APPEAL_RESOLVED, APPEAL_REJECTED]).update(status=APPEAL_REJECTED)

        if update_fields:
            transaction.on_commit(
                lambda pid=str(pr.payment_id), event=f"payment.{payment_status}": send_callback_task.delay(pid, event=event)
            )

    @transaction.atomic
    def _settle_on_resolve(self, appeal: "Appeal"):
        pr = (
            PaymentRequest.objects
            .select_for_update(of=("self",))
            .select_related("merchant", "merchant__method", "bank_details", "bank_details__user")
            .get(pk=appeal.payment_request_id)
        )

        partner_tx = getattr(pr, "partner_transaction", None)
        if not pr.bank_details_id and partner_tx:
            update_fields = {"status"}
            pr.status = "paid"
            reconcile_partner_payment(pr, partner_tx, update_fields)
            pr.save(update_fields=list(update_fields))
            if partner_tx.external_status != "paid":
                partner_tx.external_status = "paid"
                partner_tx.save(update_fields=["external_status", "updated_at"])
            if appeal.status != APPEAL_RESOLVED:
                appeal.status = APPEAL_RESOLVED
                appeal.save(update_fields=["status"])
            Appeal.objects.filter(payment_request=pr).exclude(pk=appeal.pk).exclude(status__in=[APPEAL_RESOLVED, APPEAL_REJECTED]).update(status=APPEAL_RESOLVED)
            self._notify_merchant_appeal_success(pr)
            return

        if not pr.bank_details_id:
            raise ValidationError("У заявки нет выданного реквизита или провайдерской транзакции.")

        worker = pr.bank_details.user
        merchant = pr.merchant
        bd = pr.bank_details

        if not getattr(pr, "rate", None) or not Decimal(pr.rate) > 0:
            raise ValidationError("Для заявки не задан корректный rate.")
        if not getattr(pr, "amount", None):
            raise ValidationError("Для заявки не задан amount.")

        rate = Decimal(pr.rate)
        amount = Decimal(pr.amount)
        gross_usdt = (amount / rate).quantize(Q2, rounding=ROUND_DOWN)

        # Получаем процент сотрудника, по умолчанию 0
        worker_percent = Decimal(getattr(worker, "percent", 0) or 0)
        
        # Рассчитываем долю сотрудника в фиате
        worker_share_fiat = (amount * worker_percent / Decimal("100")).quantize(Q2, rounding=ROUND_DOWN)
        
        # Конвертируем долю в USDT по курсу заявки
        worker_share_usdt = (worker_share_fiat / rate).quantize(Q2, rounding=ROUND_DOWN)

        merchant_pct = self._get_merchant_share_pct(pr)
        if merchant_pct < 0 or merchant_pct > 100:
            raise ValidationError("Некорректная доля мерчанта.")
        merchant_share = (gross_usdt * merchant_pct / Decimal("100")).quantize(Q2, rounding=ROUND_DOWN)

        if hasattr(worker, "usdt_deposit"):
            # Обновляем депозит: начисляем долю и списываем всю сумму
            # Также освобождаем замороженную сумму из долга
            worker_update_data = {
                "usdt_deposit": F("usdt_deposit") + worker_share_usdt - gross_usdt,
                "usdt_debt": F("usdt_debt") - gross_usdt  # Освобождаем замороженную сумму
            }
            # Также можно обновить поля с общей суммой заработка, если они есть
            if hasattr(worker, "worker_share"):
                worker_update_data["worker_share"] = F("worker_share") + worker_share_fiat
            if hasattr(worker, "total_worked_amount"):
                worker_update_data["total_worked_amount"] = F("total_worked_amount") + amount
            
            type(worker).objects.filter(pk=worker.pk).update(**worker_update_data)


        if hasattr(merchant, "balance"):
            type(merchant).objects.filter(pk=merchant.pk).update(
                balance=F("balance") + merchant_share
            )
        elif hasattr(merchant, "usdt_balance"):
            type(merchant).objects.filter(pk=merchant.pk).update(
                usdt_balance=F("usdt_balance") + merchant_share
            )
        else:
            raise ValidationError("У мерчанта нет поля balance/usdt_balance.")

        if bd:
            field = "fill_limit" if hasattr(bd, "fill_limit") else ("limit_fill" if hasattr(bd, "limit_fill") else None)
            if field:
                # Для апелляций разрешаем превышать max_limit
                # Просто обновляем значение без проверки
                
                type(bd).objects.filter(pk=bd.pk).update(**{field: F(field) + amount})

        pr.status = "paid"
        pr.save(update_fields=["status"])

        if appeal.status != APPEAL_RESOLVED:
            appeal.status = APPEAL_RESOLVED
        appeal.save(update_fields=["status"])
        Appeal.objects.filter(payment_request=pr).exclude(pk=appeal.pk).exclude(status__in=[APPEAL_RESOLVED, APPEAL_REJECTED]).update(status=APPEAL_RESOLVED)
        self._notify_merchant_appeal_success(pr)



class PaymentConfirmationError(APIException):
    """Кастомное исключение для обработки ошибок в процессе подтверждения платежа."""
    status_code = 400
    default_detail = 'Ошибка подтверждения платежа.'
    default_code = 'payment_error'




def process_payment_confirmation(payment: PaymentRequest) -> dict:
    """
    Основная сервисная функция для подтверждения платежа.
    Принимает объект PaymentRequest и выполняет все необходимые операции.
    Возвращает словарь с данными для успешного ответа или вызывает исключение PaymentConfirmationError.
    """
    # 1a) Проверка на истечение срока жизни заявки
    if getattr(payment, "is_expired", False) and payment.is_expired:
        if hasattr(payment, "mark_rejected_timeout"):
            payment.mark_rejected_timeout()
        else:
            payment.status = "rejected"
            payment.save(update_fields=["status"])
        raise PaymentConfirmationError("Время на оплату истекло. Заявка отклонена.")

    # 2) Проверки наличия связанных сущностей
    if not payment.bank_details_id:
        raise PaymentConfirmationError("У заявки отсутствуют банковские реквизиты.")

    bd = BankDetails.objects.select_for_update().select_related("user").get(pk=payment.bank_details_id)
    worker: User = bd.user
    if not worker:
        raise PaymentConfirmationError("К реквизитам не привязан сотрудник.")
    if not getattr(worker, "is_online", True):
        raise PaymentConfirmationError("Сотрудник отключен (is_online=False).")

    amount = Decimal(payment.amount or 0)
    if amount <= 0:
        raise PaymentConfirmationError("Сумма заявки некорректна.")
        
    # 3) Инкремент общего лимита реквизита
    inc_rub = Decimal(getattr(bd, "busy_reserved_amount", 0) or 0)
    if inc_rub <= 0:
        inc_rub = amount

    bd_limit_fill = Decimal(bd.limit_fill or 0)
    bd_max_limit = Decimal(getattr(bd, "max_limit", 0) or 0)
    if bd_max_limit > 0 and (bd_limit_fill + inc_rub) > bd_max_limit:
        raise PaymentConfirmationError(
            f"Подтверждение превышает общий лимит реквизита: "
            f"текущ. заполнение {bd_limit_fill}, инкремент {inc_rub}, лимит {bd_max_limit}."
        )

    # 4) Снятие флагов занятости/резервов
    bd.is_busy = False
    bd.limit_fill = (bd_limit_fill + inc_rub).quantize(Decimal("0.01"))
    
    update_fields = ["is_busy", "limit_fill"]
    if hasattr(bd, "busy_reserved_amount"):
        bd.busy_reserved_amount = Decimal("0.00")
        update_fields.append("busy_reserved_amount")
    if hasattr(bd, "busy_reserved_debt_usdt"):
        bd.busy_reserved_debt_usdt = Decimal("0.00")
        update_fields.append("busy_reserved_debt_usdt")
    if hasattr(bd, "busy_expires_at"):
        bd.busy_expires_at = None
        update_fields.append("busy_expires_at")
    
    bd.save(update_fields=update_fields)

    # 5) Получение ТЕКУЩЕГО рыночного курса
    merchant = payment.merchant
    if not merchant:
        raise PaymentConfirmationError("У заявки отсутствует мерчант.")

    provider = resolve_rate_provider(merchant)
    try:
        rate_now = Decimal(get_hybrid_rate(provider=provider))
    except Exception as e:
        raise PaymentConfirmationError(f"Не удалось получить курс ({provider}): {e}")

    if rate_now <= 0:
        raise PaymentConfirmationError("Провайдер вернул некорректный курс (<= 0).")

    # 6) Расчет суммы в USDT по текущему курсу
    usdt_amount = (amount / rate_now).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    # 6a) Определение зарезервированной суммы долга
    reserved_debt_usdt = None
    if hasattr(payment, "debt_reserved_usdt") and payment.debt_reserved_usdt:
        reserved_debt_usdt = Decimal(payment.debt_reserved_usdt)
    elif hasattr(payment, "amount_usdt") and payment.amount_usdt:
        reserved_debt_usdt = Decimal(payment.amount_usdt)

    debt_to_release = reserved_debt_usdt if reserved_debt_usdt is not None else usdt_amount
    debt_to_release = debt_to_release.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    # 7) Расчет доли сотрудника
    worker_percent = Decimal(worker.percent or 0)
    worker_share_fiat = (amount * worker_percent / Decimal("100")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    worker_share_usdt = (worker_share_fiat / rate_now).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    # 8) Обновление депозита: НАЧИСЛЕНИЕ доли и СПИСАНИЕ суммы
    current_deposit = Decimal(worker.usdt_deposit or 0)
    new_worker_deposit = (current_deposit + worker_share_usdt - usdt_amount).quantize(Decimal("0.01"))
    if new_worker_deposit < 0:
        raise PaymentConfirmationError("Недостаточно средств на депозите сотрудника после всех операций.")

    # 8a) Погашение долга сотрудника
    current_debt = Decimal(worker.usdt_debt or 0)
    new_worker_debt = (current_debt - debt_to_release)
    if new_worker_debt < 0:
        new_worker_debt = Decimal("0.00")
    new_worker_debt = new_worker_debt.quantize(Decimal("0.01"))

    # Обновляем депозит, долг и статистику
    worker.usdt_deposit = new_worker_deposit
    worker.usdt_debt = new_worker_debt
    worker.worker_share = (Decimal(worker.worker_share or 0) + worker_share_fiat).quantize(Decimal("0.01"))
    worker.total_worked_amount = (Decimal(worker.total_worked_amount or 0) + amount).quantize(Decimal("0.01"))
    worker.save(update_fields=["worker_share", "total_worked_amount", "usdt_deposit", "usdt_debt"])


    ### >>> ИЗМЕНЕНИЕ НАЧАЛО ###

    # 9) Расчет дохода мерчанта и комиссии платформы
    # fee_pct - это ОБЩАЯ комиссия, которая включает в себя долю сотрудника
    fee_pct = Decimal(
        payment.merchant_fee_pct_snapshot
        if getattr(payment, "merchant_fee_pct_snapshot", None) is not None
        else (getattr(merchant.method, "payin_fee_pct", 0) or 0)
    )
    
    # Рассчитываем общий размер комиссии в USDT
    total_fee_usdt = (usdt_amount * fee_pct / Decimal("100")).quantize(Decimal("0.01"))
    
    # Доход мерчанта - это общая сумма за вычетом ОБЩЕЙ комиссии
    merchant_income_usdt = (usdt_amount - total_fee_usdt).quantize(Decimal("0.01"))
    
    # "Чистый" доход платформы - это общая комиссия за вычетом доли сотрудника
    platform_fee_usdt = (total_fee_usdt - worker_share_usdt).quantize(Decimal("0.01"))

    # Начисляем доход на баланс мерчанта
    merchant.balance = (Decimal(merchant.balance or 0) + merchant_income_usdt).quantize(Decimal("0.01"))
    merchant.save(update_fields=["balance"])

    ### <<< ИЗМЕНЕНИЕ КОНЕЦ ###


    # 10) Финализация заявки
    payment.status = "paid"
    payment.confirmed = True
    payment.confirmed_at = timezone.now()
    
    payment_update_fields = ["status", "confirmed", "confirmed_at"]
    if hasattr(payment, "profit_usdt"):
        payment.profit_usdt = platform_fee_usdt
        payment_update_fields.append("profit_usdt")
    if hasattr(payment, "rate_at_confirmation"):
        payment.rate_at_confirmation = rate_now
        payment_update_fields.append("rate_at_confirmation")
    elif hasattr(payment, "rate"):
        payment.rate = rate_now
        payment_update_fields.append("rate")
        
    payment.save(update_fields=payment_update_fields)

    # 11) Отправка коллбэка
    transaction.on_commit(
        lambda: send_callback_task.delay(str(payment.payment_id), event="payment.paid")
    )
    
    # 12) Формирование ответа
    return {
        "detail": "Заявка успешно подтверждена.",
        "payment_id": str(payment.payment_id),
        "amount": str(amount),
        "rate_used": str(rate_now),
        "usdt_amount": str(usdt_amount),
        "merchant_income_usdt": str(merchant_income_usdt),
        "platform_fee_usdt": str(platform_fee_usdt), # Теперь это чистая комиссия платформы
        "worker_share_fiat": str(worker_share_fiat),
        "worker_share_usdt": str(worker_share_usdt),
        "worker_percent": str(worker_percent),
        "worker_deposit_after": str(new_worker_deposit),
        "worker_debt_released": str(debt_to_release),
        "worker_debt_after": str(new_worker_debt),
        "limit_fill_increment": str(inc_rub),
        "limit_fill_after": str(bd.limit_fill),
        "rate_provider": provider,
    }





class AutoConfirmPaymentView(APIView):
    """
    Автоматическое подтверждение оплаты с проверкой токена из заголовка Authorization.
    Принимает токен реквизита в заголовке: Authorization: Bearer <bank_details_token>
    """
    authentication_classes = [] # Отключаем DRF аутентификацию (иначе он думает что это user token)
    permission_classes = [AllowAny] # Аутентификация по токену реквизита, а не пользователя

    def _get_bank_details_by_token(self, request) -> BankDetails:
        """
        Извлекает токен из заголовка, хеширует его и находит реквизит.
        """
        auth_header = request.META.get('HTTP_AUTHORIZATION', '')
        if not auth_header.startswith('Bearer '):
            raise PermissionDenied("Заголовок Authorization отсутствует или имеет неверный формат.")

        raw_token = auth_header.split('Bearer ')[1].strip()
        if not raw_token:
            raise PermissionDenied("Токен не предоставлен.")

        # Хешируем полученный токен для поиска в БД
        token_hash = hashlib.sha256(raw_token.encode()).hexdigest()

        try:
            # Находим реквизит по хешу токена
            bank_details = BankDetails.objects.select_related('user').get(token_hash=token_hash)
            return bank_details
        except BankDetails.DoesNotExist:
            raise NotFound("Реквизит с указанным токеном не найден.")

    def _extract_amount_from_text(self, text: str) -> Decimal | None:
        """Универсальный метод для извлечения суммы из текста уведомления из разных банков."""
        if not text:
            logger.info("[Parser] Текст пустой, вернуть None")
            return None
        
        text_lower = text.lower()
        logger.info(f"[Parser] Текст для разбора: {text_lower}")

        # ✅ Ключевые слова для поступлений
        income_keywords = [
            "зачисление", "зачислен", "поступление", "поступил",
            "пополнение", "пополнил", "перевод от", "получен перевод",
            "поступили средства", "credited", "deposit", "income"
        ]

        # ❌ Ключевые слова для расходов
        expense_keywords = [
            "списание", "списан", "оплата", "покупка",
            "снятие", "вычет", "перевод", "расход",
            "withdraw", "payment", "debit"
        ]

        # 1. Если нашли расход → игнорируем
        if any(word in text_lower for word in expense_keywords):
            logger.info("[Parser] Найден маркер расхода → игнорируем")
            return None

        # 2. Если нет слов дохода → игнорируем
        if not any(word in text_lower for word in income_keywords):
            logger.info("[Parser] Нет ключевых слов дохода → вернуть None")
            return None

        # 3. Парсим сумму (через price-parser)
        price = Price.fromstring(text)
        if not price.amount:
            logger.info("[Parser] Сумма не найдена в тексте")
            return None

        try:
            amount = Decimal(str(price.amount)).quantize(Decimal("0.01"))
            logger.info(f"[Parser] Найдена сумма: {amount}, валюта={price.currency}")
            return amount
        except Exception as e:
            logger.exception(f"[Parser] Ошибка при конвертации суммы: {e}")
            return None

    def post(self, request):
        # 1. Аутентификация по токену реквизита
        bank_details = self._get_bank_details_by_token(request)
        authenticated_user = bank_details.user

        logger.info(
            f"[AutoConfirmPayment] Запрос для реквизита #{bank_details.id} (пользователь {authenticated_user.email}). "
            f"данные={request.data}"
        )

        text = request.data.get("text")
        if not text:
            logger.warning("[AutoConfirmPayment] Нет обязательного параметра 'text'")
            return Response({"detail": "Необходимо указать 'text' в теле запроса."}, status=status.HTTP_400_BAD_REQUEST)

        # ✅ теперь извлекаем только поступления
        amount = self._extract_amount_from_text(text)

        logger.info(f"[AutoConfirmPayment] Итоговое значение суммы: {amount}")

        if amount is None or amount <= 0:
            logger.warning("[AutoConfirmPayment] Сумма не извлечена или некорректна")
            return Response(
                {"detail": "Не удалось извлечь корректную сумму из текста уведомления."},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Применяем стандартное округление ROUND_HALF_UP для консистентности
        amount = Decimal(amount).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

        if amount <= 0:
            logger.warning("[AutoConfirmPayment] Сумма не извлечена или некорректна")
            return Response(
                {"detail": "Не удалось извлечь корректную сумму из текста уведомления."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            with transaction.atomic():
                logger.info(
                    f"[AutoConfirmPayment] Ищем PaymentRequest: bank_details_id={bank_details.id}, "
                    f"amount={amount}"
                )

                payment_to_confirm = (
                    PaymentRequest.objects
                    .select_for_update(skip_locked=True)
                    .get(
                        bank_details_id=bank_details.id,
                        amount=amount,
                        status="pending",
                    )
                )

                logger.info(f"[AutoConfirmPayment] Найдена заявка: id={payment_to_confirm.payment_id }")

                if getattr(payment_to_confirm, "is_expired", False) and payment_to_confirm.is_expired:
                    logger.warning(f"[AutoConfirmPayment] Заявка {payment_to_confirm.payment_id } просрочена")
                    return Response(
                        {"detail": "Время на оплату этой заявки истекло."},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                response_data = process_payment_confirmation(payment_to_confirm)
                response_data['confirmation_type'] = 'auto_push_notification_secure'

                logger.info(
                    f"[AutoConfirmPayment] Оплата подтверждена: заявка={payment_to_confirm.payment_id }, "
                    f"response={response_data}"
                )
                return Response(response_data, status=status.HTTP_200_OK)

        except PaymentRequest.DoesNotExist:
            logger.info(
                f"[AutoConfirmPayment] Заявка не найдена: bank_details_id={bank_details.id}, "
                f"amount={amount}"
            )
            return Response(
                {"detail": f"Активная заявка для реквизита #{bank_details.id} "
                           f"на сумму {amount} не найдена."},
                status=status.HTTP_404_NOT_FOUND
            )
        except PaymentConfirmationError as err:
            logger.info(f"[AutoConfirmPayment] Ошибка подтверждения оплаты: {err.detail}")
            return Response({"detail": str(err.detail)}, status=err.status_code)
        except Exception as exc:
            logger.exception(f"[AutoConfirmPayment] Неизвестная ошибка: {exc}")
            return Response(
                {"detail": "Внутренняя ошибка сервера."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class IsPartner(permissions.BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and getattr(request.user, 'role', '') == 'partner')


class PartnerProfileView(generics.RetrieveAPIView):
    """
    /api/v1/partner/me/
    Возвращает профиль текущего партнера.
    """
    serializer_class = PartnerProfileSerializer
    permission_classes = [IsAuthenticated, IsPartner]

    def get_object(self):
        return getattr(self.request.user, 'partner_profile', None)


class PartnerTransactionViewSet(viewsets.ReadOnlyModelViewSet):
    """
    /api/v1/partner/transactions/
    Список транзакций, переданных данному партнеру.
    """
    permission_classes = [IsPartner]
    pagination_class = StandardResultsSetPagination
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ("external_status", "payment_request__currency")

    def get_queryset(self):
        expire_overdue_payment_requests()
        partner = getattr(self.request.user, "partner_profile", None)
        if not partner:
            return PartnerTransaction.objects.none()
        return PartnerTransaction.objects.filter(partner_method__partner=partner).select_related(
            "payment_request", "payment_request__merchant"
        ).order_by("-id")
    
    def get_serializer_class(self):
        from .serializers import PartnerTransactionSerializer
        return PartnerTransactionSerializer
