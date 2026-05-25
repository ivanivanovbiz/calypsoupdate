# apps/telegram/views.py
from django.views.decorators.csrf import csrf_exempt
from django.utils.decorators import method_decorator
from django.http import JsonResponse
from rest_framework.response import Response

from rest_framework.views import APIView
from rest_framework import generics
from django.contrib.auth import get_user_model
from apps.notifications.models import Notification
from .serializers import NotificationSerializer, BotTokenWriteSerializer, FinanceBotSettingsWriteSerializer
from apps.notifications.services import UpdateParser, StartCommandService, TelegramDisputeService
from apps.notifications.gateway import TelegramGateway
from apps.notifications.repository import TokenRepository
from apps.notifications.services import WebhookManager
from apps.notifications.finance import FinanceTelegramService
User = get_user_model()

@method_decorator(csrf_exempt, name="dispatch")
class TelegramWebhookView(APIView):
    def post(self, request):
        if not UpdateParser.check_secret(request):
            return JsonResponse({"ok": False}, status=401)
        update = UpdateParser.parse_request(request)
        if update:
            callback_query = getattr(update, "callback_query", None)
            if callback_query and FinanceTelegramService.handle_callback(callback_query):
                return JsonResponse({"ok": True})
            StartCommandService.handle(update, User)
            TelegramDisputeService.handle(update)
        return JsonResponse({"ok": True})

class NotificationCreateView(generics.CreateAPIView):
    queryset = Notification.objects.all()
    serializer_class = NotificationSerializer
    # permission_classes = [IsAuthenticated]

    def perform_create(self, serializer):
        n = serializer.save()
        tg_id = getattr(n.user, "telegram_id", None)
        if tg_id:
            TelegramGateway.send_message(tg_id, n.text)



class BotTokenView(APIView):
    # permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        token = TokenRepository.get_token()
        return Response({
            "has_token": bool(token),
            "token_mask": token if not token else f"{token[:8]}…{token[-6:]}",
        })

    def put(self, request):
        ser = BotTokenWriteSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        TokenRepository.set_token(ser.validated_data["token"])
        WebhookManager.apply_webhook()
        return Response({"ok": True})

    patch = put  # поддержка PATCH

    def delete(self, request):
        TokenRepository.set_token("")
        WebhookManager.apply_webhook()
        return Response({"ok": True, "cleared": True})


class FinanceBotSettingsView(APIView):
    # permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        token = TokenRepository.get_finance_token()
        chat_id = TokenRepository.get_finance_chat_id()
        return Response({
            "has_token": bool(token),
            "token_mask": token if not token else f"{token[:8]}…{token[-6:]}",
            "chat_id": chat_id,
        })

    def put(self, request):
        ser = FinanceBotSettingsWriteSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        TokenRepository.set_finance_settings(
            ser.validated_data["token"],
            ser.validated_data["chat_id"],
        )
        WebhookManager.apply_finance_webhook()
        return Response({"ok": True})

    patch = put

    def delete(self, request):
        TokenRepository.set_finance_settings("", "")
        return Response({"ok": True, "cleared": True})
