from rest_framework import serializers
from apps.notifications.models import Notification
import re

class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ['id', 'role', 'user', 'text', 'created_at', 'read']
        read_only_fields = ['id', 'created_at', 'read']


TOKEN_RE = re.compile(r"^\d{6,}:[A-Za-z0-9_\-]{20,}$")

class BotTokenWriteSerializer(serializers.Serializer):
    token = serializers.CharField(trim_whitespace=True)

    def validate_token(self, v):
        if not TOKEN_RE.match(v):
            raise serializers.ValidationError("Некорректный формат токена Telegram.")
        return v


class FinanceBotSettingsWriteSerializer(serializers.Serializer):
    token = serializers.CharField(trim_whitespace=True)
    chat_id = serializers.CharField(trim_whitespace=True)

    def validate_token(self, v):
        if not TOKEN_RE.match(v):
            raise serializers.ValidationError("Некорректный формат токена Telegram.")
        return v

    def validate_chat_id(self, v):
        value = str(v or "").strip()
        if not value:
            raise serializers.ValidationError("Укажите ID Telegram-группы.")
        if not re.match(r"^-?\d{5,}$", value):
            raise serializers.ValidationError("Некорректный ID Telegram-группы.")
        return value
