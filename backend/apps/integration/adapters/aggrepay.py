import hashlib
import hmac
import json
import logging
import time
import uuid
from decimal import Decimal
from typing import Any, Dict, Optional

import requests

from apps.integration.logging_utils import mask_card, mask_secret, redact_payload

from .base import BasePartnerAdapter


logger = logging.getLogger(__name__)
DEFAULT_CALLBACK_URI = "https://calypso.gold/api/v1/partners/webhook/"
DEFAULT_SUCCESS_URI = DEFAULT_CALLBACK_URI
DEFAULT_FAIL_URI = DEFAULT_CALLBACK_URI


class AggrepayAdapter(BasePartnerAdapter):
    """
    Supports two flows:
    - legacy create-payment flow (`/api/v1/payment/create`)
    - v2 payments flow (`/api/v2/payments`)
    """

    STATUS_MAP = {
        "created": "pending",
        "pending": "pending",
        "in_check": "pending",
        "finished": "paid",
        "paid": "paid",
        "dispute": "dispute",
        "canceled": "rejected",
        "cancelled": "rejected",
        "expired": "expired",
        "failed": "rejected",
        "rejected": "rejected",
    }

    def _json_body(self, data: dict) -> str:
        return json.dumps(data, separators=(",", ":"))

    def _signature(self, body: str, secret: str) -> str:
        return hmac.new(secret.encode("utf8"), body.encode("utf8"), hashlib.sha256).hexdigest()

    def _redact_headers(self, headers: Dict[str, Any]) -> Dict[str, Any]:
        redacted = dict(headers)
        if redacted.get("Authorization"):
            redacted["Authorization"] = self._mask_authorization(str(redacted["Authorization"]))
        if redacted.get("Signature"):
            redacted["Signature"] = self._mask_secret(str(redacted["Signature"]))
        return redacted

    def _redact_payload(self, payload: Any) -> Any:
        return redact_payload(payload)

    def _mask_card(self, number: Optional[str]) -> Optional[str]:
        if not number:
            return number
        return mask_card(number)

    def _mask_secret(self, value: Optional[str], prefix: int = 10, suffix: int = 6) -> Optional[str]:
        return mask_secret(value, prefix=prefix, suffix=suffix)

    def _mask_authorization(self, value: str) -> str:
        if value.startswith("Bearer "):
            token = value[len("Bearer "):]
            return f"Bearer {self._mask_secret(token, prefix=12, suffix=6)}"
        return self._mask_secret(value, prefix=12, suffix=6)

    def _headers(self, body: str) -> Dict[str, str]:
        return {
            "Content-Type": "application/json",
            "Signature": self._signature(body, self.partner_method.callback_secret),
            "Authorization": f"Bearer {self.partner_method.api_key}",
        }

    def _resolve_endpoint(self, configured: Optional[str], default_path: str) -> str:
        if configured:
            if configured.startswith("http://") or configured.startswith("https://"):
                return configured
            if not self.partner_method.api_url:
                return configured
            return f"{self.partner_method.api_url.rstrip('/')}/{configured.lstrip('/')}"
        if not self.partner_method.api_url:
            return ""
        return f"{self.partner_method.api_url.rstrip('/')}{default_path}"

    def _extract_error_message(self, payload: Any, fallback: str) -> str:
        if isinstance(payload, dict):
            error = payload.get("error")
            if isinstance(error, dict):
                return error.get("message") or error.get("details") or fallback
            if isinstance(error, str):
                return error
            message = payload.get("message")
            if isinstance(message, str) and message:
                return message
        return fallback

    def _extract_result_block(self, payload: Any) -> Dict[str, Any]:
        if not isinstance(payload, dict):
            return {}
        for key in ("result", "data"):
            value = payload.get(key)
            if isinstance(value, dict):
                return value
        return payload

    def _extract_external_id(self, payload: Any, fallback: Optional[str] = None) -> Optional[str]:
        if isinstance(payload, dict):
            for key in ("id", "orderId", "order_id", "paymentId", "payment_id"):
                value = payload.get(key)
                if value:
                    return str(value)
            for nested_key in ("result", "data", "payment", "order"):
                nested = payload.get(nested_key)
                extracted = self._extract_external_id(nested)
                if extracted:
                    return extracted
        return fallback

    def _extract_status(self, payload: Any) -> Optional[str]:
        if isinstance(payload, dict):
            for key in ("state", "status"):
                value = payload.get(key)
                if isinstance(value, str) and value:
                    return value
            for nested_key in ("result", "data", "payment", "order"):
                extracted = self._extract_status(payload.get(nested_key))
                if extracted:
                    return extracted
            if payload.get("status") is False:
                return "rejected"
        return None

    def _normalize_status(self, status: Optional[str]) -> Optional[str]:
        if not status:
            return None
        normalized = str(status).strip().lower()
        return self.STATUS_MAP.get(normalized, normalized)

    def _resolve_redirect_uris(self, kwargs: Dict[str, Any]) -> Dict[str, str]:
        callback_uri = kwargs.get("callbackUri", self.config.get("callbackUri") or DEFAULT_CALLBACK_URI)
        success_uri = kwargs.get("successUri", self.config.get("successUri") or callback_uri or DEFAULT_SUCCESS_URI)
        fail_uri = kwargs.get("failUri", self.config.get("failUri") or callback_uri or DEFAULT_FAIL_URI)
        return {
            "callbackUri": callback_uri,
            "successUri": success_uri,
            "failUri": fail_uri,
        }

    def _build_payer(self, kwargs: Dict[str, Any]) -> Dict[str, Any]:
        payer = {}
        fingerprint = kwargs.get("payer_fingerprint", "rp_auto_gen_fprint")
        if fingerprint:
            payer["fingerprint"] = fingerprint
        optional_map = {
            "userId": kwargs.get("payer_user_id"),
            "userIp": kwargs.get("payer_user_ip"),
            "customerName": kwargs.get("payer_customer_name"),
            "phone": kwargs.get("payer_phone"),
            "email": kwargs.get("payer_email"),
            "type": kwargs.get("payer_type"),
        }
        for key, value in optional_map.items():
            if value:
                payer[key] = value

        payments = kwargs.get("payer_payments")
        if isinstance(payments, dict):
            normalized_payments = {}
            for key in ("successful", "expired"):
                value = payments.get(key)
                if value is None:
                    continue
                try:
                    normalized_payments[key] = int(value)
                except (TypeError, ValueError):
                    continue
            if normalized_payments:
                payer["payments"] = normalized_payments

        sender_bank = kwargs.get("sender_bank")
        if sender_bank and sender_bank != "all":
            payer["senderBank"] = sender_bank
        return payer

    def _request_json(self, method: str, url: str, payload: Optional[dict] = None) -> Dict[str, Any]:
        if not url:
            raise ValueError("Partner API URL is not configured.")

        payload = payload or {}
        body = self._json_body(payload)
        headers = self._headers(body)
        safe_payload = self._redact_payload(payload or {})
        safe_headers = self._redact_headers(headers)
        started_at = time.monotonic()

        logger.info(
            "[partner_request] adapter=aggrepay method=%s url=%s headers=%s payload=%s",
            method,
            url,
            safe_headers,
            safe_payload,
        )

        response = requests.request(method, url, headers=headers, data=body.encode("utf8"), timeout=20)
        elapsed_ms = round((time.monotonic() - started_at) * 1000, 2)

        try:
            data = response.json()
        except ValueError:
            data = {"status": False, "error": response.text or f"HTTP {response.status_code}"}

        logger.info(
            "[partner_response] adapter=aggrepay method=%s url=%s status_code=%s elapsed_ms=%s body=%s",
            method,
            url,
            response.status_code,
            elapsed_ms,
            self._redact_payload(data),
        )

        return {
            "http_status": response.status_code,
            "payload": data,
        }

    def _is_error_response(self, http_status: int, payload: Any) -> bool:
        if http_status >= 400:
            return True
        if isinstance(payload, dict) and payload.get("status") is False:
            return True
        return False

    def _build_appeal_payload(
        self,
        partner_transaction,
        reason: str,
        amount: Optional[Decimal] = None,
        **kwargs,
    ) -> Dict[str, Any]:
        payload = {
            "payment_request": partner_transaction.external_payment_id,
            "reason": reason,
        }
        if amount is not None:
            payload["amount"] = float(amount)

        payment_request = getattr(partner_transaction, "payment_request", None)
        if payment_request:
            payload.setdefault("currency", getattr(payment_request, "currency", None) or "RUB")
            payload.setdefault("rocketpay_id", str(payment_request.payment_id))

        extra_payload = kwargs.get("extra_payload") or {}
        if isinstance(extra_payload, dict):
            payload.update(extra_payload)

        aliases = self.config.get("appeal_payload_aliases") or {}
        if isinstance(aliases, dict):
            alias_mapped = {}
            for source_key, value in payload.items():
                alias_mapped[aliases.get(source_key, source_key)] = value
            payload = alias_mapped

        return {key: value for key, value in payload.items() if value not in (None, "")}

    def _create_payment_legacy(self, amount: Decimal, method: str, **kwargs) -> Dict[str, Any]:
        result = {
            "status": False,
            "external_id": None,
            "external_status": "pending",
            "bank_details": {},
            "url": "",
            "error": "Unknown error",
        }

        endpoints = self.config.get("endpoints", {})
        create_url = self._resolve_endpoint(endpoints.get("create_payment"), "/api/v1/payment/create")
        order_id = str(uuid.uuid4())
        redirect_uris = self._resolve_redirect_uris(kwargs)
        payload = {
            "orderId": order_id,
            "merchantId": self.config.get("merchantId", ""),
            "amount": float(amount),
            "method": method,
            "currency": kwargs.get("currency", "RUB"),
            **redirect_uris,
            "payer": self._build_payer(kwargs),
        }

        response = self._request_json("POST", create_url, payload)
        resp_data = response["payload"]
        if self._is_error_response(response["http_status"], resp_data):
            result["error"] = self._extract_error_message(resp_data, "Aggrepay payment creation failed")
            return result

        result["status"] = True
        result["external_id"] = self._extract_external_id(resp_data, order_id)
        result["external_status"] = self._normalize_status(resp_data.get("state") or resp_data.get("status")) or "pending"
        result["bank_details"] = self._extract_result_block(resp_data)
        result["url"] = resp_data.get("url", "")
        return result

    def _build_v2_payment_payload(self, amount: Decimal, method: str, **kwargs) -> Dict[str, Any]:
        redirect_uris = self._resolve_redirect_uris(kwargs)
        payload = {
            "orderId": str(uuid.uuid4()),
            "merchantId": self.config.get("merchantId", ""),
            "amount": float(amount),
            "method": method,
            "currency": kwargs.get("currency", "RUB"),
            **redirect_uris,
            "payer": self._build_payer(kwargs),
        }
        if kwargs.get("merchant_name"):
            payload["merchantName"] = kwargs["merchant_name"]
        return payload

    def _create_payment_v2(self, amount: Decimal, method: str, **kwargs) -> Dict[str, Any]:
        result = {
            "status": False,
            "external_id": None,
            "external_status": "pending",
            "bank_details": {},
            "url": "",
            "error": "Unknown error",
        }

        endpoints = self.config.get("endpoints", {})
        create_payment_url = self._resolve_endpoint(
            endpoints.get("create_payment") or endpoints.get("create_invoice"),
            "/api/v2/payments",
        )
        if not create_payment_url:
            result["error"] = "Create payment endpoint is not configured."
            return result

        payment_payload = self._build_v2_payment_payload(amount, method, **kwargs)
        payment_response = self._request_json("POST", create_payment_url, payment_payload)
        payment_data = payment_response["payload"]
        if self._is_error_response(payment_response["http_status"], payment_data):
            result["error"] = self._extract_error_message(payment_data, "Partner payment creation failed")
            return result

        partner_result = self._extract_result_block(payment_data)
        raw_status = partner_result.get("state") or partner_result.get("status") or payment_data.get("state")

        result["status"] = True
        result["external_id"] = self._extract_external_id(partner_result, payment_payload["orderId"])
        result["external_status"] = self._normalize_status(raw_status) or "pending"
        result["bank_details"] = partner_result
        result["url"] = payment_data.get("url", "")
        return result

    def create_payment(self, amount: Decimal, method: str, **kwargs) -> Dict[str, Any]:
        if not self.partner_method.api_key:
            return {
                "status": False,
                "external_id": None,
                "external_status": "pending",
                "bank_details": {},
                "url": "",
                "error": "api_key is not configured.",
            }

        if not self.partner_method.callback_secret:
            return {
                "status": False,
                "external_id": None,
                "external_status": "pending",
                "bank_details": {},
                "url": "",
                "error": "callback_secret is not configured.",
            }

        flow = str(self.config.get("flow", "")).strip().lower()
        try:
            if flow in {"v2", "v2_orders", "orders", "orders_v2"}:
                return self._create_payment_v2(amount, method, **kwargs)
            return self._create_payment_legacy(amount, method, **kwargs)
        except Exception as exc:
            logger.exception(
                "[partner_error] adapter=aggrepay stage=create_payment flow=%s method=%s amount=%s error=%s",
                flow or "legacy",
                method,
                amount,
                exc,
            )
            return {
                "status": False,
                "external_id": None,
                "external_status": "pending",
                "bank_details": {},
                "url": "",
                "error": str(exc),
            }

    def submit_appeal(
        self,
        partner_transaction,
        reason: str,
        amount: Optional[Decimal] = None,
        **kwargs,
    ) -> Dict[str, Any]:
        result = {
            "status": False,
            "payload": None,
            "error": "Unknown error",
            "http_status": None,
        }

        if not self.partner_method.api_key:
            result["error"] = "api_key is not configured."
            return result

        if not self.partner_method.callback_secret:
            result["error"] = "callback_secret is not configured."
            return result

        endpoints = self.config.get("endpoints", {})
        appeal_url = self._resolve_endpoint(
            endpoints.get("submit_appeal") or endpoints.get("create_appeal"),
            "/api/v1/appeals/submit/",
        )
        if not appeal_url:
            result["error"] = "Submit appeal endpoint is not configured."
            return result

        try:
            payload = self._build_appeal_payload(
                partner_transaction=partner_transaction,
                reason=reason,
                amount=amount,
                **kwargs,
            )
            response = self._request_json("POST", appeal_url, payload)
            resp_data = response["payload"]

            result["http_status"] = response["http_status"]
            result["payload"] = resp_data
            if self._is_error_response(response["http_status"], resp_data):
                result["error"] = self._extract_error_message(resp_data, "Aggrepay appeal submission failed")
                return result

            result["status"] = True
            result["error"] = ""
            return result
        except Exception as exc:
            logger.exception(
                "[partner_error] adapter=aggrepay stage=submit_appeal external_id=%s error=%s",
                partner_transaction.external_payment_id,
                exc,
            )
            result["error"] = str(exc)
            return result

    def get_status(self, partner_transaction) -> str:
        return self._normalize_status(partner_transaction.external_status) or "pending"

    def handle_webhook(self, request) -> Dict[str, Any]:
        raw_body = request.body
        result = {"is_valid": False, "external_id": None, "status": None}
        raw_body_text = raw_body.decode("utf-8", errors="replace")
        try:
            safe_body = self._redact_payload(json.loads(raw_body_text or "{}"))
        except json.JSONDecodeError:
            safe_body = raw_body_text

        logger.info(
            "[partner_webhook] adapter=aggrepay received headers=%s body=%s",
            self._redact_headers(dict(request.headers)),
            safe_body,
        )

        secret = self.partner_method.callback_secret
        if not secret:
            logger.warning("[partner_webhook] adapter=aggrepay missing callback_secret")
            return result

        signature_header = request.headers.get("Signature")
        if not signature_header:
            logger.warning("[partner_webhook] adapter=aggrepay missing Signature header")
            return result

        expected_signature = hmac.new(
            secret.encode("utf-8"),
            raw_body,
            hashlib.sha256,
        ).hexdigest()

        if not hmac.compare_digest(signature_header, expected_signature):
            logger.warning("[partner_webhook] adapter=aggrepay invalid signature")
            return result

        try:
            payload = json.loads(raw_body)
        except json.JSONDecodeError:
            logger.warning("[partner_webhook] adapter=aggrepay invalid json body")
            return result

        raw_status = self._extract_status(payload)
        result["external_id"] = self._extract_external_id(payload)
        result["status"] = self._normalize_status(raw_status)
        result["raw_status"] = raw_status
        result["amount"] = payload.get("amount")
        result["is_valid"] = True
        logger.info(
            "[partner_webhook] adapter=aggrepay validated external_id=%s raw_status=%s normalized_status=%s",
            result["external_id"],
            raw_status,
            result["status"],
        )
        return result
