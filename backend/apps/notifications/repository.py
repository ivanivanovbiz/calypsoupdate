# apps/telegram/repository.py
from .models import BotSettings

class TokenRepository:
    @staticmethod
    def get_token() -> str:
        return BotSettings.get_token()

    @staticmethod
    def set_token(new_token: str):
        obj, _ = BotSettings.objects.get_or_create(pk=1)
        obj.tg_bot_token = new_token or ""
        obj.save(update_fields=["tg_bot_token", "updated_at"])
        BotSettings.invalidate_cache()

    @staticmethod
    def get_finance_token() -> str:
        return BotSettings.get_finance_token()

    @staticmethod
    def get_finance_chat_id() -> str:
        return BotSettings.get_finance_chat_id()

    @staticmethod
    def set_finance_settings(token: str, chat_id: str):
        obj, _ = BotSettings.objects.get_or_create(pk=1)
        obj.finance_bot_token = token or ""
        obj.finance_chat_id = chat_id or ""
        obj.save(update_fields=["finance_bot_token", "finance_chat_id", "updated_at"])
        BotSettings.invalidate_cache()
