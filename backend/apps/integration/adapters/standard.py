import hashlib
import hmac
import json
import logging
import time
import uuid
from decimal import Decimal
from typing import Any, Dict, Optional

import requests

from apps.integration.logging_utils import mask_secret, redact_payload

from .base import BasePartnerAdapter


logger = logging.getLogger(__name__)


class StandardAdapter(BasePartnerAdapter):
    """
    Compatibility adapter for the legacy RocketPay/Calypso partner API.
    """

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

    def _redact_headers(self, headers: Dict[str, Any]) -> Dict[str, Any]:
        redacted = dict(headers)
        if redacted.get("Authorization"):
            redacted["Authorization"] = self._mask_authorization(str(redacted["Authorization"]))
        if redacted.get("X-Signature"):
            redacted["X-Signature"] = self._mask_secret(str(redacted["X-Signature"]))
        return redacted

    def _mask_secret(self, value: str, prefix: int = 10, suffix: int = 6) -> str:
        return mask_secret(value, prefix=prefix, suffix=suffix)

    def _mask_authorization(self, value: str) -> str:
        if value.startswith("Bearer "):
            token = value[len("Bearer "):]
            return f"Bearer {self._mask_secret(token, prefix=12, suffix=6)}"
        return self._mask_secret(value, prefix=12, suffix=6)

    def _extract_error_message(self, payload: Any, fallback: str) -> str:
        if isinstance(payload, dict):
            for key in ("error", "message", "detail"):
                value = payload.get(key)
                if isinstance(value, str) and value:
                    return value
        return fallback

    def _normalize_status(self, status: Optional[str]) -> Optional[str]:
        if not status:
            return None
        normalized = str(status).strip().lower()
        return self.STATUS_MAP.get(normalized, normalized)

    def create_payment(self, amount: Decimal, method: str, **kwargs) -> Dict[str, Any]:
        result = {
            "status": False,
            "external_id": None,
            "bank_details": {},
            "error": "Unknown error",
        }

        sender_bank = kwargs.get("sender_bank", "all")
        currency = kwargs.get("currency", "all")
        merchant_name = kwargs.get("merchant_name", "")

        if not self.partner_method.api_url:
            result["error"] = "api_url is not configured."
            return result

        headers = {
            "Authorization": f"Bearer {self.partner_method.api_key or ''}",
            "Content-Type": "application/json",
        }
        params = {
            "sum": str(amount),
            "method": method,
            "senderBank": sender_bank,
            "currency": currency,
            "client_merchant_name": merchant_name,
        }
        req_url = self.partner_method.api_url.rstrip("/") + "/api/v1/bank-details/external"

        try:
            logger.info(
                "[partner_request] adapter=standard method=GET url=%s headers=%s params=%s",
                req_url,
                self._redact_headers(headers),
                redact_payload(params),
            )
            started_at = time.monotonic()
            resp = requests.get(req_url, headers=headers, params=params, timeout=12)
            elapsed_ms = round((time.monotonic() - started_at) * 1000, 2)

            try:
                resp_data = resp.json()
            except ValueError:
                resp_data = resp.text

            logger.info(
                "[partner_response] adapter=standard method=GET url=%s status_code=%s elapsed_ms=%s body=%s",
                req_url,
                resp.status_code,
                elapsed_ms,
                redact_payload(resp_data),
            )

            if resp.status_code == 200 and isinstance(resp_data, dict):
                if resp_data.get("status"):
                    partner_result = resp_data.get("result", {})
                    pr_info = partner_result.get("payment_request", {})
                    external_id = pr_info.get("id", str(uuid.uuid4()))

                    result["status"] = True
                    result["external_id"] = external_id
                    result["bank_details"] = partner_result
                    return result
                result["error"] = resp_data.get("error", "Partner returned status=false")
            else:
                result["error"] = f"HTTP Error {resp.status_code}"
        except Exception as exc:
            logger.exception(
                "[partner_error] adapter=standard stage=create_payment method=%s amount=%s error=%s",
                method,
                amount,
                exc,
            )
            result["error"] = str(exc)

        return result

    def get_status(self, partner_transaction) -> str:
        return "pending"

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

        if not self.partner_method.api_url:
            result["error"] = "api_url is not configured."
            return result

        headers = {
            "Authorization": f"Bearer {self.partner_method.api_key or ''}",
            "Content-Type": "application/json",
        }
        endpoints = self.config.get("endpoints", {})
        configured_endpoint = endpoints.get("submit_appeal") or endpoints.get("create_appeal")
        if configured_endpoint:
            if configured_endpoint.startswith(("http://", "https://")):
                req_url = configured_endpoint
            else:
                req_url = f"{self.partner_method.api_url.rstrip('/')}/{configured_endpoint.lstrip('/')}"
        else:
            req_url = self.partner_method.api_url.rstrip("/") + "/api/v1/appeals/submit/"

        payload = {
            "payment_request": partner_transaction.external_payment_id,
            "reason": reason,
        }
        if amount is not None:
            payload["amount"] = str(amount)
        payload.update(kwargs.get("extra_payload") or {})

        try:
            logger.info(
                "[partner_request] adapter=standard method=POST url=%s headers=%s payload=%s",
                req_url,
                self._redact_headers(headers),
                redact_payload(payload),
            )
            started_at = time.monotonic()
            resp = requests.post(req_url, json=payload, headers=headers, timeout=12)
            elapsed_ms = round((time.monotonic() - started_at) * 1000, 2)

            try:
                resp_data = resp.json()
            except ValueError:
                resp_data = resp.text

            logger.info(
                "[partner_response] adapter=standard method=POST url=%s status_code=%s elapsed_ms=%s body=%s",
                req_url,
                resp.status_code,
                elapsed_ms,
                redact_payload(resp_data),
            )

            result["http_status"] = resp.status_code
            result["payload"] = resp_data
            if resp.status_code in {200, 201} and not (
                isinstance(resp_data, dict) and resp_data.get("status") is False
            ):
                result["status"] = True
                result["error"] = ""
                return result

            result["error"] = self._extract_error_message(
                resp_data,
                f"HTTP Error {resp.status_code}",
            )
        except Exception as exc:
            logger.exception(
                "[partner_error] adapter=standard stage=submit_appeal external_id=%s error=%s",
                partner_transaction.external_payment_id,
                exc,
            )
            result["error"] = str(exc)

        return result

    def handle_webhook(self, request) -> Dict[str, Any]:
        raw_body = request.body
        result = {"is_valid": False, "external_id": None, "status": None}
        raw_body_text = raw_body.decode("utf-8", errors="replace")
        try:
            safe_body = redact_payload(json.loads(raw_body_text or "{}"))
        except json.JSONDecodeError:
            safe_body = raw_body_text

        logger.info(
            "[partner_webhook] adapter=standard received headers=%s body=%s",
            {"X-Signature": self._mask_secret(request.headers.get("X-Signature")) if request.headers.get("X-Signature") else None},
            safe_body,
        )

        try:
            payload = json.loads(raw_body)
        except json.JSONDecodeError:
            logger.warning("[partner_webhook] adapter=standard invalid json body")
            return result

        external_id = payload.get("payment_id")
        raw_status = payload.get("status")
        status = self._normalize_status(raw_status)
        result["external_id"] = external_id
        result["status"] = status

        secret = self.partner_method.callback_secret
        if secret:
            signature = request.headers.get("X-Signature")
            if not signature:
                logger.warning("[partner_webhook] adapter=standard missing X-Signature header")
                return result

            expected_signature = hmac.new(
                secret.encode("utf-8"),
                raw_body,
                hashlib.sha256,
            ).hexdigest()

            if not hmac.compare_digest(signature, expected_signature):
                logger.warning("[partner_webhook] adapter=standard invalid signature")
                return result

        result["is_valid"] = True
        logger.info(
            "[partner_webhook] adapter=standard validated external_id=%s raw_status=%s normalized_status=%s",
            external_id,
            raw_status,
            status,
        )
        return result
