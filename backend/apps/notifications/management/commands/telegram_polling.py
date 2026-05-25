import logging
import threading
import time
from types import SimpleNamespace

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand

from apps.notifications.gateway import BotFactory
from apps.notifications.finance import FinanceTelegramService
from apps.notifications.repository import TokenRepository
from apps.notifications.services import StartCommandService, TelegramDisputeService

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = "Run Telegram bot polling for local development."

    def add_arguments(self, parser):
        parser.add_argument("--timeout", type=int, default=30)
        parser.add_argument("--none-stop", action="store_true", default=True)

    def handle(self, *args, **options):
        bot = BotFactory.get_bot()
        finance_bot = BotFactory.get_finance_bot()
        if not bot:
            if not finance_bot:
                self.stderr.write(self.style.ERROR("Telegram bot token is not configured."))
                return

            try:
                finance_bot.remove_webhook()
            except Exception:
                logger.exception("finance telegram polling failed to remove webhook before polling")

            @finance_bot.callback_query_handler(func=lambda call: True)
            def handle_finance_callback_only(call):
                FinanceTelegramService.handle_callback(call)

            self.stdout.write(self.style.SUCCESS("Finance Telegram polling started. Press Ctrl+C to stop."))
            finance_bot.infinity_polling(timeout=options["timeout"], skip_pending=False)
            return

        UserModel = get_user_model()
        try:
            bot.remove_webhook()
        except Exception:
            logger.exception("telegram polling failed to remove webhook before polling")

        @bot.message_handler(content_types=["text", "photo", "document", "video", "animation"])
        def handle_message(message):
            update = SimpleNamespace(
                message=message,
                edited_message=None,
                channel_post=None,
            )
            StartCommandService.handle(update, UserModel)
            handled = TelegramDisputeService.handle(update)
            logger.info("telegram polling message handled=%s chat_id=%s", handled, getattr(message.chat, "id", None))

        @bot.callback_query_handler(func=lambda call: True)
        def handle_callback(call):
            FinanceTelegramService.handle_callback(call)

        finance_polling_started = False

        def start_finance_polling(target_bot):
            nonlocal finance_polling_started
            if finance_polling_started:
                return
            finance_polling_started = True
            try:
                target_bot.remove_webhook()
            except Exception:
                logger.exception("finance telegram polling failed to remove webhook before polling")

            @target_bot.callback_query_handler(func=lambda call: True)
            def handle_finance_callback(call):
                FinanceTelegramService.handle_callback(call)

            thread = threading.Thread(
                target=target_bot.infinity_polling,
                kwargs={"timeout": options["timeout"], "skip_pending": False},
                daemon=True,
            )
            thread.start()
            self.stdout.write(self.style.SUCCESS("Finance Telegram polling started."))

        if finance_bot and TokenRepository.get_finance_token() != TokenRepository.get_token():
            start_finance_polling(finance_bot)

        def watch_finance_bot():
            while True:
                try:
                    token = TokenRepository.get_finance_token()
                    if token and token != TokenRepository.get_token() and not finance_polling_started:
                        fresh_bot = BotFactory.get_finance_bot()
                        if fresh_bot:
                            start_finance_polling(fresh_bot)
                except Exception:
                    logger.exception("finance telegram polling watcher failed")
                time.sleep(5)

        threading.Thread(target=watch_finance_bot, daemon=True).start()

        self.stdout.write(self.style.SUCCESS("Telegram polling started. Press Ctrl+C to stop."))
        bot.infinity_polling(timeout=options["timeout"], skip_pending=False)
