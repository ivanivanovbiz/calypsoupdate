import io
import telebot
import logging
import requests
from typing import Optional
from .repository import TokenRepository

logger = logging.getLogger(__name__)

class BotFactory:
    _bot: Optional[telebot.TeleBot] = None
    _token: Optional[str] = None
    _finance_bot: Optional[telebot.TeleBot] = None
    _finance_token: Optional[str] = None

    @classmethod
    def get_bot(cls) -> Optional[telebot.TeleBot]:
        token = TokenRepository.get_token()
        if not token:
            return None
        if token != cls._token:
            cls._bot = telebot.TeleBot(token, threaded=False)
            cls._token = token
        return cls._bot

    @classmethod
    def get_finance_bot(cls) -> Optional[telebot.TeleBot]:
        token = TokenRepository.get_finance_token()
        if not token:
            return None
        if token != cls._finance_token:
            cls._finance_bot = telebot.TeleBot(token, threaded=False)
            cls._finance_token = token
        return cls._finance_bot

class TelegramGateway:
    @staticmethod
    def _token() -> str:
        return TokenRepository.get_token()

    @staticmethod
    def _api_url(method: str) -> str:
        token = TelegramGateway._token()
        return f"https://api.telegram.org/bot{token}/{method}"

    @staticmethod
    def send_message(chat_id: int | str, text: str, **kwargs):
        bot = BotFactory.get_bot()
        if not bot:
            return False
        try:
            bot.send_message(chat_id, text, **kwargs)
            return True
        except Exception:
            logger.exception("Telegram send_message failed chat_id=%s", chat_id)
            return False

    @staticmethod
    def _file(content: bytes, filename: str):
        file_obj = io.BytesIO(content)
        file_obj.name = filename
        file_obj.seek(0)
        return file_obj

    @staticmethod
    def send_photo(chat_id: int | str, content: bytes, filename: str = "receipt.jpg", **kwargs):
        if not TelegramGateway._token():
            return False
        try:
            payload = {"chat_id": chat_id}
            payload.update(kwargs)
            response = requests.post(
                TelegramGateway._api_url("sendPhoto"),
                data=payload,
                files={"photo": (filename, TelegramGateway._file(content, filename))},
                timeout=30,
            )
            if response.ok:
                logger.info("Telegram sendPhoto ok chat_id=%s filename=%s size=%s", chat_id, filename, len(content))
                return True
            logger.warning("Telegram sendPhoto failed: %s %s", response.status_code, response.text[:500])
            return False
        except Exception:
            logger.exception("Telegram send_photo failed chat_id=%s filename=%s", chat_id, filename)
            return False

    @staticmethod
    def send_document(chat_id: int | str, content: bytes, filename: str = "receipt.bin", **kwargs):
        if not TelegramGateway._token():
            return False
        try:
            payload = {"chat_id": chat_id}
            payload.update(kwargs)
            response = requests.post(
                TelegramGateway._api_url("sendDocument"),
                data=payload,
                files={"document": (filename, TelegramGateway._file(content, filename))},
                timeout=30,
            )
            if response.ok:
                logger.info("Telegram sendDocument ok chat_id=%s filename=%s size=%s", chat_id, filename, len(content))
                return True
            logger.warning("Telegram sendDocument failed: %s %s", response.status_code, response.text[:500])
            return False
        except Exception:
            logger.exception("Telegram send_document failed chat_id=%s filename=%s", chat_id, filename)
            return False

    @staticmethod
    def copy_message(to_chat_id: int | str, from_chat_id: int | str, message_id: int, **kwargs):
        if not TelegramGateway._token():
            return False
        try:
            payload = {
                "chat_id": to_chat_id,
                "from_chat_id": from_chat_id,
                "message_id": message_id,
            }
            payload.update(kwargs)
            response = requests.post(
                TelegramGateway._api_url("copyMessage"),
                json=payload,
                timeout=10,
            )
            if response.ok:
                return True
            logger.warning("Telegram copyMessage failed: %s %s", response.status_code, response.text[:500])
            return False
        except Exception:
            logger.exception("Telegram copy_message failed")
            return False

    @staticmethod
    def download_file(file_id: str) -> bytes | None:
        bot = BotFactory.get_bot()
        if not bot:
            return None
        try:
            file_info = bot.get_file(file_id)
            return bot.download_file(file_info.file_path)
        except Exception:
            logger.exception("Telegram download_file failed file_id=%s", file_id)
            return None

    @staticmethod
    def set_reaction(chat_id: int | str, message_id: int, emoji: str = "👀"):
        if not TelegramGateway._token():
            return False
        try:
            response = requests.post(
                TelegramGateway._api_url("setMessageReaction"),
                json={
                    "chat_id": chat_id,
                    "message_id": message_id,
                    "reaction": [{"type": "emoji", "emoji": emoji}],
                },
                timeout=5,
            )
            return response.ok
        except Exception:
            logger.exception("Telegram set_reaction failed")
            return False
