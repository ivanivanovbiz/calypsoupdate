import html
import json, requests
import logging
import mimetypes
import uuid
import re
from decimal import Decimal, InvalidOperation, ROUND_DOWN
from pathlib import Path
from urllib.parse import quote
from django.conf import settings
from django.http import HttpRequest
from django.db import transaction
from django.utils import timezone
from telebot.types import Update
from .gateway import BotFactory, TelegramGateway
from .repository import TokenRepository

logger = logging.getLogger(__name__)

WEBHOOK_URL = getattr(settings, "TELEGRAM_WEBHOOK_URL", "")
WEBHOOK_SECRET = getattr(settings, "TELEGRAM_WEBHOOK_SECRET", "")
UUID_RE = re.compile(r"\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b")
ORDER_ID_RE = re.compile(r"(?<![A-Za-z0-9_-])[A-Za-z0-9][A-Za-z0-9_-]{3,127}(?![A-Za-z0-9_-])")

class WebhookManager:
    @staticmethod
    def apply_webhook():
        token = TokenRepository.get_token()
        if not token or not WEBHOOK_URL:
            return
        payload = {"url": WEBHOOK_URL}
        if WEBHOOK_SECRET:
            payload["secret_token"] = WEBHOOK_SECRET
        try:
            requests.post(f"https://api.telegram.org/bot{token}/setWebhook",
                          json=payload, timeout=10)
        except Exception:
            pass

    @staticmethod
    def apply_finance_webhook():
        token = TokenRepository.get_finance_token()
        if not token or not WEBHOOK_URL:
            return
        payload = {"url": WEBHOOK_URL}
        if WEBHOOK_SECRET:
            payload["secret_token"] = WEBHOOK_SECRET
        try:
            requests.post(f"https://api.telegram.org/bot{token}/setWebhook",
                          json=payload, timeout=10)
        except Exception:
            pass

class UpdateParser:
    @staticmethod
    def parse_request(request: HttpRequest) -> Update | None:
        try:
            return Update.de_json(json.loads(request.body.decode("utf-8")))
        except Exception:
            return None

    @staticmethod
    def check_secret(request: HttpRequest) -> bool:
        if not WEBHOOK_SECRET:
            return True
        hdr = request.META.get("HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN")
        return hdr == WEBHOOK_SECRET

class StartCommandService:
    @staticmethod
    def handle(update: Update, UserModel):
        if not update.message or not update.message.text:
            return
        txt = update.message.text
        if not txt.startswith("/start "):
            return
        telegram_id = update.message.from_user.id
        user_id = txt.split("/start ", 1)[1].strip()
        try:
            user = UserModel.objects.get(id=user_id)
            user.telegram_id = telegram_id
            user.save(update_fields=["telegram_id"])
            TelegramGateway.send_message(telegram_id, "Уведомления через Telegram подключены.")
        except UserModel.DoesNotExist:
            TelegramGateway.send_message(telegram_id, "Пользователь не найден.")


class TelegramDisputeService:
    @staticmethod
    def _message_from_update(update: Update):
        return (
            getattr(update, "message", None)
            or getattr(update, "edited_message", None)
            or getattr(update, "channel_post", None)
        )

    @staticmethod
    def _message_text(message) -> str:
        parts = [
            getattr(message, "text", None),
            getattr(message, "caption", None),
        ]
        reply = getattr(message, "reply_to_message", None)
        if reply:
            parts.extend([getattr(reply, "text", None), getattr(reply, "caption", None)])
        return "\n".join(str(part).strip() for part in parts if str(part or "").strip())

    @staticmethod
    def _has_dispute_attachment(message) -> bool:
        return any(
            bool(getattr(message, attr, None))
            for attr in ("photo", "document", "video", "animation")
        )

    @staticmethod
    def _extract_candidates(text: str) -> tuple[list[str], list[str]]:
        uuids = UUID_RE.findall(text or "")
        order_ids = [
            token.strip(".,:;()[]{}<>")
            for token in ORDER_ID_RE.findall(text or "")
            if token.lower() not in {"provider_id", "method", "status", "success", "created"}
        ]
        return uuids, order_ids

    @staticmethod
    def _find_payment(merchant, text: str):
        from apps.integration.models import PaymentRequest

        uuids, order_ids = TelegramDisputeService._extract_candidates(text)

        for value in uuids:
            payment = (
                PaymentRequest.objects
                .select_related("merchant", "partner_transaction__partner_method__partner")
                .filter(merchant=merchant, payment_id=value)
                .first()
            )
            if payment:
                return payment, "payment_id", value

        for value in order_ids[:20]:
            payment = (
                PaymentRequest.objects
                .select_related("merchant", "partner_transaction__partner_method__partner")
                .filter(merchant=merchant, merchant_order_id=value)
                .first()
            )
            if payment:
                return payment, "merchant_order_id", value

        return None, None, None

    @staticmethod
    def _deep_get(data, *path):
        current = data
        for key in path:
            if not isinstance(current, dict):
                return None
            current = current.get(key)
            if current in (None, ""):
                return None
        return current

    @staticmethod
    def _pick_first(data, *paths):
        for path in paths:
            value = TelegramDisputeService._deep_get(data, *path)
            if value not in (None, ""):
                return value
        return None

    @staticmethod
    def _payment_bank(payment, partner_tx) -> str:
        details = getattr(partner_tx, "external_bank_details", None) or {}
        bank = TelegramDisputeService._pick_first(
            details,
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
        if bank:
            return str(bank)
        local_details = getattr(payment, "bank_details", None)
        return str(getattr(local_details, "bank_name", "") or "—")

    @staticmethod
    def _payment_requisite(payment, partner_tx) -> str:
        details = getattr(partner_tx, "external_bank_details", None) or {}
        requisite = TelegramDisputeService._pick_first(
            details,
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
        if requisite:
            return str(requisite)
        local_details = getattr(payment, "bank_details", None)
        if not local_details:
            return "—"
        return str(
            getattr(local_details, "card_number", None)
            or getattr(local_details, "phone_sbp", None)
            or getattr(local_details, "account_number", None)
            or "—"
        )

    @staticmethod
    def _format_dt(value) -> str:
        if not value:
            return "—"
        return timezone.localtime(value).strftime("%Y.%m.%d %H:%M:%S")

    @staticmethod
    def _code(value) -> str:
        return f"<code>{html.escape(str(value or '—'))}</code>"

    @staticmethod
    def _attachment_meta(message) -> tuple[str | None, str, str]:
        photos = getattr(message, "photo", None) or []
        if photos:
            return photos[-1].file_id, "jpg", "photo"

        document = getattr(message, "document", None)
        if document:
            file_name = str(getattr(document, "file_name", "") or "")
            suffix = Path(file_name).suffix.lstrip(".").lower()
            if not suffix:
                suffix = (mimetypes.guess_extension(getattr(document, "mime_type", "") or "") or ".bin").lstrip(".")
            kind = "photo" if str(getattr(document, "mime_type", "") or "").startswith("image/") else "document"
            return document.file_id, suffix or "bin", kind

        video = getattr(message, "video", None)
        if video:
            return video.file_id, "mp4", "document"

        animation = getattr(message, "animation", None)
        if animation:
            return animation.file_id, "mp4", "document"

        return None, "bin", "document"

    @staticmethod
    def _prepare_attachment(message, payment_id) -> dict | None:
        file_id, ext, kind = TelegramDisputeService._attachment_meta(message)
        if not file_id:
            return None

        content = TelegramGateway.download_file(file_id)
        if not content:
            return None

        ext = re.sub(r"[^a-zA-Z0-9]+", "", ext or "bin")[:12] or "bin"
        today = timezone.localtime().strftime("%Y/%m/%d")
        filename = f"{payment_id}-{uuid.uuid4().hex[:10]}.{ext}"
        relative_path = Path("telegram_disputes") / today / filename
        absolute_path = Path(settings.MEDIA_ROOT) / relative_path
        absolute_path.parent.mkdir(parents=True, exist_ok=True)
        absolute_path.write_bytes(content)

        media_url = str(getattr(settings, "MEDIA_URL", "/media/"))
        public_base = str(getattr(settings, "CALYPSO_PUBLIC_BASE_URL", "https://calypso.gold")).rstrip("/")
        quoted_path = quote(str(relative_path).replace("\\", "/"))
        return {
            "content": content,
            "filename": filename,
            "kind": kind,
            "url": f"{public_base}{media_url.rstrip('/')}/{quoted_path}",
        }

    @staticmethod
    def handle(update: Update) -> bool:
        from apps.integration.models import Appeal, Merchant, PartnerTransaction
        from apps.integration.statuses import is_success_status

        message = TelegramDisputeService._message_from_update(update)
        if not message or not getattr(message, "chat", None):
            return False

        chat_id = str(message.chat.id)
        merchant = Merchant.objects.filter(dispute_telegram_chat_id=chat_id).first()
        if not merchant:
            return False

        TelegramGateway.set_reaction(chat_id, message.message_id, "👀")
        if not TelegramDisputeService._has_dispute_attachment(message):
            TelegramGateway.send_message(
                chat_id,
                "Спор считан, но не создан: приложите фото или файл с подтверждением.",
                reply_to_message_id=message.message_id,
            )
            return True

        text = TelegramDisputeService._message_text(message)
        payment, lookup_kind, lookup_value = TelegramDisputeService._find_payment(merchant, text)

        if not payment:
            TelegramGateway.send_message(
                chat_id,
                "Спор считан, но заявка не найдена. Укажите ID транзакции мерча или ID Calypso.",
                reply_to_message_id=message.message_id,
            )
            return True

        dispute_notice = ""
        with transaction.atomic():
            payment = (
                payment.__class__.objects
                .select_for_update()
                .select_related("merchant", "partner_transaction__partner_method__partner")
                .get(pk=payment.pk)
            )
            if is_success_status(payment.status):
                dispute_notice = "Данная заявка уже успешна"

            partner_tx = (
                PartnerTransaction.objects
                .select_related("partner_method__partner")
                .filter(payment_request=payment)
                .first()
            )
            if not dispute_notice and not payment.bank_details_id and not partner_tx:
                dispute_notice = "Спор считан, но не создан: по заявке не выдан реквизит."

            appeal_qs = (
                Appeal.objects
                .filter(payment_request=payment)
                .order_by("-created_at")
            )
            active_appeal = (
                appeal_qs
                .exclude(status__in=["resolved", "rejected"])
                .first()
            )
            existing_appeal = active_appeal or appeal_qs.first()
            is_payment_in_dispute = str(payment.status or "").lower() == "dispute"
            if not dispute_notice and is_payment_in_dispute and active_appeal:
                dispute_notice = "Спор считан, но не создан: данная заявка уже в споре."

            if not dispute_notice:
                if not is_payment_in_dispute:
                    payment.status = "dispute"
                    payment.save(update_fields=["status"])
                if existing_appeal:
                    appeal = existing_appeal
                    appeal.status = "received"
                    appeal.reason = text or appeal.reason or "Telegram dispute"
                    appeal.save(update_fields=["status", "reason"])
                else:
                    appeal = Appeal.objects.create(
                        payment_request=payment,
                        reason=text or "Telegram dispute",
                        status="received",
                    )

        if dispute_notice:
            TelegramGateway.send_message(
                chat_id,
                dispute_notice,
                reply_to_message_id=message.message_id,
            )
            return True
        provider = getattr(getattr(partner_tx, "partner_method", None), "partner", None)
        provider_chat_id = str(getattr(provider, "dispute_telegram_chat_id", "") or "").strip()

        provider_payment_id = getattr(partner_tx, "external_payment_id", "") or "—"
        merchant_notice = (
            "Аппеляция на платеж создана\n"
            f"{TelegramDisputeService._code(payment.payment_id)}\n"
            f"{TelegramDisputeService._code(provider_payment_id)}"
        )
        TelegramGateway.send_message(
            chat_id,
            merchant_notice,
            reply_to_message_id=message.message_id,
            parse_mode="HTML",
        )

        if provider_chat_id:
            bank_name = TelegramDisputeService._payment_bank(payment, partner_tx)
            requisite = TelegramDisputeService._payment_requisite(payment, partner_tx)
            attachment = TelegramDisputeService._prepare_attachment(message, payment.payment_id)
            receipt_line = "🧾 Чек приложен ниже\n"
            provider_notice = (
                "🚨‼️‼️🚨\n"
                f"{TelegramDisputeService._code(payment.payment_id)}\n"
                f"{TelegramDisputeService._code(provider_payment_id)}\n"
                f"💳 {html.escape(bank_name)}\n"
                f"💵 {html.escape(requisite)}\n"
                f"💰 {html.escape(str(payment.amount))} {html.escape(str(payment.currency))}\n"
                f"{receipt_line}"
                f"⏱️ Создано: {TelegramDisputeService._format_dt(payment.created_at)}\n"
                f"⏳ Открыт спор: {TelegramDisputeService._format_dt(appeal.created_at)}\n"
                "🧑‍💻 При необходимости запросите выписку/видео"
            )
            sent = False
            if attachment:
                if attachment["kind"] == "photo":
                    sent = TelegramGateway.send_photo(
                        provider_chat_id,
                        attachment["content"],
                        filename=attachment["filename"],
                        caption=provider_notice,
                        parse_mode="HTML",
                    )
                else:
                    sent = TelegramGateway.send_document(
                        provider_chat_id,
                        attachment["content"],
                        filename=attachment["filename"],
                        caption=provider_notice,
                        parse_mode="HTML",
                    )
            if not sent:
                copied = TelegramGateway.copy_message(
                    provider_chat_id,
                    chat_id,
                    message.message_id,
                    caption=provider_notice,
                    parse_mode="HTML",
                )
                sent = copied
            if not sent:
                TelegramGateway.send_message(provider_chat_id, provider_notice, parse_mode="HTML")
        else:
            TelegramGateway.send_message(
                chat_id,
                "У провайдера не заполнен ID чата Telegram для диспутов, переслать спор некуда.",
            )

        logger.info(
            "telegram dispute handled payment_id=%s merchant=%s lookup=%s:%s provider_chat=%s",
            payment.payment_id,
            merchant.pk,
            lookup_kind,
            lookup_value,
            provider_chat_id or "-",
        )
        return True

    @staticmethod
    def notify_payment_result(payment, event: str | None = None):
        merchant = getattr(payment, "merchant", None)
        chat_id = str(getattr(merchant, "dispute_telegram_chat_id", "") or "").strip()
        if not chat_id:
            return False

        status = getattr(payment, "status", "")
        if status not in {"paid", "finished", "expired", "rejected", "canceled", "dispute"}:
            return False

        status_label = {
            "paid": "Успешно",
            "finished": "Успешно",
            "expired": "Истек срок",
            "rejected": "Отменен",
            "canceled": "Отменен",
            "dispute": "Спор",
        }.get(status, status)
        text = (
            f"Статус заявки обновлен: {status_label}\n"
            f"ID Calypso: {payment.payment_id}\n"
            f"ID транзакции мерча: {payment.merchant_order_id or '—'}\n"
            f"Метод: {payment.method or '—'}\n"
            f"Сумма: {payment.amount} {payment.currency}"
        )
        return TelegramGateway.send_message(chat_id, text)

    @staticmethod
    def notify_client_receipt(payment):
        merchant = getattr(payment, "merchant", None)
        chat_id = str(getattr(merchant, "dispute_telegram_chat_id", "") or "").strip()
        receipt = getattr(payment, "receipt", None)
        if not chat_id or not receipt:
            return False

        text = (
            "Клиент предоставил чек по заявке\n"
            f"ID Calypso: {payment.payment_id}\n"
            f"ID транзакции мерча: {payment.merchant_order_id or '—'}\n"
            f"Сумма: {payment.amount} {payment.currency or ''}"
        )
        try:
            receipt.open("rb")
            content = receipt.read()
        except Exception:
            logger.exception("Failed to read receipt for payment_id=%s", payment.payment_id)
            return TelegramGateway.send_message(chat_id, text)
        finally:
            try:
                receipt.close()
            except Exception:
                pass

        filename = Path(getattr(receipt, "name", "") or f"{payment.payment_id}-receipt.bin").name
        mime_type, _ = mimetypes.guess_type(filename)
        if mime_type and mime_type.startswith("image/"):
            return TelegramGateway.send_photo(chat_id, content, filename=filename, caption=text)
        return TelegramGateway.send_document(chat_id, content, filename=filename, caption=text)

    @staticmethod
    def notify_dispute_success(payment):
        merchant = getattr(payment, "merchant", None)
        chat_id = str(getattr(merchant, "dispute_telegram_chat_id", "") or "").strip()
        if not chat_id:
            return False

        try:
            amount = Decimal(str(payment.amount or 0))
            rate = Decimal(str(payment.rate or 0))
            usdt_amount = (amount / rate).quantize(Decimal("0.01"), rounding=ROUND_DOWN) if rate > 0 else Decimal("0.00")
        except (InvalidOperation, TypeError, ValueError, ZeroDivisionError):
            usdt_amount = Decimal("0.00")

        text = (
            "🟢 СТАТУС: Успех\n"
            f"🏳 МЕТОД: {payment.method or '—'}\n"
            f"🔔 ID ЗАКАЗА: {payment.merchant_order_id or '—'}\n"
            f"🔍 ID ПЛАТЕЖА: {payment.payment_id}\n"
            f"💰 СУММА: {payment.amount} {payment.currency or ''}\n"
            f"💹 КУРС: {payment.rate or '—'}\n"
            f"💸 USDT: {usdt_amount}"
        )
        return TelegramGateway.send_message(chat_id, text)
