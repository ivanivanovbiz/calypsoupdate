import logging
import requests
from django.conf import settings

TELEGRAM_BOT_TOKEN = getattr(settings, "TELEGRAM_BOT_TOKEN", "")
TELEGRAM_API_URL = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage"

logger = logging.getLogger(__name__)


APPEAL_MESSAGES = {
    "received":      "📩 Новая апелляция получена.",
    "under_review":  "🔍 Апелляция рассматривается.",
    "resolved":      "✅ Апелляция решена.",
    "rejected":      "❌ Апелляция отклонена.",
}


def send_telegram_message(chat_id, text, parse_mode="HTML"):
    """
    Универсальная функция отправки сообщения в Telegram.
    chat_id – ID чата/пользователя
    text – текст сообщения
    """
    if not TELEGRAM_BOT_TOKEN:
        logger.error("TELEGRAM_BOT_TOKEN не настроен!")
        return False
    
    payload = {
        "chat_id": chat_id,
        "text": text,
        "parse_mode": parse_mode
    }
    print(payload,'tg')

    try:
        response = requests.post(TELEGRAM_API_URL, json=payload, timeout=5)
        if response.status_code == 200:
            return True
        else:
            logger.error(f"Ошибка Telegram API: {response.status_code} {response.text}")
            return False
    except Exception as e:
        logger.exception(f"Ошибка отправки в Telegram: {e}")
        return False


def notify_appeal_status(user, appeal, status):
    message_template = APPEAL_MESSAGES.get(status, f"Статус апелляции: {status}")
    text = (
        f"{message_template}\n\n"
        f"ID апелляции: {appeal.appeal_id}\n"
        f"Причина: {appeal.reason}"
    )
    
    if hasattr(user, "telegram_id") and user.telegram_id:
        send_telegram_message(user.telegram_id, text)