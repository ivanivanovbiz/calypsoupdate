import logging

import requests
from rest_framework.exceptions import ValidationError

from apps.integration.models import MerchantPayout
from apps.integration.payouts import approve_merchant_payout, reject_merchant_payout
from apps.notifications.models import BotSettings

logger = logging.getLogger(__name__)


class FinanceTelegramService:
    @staticmethod
    def _token() -> str:
        return BotSettings.get_finance_token()

    @staticmethod
    def _api_url(method: str) -> str:
        return f"https://api.telegram.org/bot{FinanceTelegramService._token()}/{method}"

    @staticmethod
    def _request(method: str, payload: dict) -> dict | None:
        token = FinanceTelegramService._token()
        if not token:
            return None
        try:
            response = requests.post(
                FinanceTelegramService._api_url(method),
                json=payload,
                timeout=15,
            )
            if response.ok:
                return response.json()
            logger.warning("Finance Telegram %s failed: %s %s", method, response.status_code, response.text[:500])
            return None
        except Exception:
            logger.exception("Finance Telegram %s failed", method)
            return None

    @staticmethod
    def _pending_text(payout: MerchantPayout) -> str:
        return (
            f"Новый запрос на вывод средств от мерчанта {payout.merchant.name}\n"
            f"Сумма: {payout.amount}\n"
            f"Кошелек: {payout.wallet_address}"
        )

    @staticmethod
    def _processed_text(payout: MerchantPayout, action: str) -> str:
        title = "Вывод подтвержден" if action == "approved" else "Вывод отменен"
        amount = f"-{payout.amount}" if action == "approved" else str(payout.amount)
        return (
            f"{title} для платежа: {payout.payout_id}\n"
            f"Мерчант: {payout.merchant.name}\n"
            f"Сумма: {amount}\n"
            f"Кошелек: {payout.wallet_address}"
        )

    @staticmethod
    def notify_payout_created(payout: MerchantPayout):
        chat_id = BotSettings.get_finance_chat_id()
        if not FinanceTelegramService._token() or not chat_id:
            return

        payload = {
            "chat_id": chat_id,
            "text": FinanceTelegramService._pending_text(payout),
            "reply_markup": {
                "inline_keyboard": [[
                    {"text": "Подтвердить", "callback_data": f"payout:approve:{payout.payout_id}"},
                    {"text": "Отменить", "callback_data": f"payout:reject:{payout.payout_id}"},
                ]]
            },
        }
        data = FinanceTelegramService._request("sendMessage", payload)
        result = (data or {}).get("result") or {}
        message_id = result.get("message_id")
        if message_id:
            payout.finance_tg_chat_id = str(result.get("chat", {}).get("id") or chat_id)
            payout.finance_tg_message_id = message_id
            payout.save(update_fields=["finance_tg_chat_id", "finance_tg_message_id"])

    @staticmethod
    def edit_payout_message(payout: MerchantPayout):
        if not payout.finance_tg_chat_id or not payout.finance_tg_message_id:
            return
        if payout.status not in {"approved", "rejected"}:
            return
        FinanceTelegramService._request("editMessageText", {
            "chat_id": payout.finance_tg_chat_id,
            "message_id": payout.finance_tg_message_id,
            "text": FinanceTelegramService._processed_text(payout, payout.status),
        })

    @staticmethod
    def answer_callback(callback_id: str, text: str = ""):
        FinanceTelegramService._request("answerCallbackQuery", {
            "callback_query_id": callback_id,
            "text": text,
            "show_alert": False,
        })

    @staticmethod
    def handle_callback(call):
        data = getattr(call, "data", "") or ""
        parts = data.split(":")
        if len(parts) != 3 or parts[0] != "payout":
            return False

        action, payout_id = parts[1], parts[2]
        try:
            payout = MerchantPayout.objects.select_related("merchant").get(pk=payout_id)
            if action == "approve":
                payout = approve_merchant_payout(payout)
                FinanceTelegramService.edit_payout_message(payout)
                FinanceTelegramService.answer_callback(call.id, "Вывод подтвержден")
                return True
            if action == "reject":
                payout = reject_merchant_payout(payout, "Отклонено через Telegram")
                FinanceTelegramService.edit_payout_message(payout)
                FinanceTelegramService.answer_callback(call.id, "Вывод отменен")
                return True
        except MerchantPayout.DoesNotExist:
            FinanceTelegramService.answer_callback(call.id, "Заявка не найдена")
            return True
        except ValidationError as exc:
            detail = exc.detail if hasattr(exc, "detail") else str(exc)
            FinanceTelegramService.answer_callback(call.id, str(detail))
            return True
        except Exception:
            logger.exception("Finance payout callback failed data=%s", data)
            FinanceTelegramService.answer_callback(call.id, "Ошибка обработки")
            return True

        return False
