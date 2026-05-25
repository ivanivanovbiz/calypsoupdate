import hashlib
import hmac
import json
import logging
import time
import uuid
from decimal import Decimal
from typing import Any, Dict, Optional

import requests
from django.conf import settings

from apps.integration.logging_utils import mask_secret, redact_payload

from .base import BasePartnerAdapter


logger = logging.getLogger(__name__)
DEFAULT_CALLBACK_URI = "https://calypso.gold/api/v1/partners/webhook/"


class PulsarAdapter(BasePartnerAdapter):
    STATUS_MAP = {
        "created": "pending",
        "pending": "pending",
        "processing": "pending",
        "in_check": "pending",
        "finished": "paid",
        "approved": "paid",
        "paid": "paid",
        "dispute": "dispute",
        "canceled": "rejected",
        "cancelled": "rejected",
        "expired": "expired",
        "failed": "rejected",
        "rejected": "rejected",
    }

    def _endpoint(self, name: str, default_path: str) -> str:
        endpoints = self.config.get("endpoints") or {}
        configured = endpoints.get(name)
        if configured:
            if configured.startswith(("http://", "https://")):
                return configured
            return f"{self._base_url().rstrip('/')}/{configured.lstrip('/')}"
        return f"{self._base_url().rstrip('/')}/{default_path.lstrip('/')}"

    def _base_url(self) -> str:
        partner = getattr(self.partner_method, "partner", None)
        return (
            self.config.get("baseUrl")
            or self.config.get("base_url")
            or getattr(partner, "api_url", None)
            or self.partner_method.api_url
            or "https://pulsar.cash"
        )

    def _merchant_id(self) -> str:
        return str(self.config.get("merchantId") or self.config.get("merchant_id") or "")

    def _token(self) -> str:
        partner = getattr(self.partner_method, "partner", None)
        return str(self.config.get("token") or getattr(partner, "api_key", None) or self.partner_method.api_key or "")

    def _secret(self) -> str:
        partner = getattr(self.partner_method, "partner", None)
        return str(
            self.config.get("secretKey")
            or self.config.get("secret_key")
            or getattr(partner, "callback_secret", None)
            or self.partner_method.callback_secret
            or ""
        )

    def _signature(self, body: bytes) -> Optional[str]:
        secret = self._secret()
        if not secret:
            return None
        return hmac.new(secret.encode("utf-8"), body, hashlib.sha256).hexdigest()

    def _headers(self, body: bytes) -> Dict[str, str]:
        token = self._token()
        auth_scheme = str(self.config.get("auth_scheme") or "bearer").lower()
        if auth_scheme == "raw":
            authorization = token
        elif auth_scheme == "token":
            authorization = f"Token {token}"
        else:
            authorization = f"Bearer {token}"

        headers = {
            "Authorization": authorization,
            "Content-Type": "application/json",
            "Accept": "application/json",
        }

        signature = self._signature(body)
        if signature:
            headers["Signature"] = signature

        headers.update(self.config.get("headers") or {})
        return headers

    def _redact_headers(self, headers: Dict[str, Any]) -> Dict[str, Any]:
        redacted = dict(headers)
        for key in ("Authorization", "Signature"):
            if redacted.get(key):
                redacted[key] = mask_secret(str(redacted[key]), prefix=12, suffix=6)
        return redacted

    def _normalize_status(self, status: Optional[str]) -> Optional[str]:
        if not status:
            return None
        normalized = str(status).strip().lower()
        return self.STATUS_MAP.get(normalized, normalized)

    def _pick(self, data: Any, *keys: str):
        if not isinstance(data, dict):
            return None
        for key in keys:
            if key in data and data[key] not in (None, ""):
                return data[key]
        return None

    def create_payment(self, amount: Decimal, method: str, **kwargs) -> Dict[str, Any]:
        result = {
            "status": False,
            "external_id": None,
            "external_status": None,
            "bank_details": {},
            "error": "Unknown error",
        }

        endpoint = self._endpoint("create_payment", "/api/v2/payments")
        payment_id = str(kwargs.get("orderId") or kwargs.get("order_id") or uuid.uuid4())
        method_code = self.config.get("methodType") or method
        callback_uri = getattr(settings, "CALYPSO_PARTNER_CALLBACK_URI", DEFAULT_CALLBACK_URI)
        payload = {
            "merchantId": self._merchant_id(),
            "amount": str(amount),
            "currency": kwargs.get("currency") or self.partner_method.currency or "RUB",
            "method": method_code,
            "orderId": payment_id,
            "callbackUri": callback_uri,
            "payer": {
                "userId": kwargs.get("payer_user_id") or "",
                "userIp": kwargs.get("payer_user_ip") or "",
                "customerName": kwargs.get("payer_customer_name") or "",
                "phone": kwargs.get("payer_phone") or "",
                "email": kwargs.get("payer_email") or "",
                "fingerprint": kwargs.get("payer_fingerprint") or "",
                "type": kwargs.get("payer_type") or "",
                "payments": kwargs.get("payer_payments") or {},
                "senderBank": kwargs.get("sender_bank") or "all",
            },
        }
        success_uri = callback_uri
        fail_uri = callback_uri
        if success_uri:
            payload["successUri"] = success_uri
        if fail_uri:
            payload["failUri"] = fail_uri
        payload.update(self.config.get("payload_defaults") or {})

        body = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
        headers = self._headers(body)

        try:
            logger.info(
                "[partner_request] adapter=pulsar method=POST url=%s headers=%s payload=%s",
                endpoint,
                self._redact_headers(headers),
                redact_payload(payload),
            )
            started_at = time.monotonic()
            resp = requests.post(endpoint, data=body, headers=headers, timeout=15)
            elapsed_ms = round((time.monotonic() - started_at) * 1000, 2)

            try:
                resp_data = resp.json()
            except ValueError:
                resp_data = resp.text

            logger.info(
                "[partner_response] adapter=pulsar method=POST url=%s status_code=%s elapsed_ms=%s body=%s",
                endpoint,
                resp.status_code,
                elapsed_ms,
                redact_payload(resp_data),
            )

            if resp.status_code not in {200, 201}:
                result["error"] = self._extract_error(resp_data, f"HTTP Error {resp.status_code}")
                return result

            data = resp_data
            if isinstance(resp_data, dict):
                if isinstance(resp_data.get("result"), dict):
                    data = resp_data["result"]
                elif isinstance(resp_data.get("data"), dict):
                    data = resp_data["data"]
            if not isinstance(data, dict):
                result["error"] = "Pulsar returned non-object response"
                return result

            external_id = self._pick(data, "id", "uuid", "orderId", "order_id", "paymentId", "payment_id", "transactionId", "transaction_id") or payment_id
            external_status = self._normalize_status(self._pick(data, "status", "state")) or "pending"
            bank_details = self._pick(data, "invoice", "requisites", "requisite", "bank_details", "bankDetails", "details") or data

            result.update(
                {
                    "status": True,
                    "external_id": str(external_id),
                    "external_status": external_status,
                    "provider_rate": self._pick(data, "rate", "provider_rate", "exchange_rate", "course"),
                    "bank_details": bank_details if isinstance(bank_details, dict) else {"raw": bank_details},
                    "url": self._pick(resp_data, "url", "paymentUrl", "payment_url") or self._pick(data, "url", "paymentUrl", "payment_url") or "",
                    "error": "",
                }
            )
            return result
        except Exception as exc:
            logger.exception("[partner_error] adapter=pulsar stage=create_payment method=%s amount=%s error=%s", method, amount, exc)
            result["error"] = str(exc)
            return result

    def _extract_error(self, payload: Any, fallback: str) -> str:
        if isinstance(payload, dict):
            error = payload.get("error")
            if isinstance(error, dict):
                return str(error.get("details") or error.get("message") or fallback)
            if isinstance(error, str):
                return error
            for key in ("message", "detail"):
                if isinstance(payload.get(key), str):
                    return payload[key]
        return fallback

    def get_status(self, partner_transaction) -> str:
        return partner_transaction.external_status or "pending"

    def handle_webhook(self, request) -> Dict[str, Any]:
        raw_body = request.body
        result = {"is_valid": False, "external_id": None, "status": None}

        try:
            safe_body = redact_payload(json.loads(raw_body.decode("utf-8", errors="replace") or "{}"))
        except json.JSONDecodeError:
            safe_body = raw_body.decode("utf-8", errors="replace")

        logger.info(
            "[partner_webhook] adapter=pulsar received headers=%s body=%s",
            self._redact_headers(dict(request.headers)),
            safe_body,
        )

        secret = self._secret()
        if not secret:
            logger.warning("[partner_webhook] adapter=pulsar missing secret")
            return result

        signature_header = request.headers.get("Signature")
        if not signature_header:
            logger.warning("[partner_webhook] adapter=pulsar missing Signature header")
            return result

        expected_signature = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(signature_header, expected_signature):
            logger.warning("[partner_webhook] adapter=pulsar invalid signature")
            return result

        try:
            payload = json.loads(raw_body)
        except json.JSONDecodeError:
            logger.warning("[partner_webhook] adapter=pulsar invalid json body")
            return result

        data = payload
        if isinstance(payload, dict):
            if isinstance(payload.get("result"), dict):
                data = payload["result"]
            elif isinstance(payload.get("data"), dict):
                data = payload["data"]
            elif isinstance(payload.get("payment"), dict):
                data = payload["payment"]

        raw_status = self._pick(data, "state", "status") if isinstance(data, dict) else None
        external_id = self._pick(data, "id", "orderId", "order_id", "paymentId", "payment_id") if isinstance(data, dict) else None
        amount = self._pick(data, "amount", "init_amount") if isinstance(data, dict) else None
        provider_rate = self._pick(data, "rate", "provider_rate", "exchange_rate", "course") if isinstance(data, dict) else None

        result.update(
            {
                "is_valid": True,
                "external_id": external_id,
                "status": self._normalize_status(raw_status),
                "raw_status": raw_status,
                "amount": amount,
                "provider_rate": provider_rate,
            }
        )
        logger.info(
            "[partner_webhook] adapter=pulsar validated external_id=%s raw_status=%s normalized_status=%s amount=%s provider_rate=%s",
            external_id,
            raw_status,
            result["status"],
            amount,
            provider_rate,
        )
        return result

    def submit_appeal(
        self,
        partner_transaction,
        reason: str,
        amount: Optional[Decimal] = None,
        **kwargs,
    ) -> Dict[str, Any]:
        return {"status": False, "payload": None, "error": "Pulsar appeals are not implemented yet.", "http_status": None}
