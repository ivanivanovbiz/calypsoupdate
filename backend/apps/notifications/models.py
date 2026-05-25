from django.db import models
from django.contrib.auth import get_user_model
from django.core.cache import cache

User = get_user_model()

class Notification(models.Model):
    TYPE_CHOICES = (
        ('transaction', 'Транзакция'),
        ('admission', 'Поступление'),
        ('withdrawal', 'Вывод'),
        ('commission', 'Комиссия'),
        ('payment', 'Оплата'),
        ('reminder', 'Напоминание'),
        ('alert', 'Предупреждение'),
        ('admin', 'Администратор'),
    )
    role = models.CharField(max_length=30, choices=TYPE_CHOICES)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='notifications')
    text = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)
    read = models.BooleanField(default=False)  

    def __str__(self):
        return f"Notification to {self.user.username}: {self.text}"


class BotSettings(models.Model):
    id = models.PositiveSmallIntegerField(primary_key=True, default=1, editable=False)
    tg_bot_token = models.CharField(max_length=128, blank=True, default="")   # можно заменить на EncryptedTextField
    finance_bot_token = models.CharField(max_length=128, blank=True, default="")
    finance_chat_id = models.CharField(max_length=64, blank=True, default="")
    updated_at = models.DateTimeField(auto_now=True)
    CACHE_KEY = "tg:bot_token"

    class Meta:
        verbose_name = "Telegram бот (настройки)"
        verbose_name_plural = "Telegram бот (настройки)"

    @classmethod
    def load(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    @staticmethod
    def _ck():
        return "cfg:tg_token"

    @classmethod
    def get_token(cls) -> str:
        token = cache.get(cls._ck())
        if token is None:
            token = cls.load().tg_bot_token
            cache.set(cls._ck(), token, 3600)
        return token

    @staticmethod
    def _finance_token_ck():
        return "cfg:finance_tg_token"

    @staticmethod
    def _finance_chat_ck():
        return "cfg:finance_tg_chat_id"

    @classmethod
    def get_finance_token(cls) -> str:
        return cls.load().finance_bot_token

    @classmethod
    def get_finance_chat_id(cls) -> str:
        return cls.load().finance_chat_id

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        cache.delete(self._ck())  # сброс кэша после правки
        cache.delete(self._finance_token_ck())
        cache.delete(self._finance_chat_ck())
        
    @classmethod
    def invalidate_cache(cls):
        cache.delete(cls.CACHE_KEY)
        cache.delete(cls._ck())
        cache.delete(cls._finance_token_ck())
        cache.delete(cls._finance_chat_ck())
