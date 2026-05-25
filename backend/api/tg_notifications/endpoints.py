# urls.py
from django.urls import path
from .views import TelegramWebhookView, NotificationCreateView, BotTokenView, FinanceBotSettingsView


urlpatterns = [
    path('webhook/', TelegramWebhookView.as_view()),
    path('notifications/', NotificationCreateView.as_view(), name='create-notification'),
    path("bot-token/", BotTokenView.as_view(), name="telegram-bot-token"),
    path("finance-bot/", FinanceBotSettingsView.as_view(), name="telegram-finance-bot"),
]
