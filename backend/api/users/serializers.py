from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from django.utils.timezone import now
from decimal import Decimal, ROUND_DOWN

from apps.integration.models import MethodType
from apps.users.models import LoginLog, User, BankDetails, UserActionLog, AllowedIP, Transaction

import requests
import string
import random


def _validate_worker_percent(percent):
    """
    Блокирует сохранение сотрудника, если его процент превышает
    payin_fee_pct хотя бы одного активного метода мерчанта.
    Платформа зарабатывает: fee_pct - worker_percent.
    Если worker_percent > fee_pct — убыток.
    """
    if percent is None:
        return

    from apps.integration.models import MerchantMethod

    percent = Decimal(str(percent))
    methods = list(
        MerchantMethod.objects.filter(is_active=True)
        .values('display_name', 'payin_fee_pct')
    )

    if not methods:
        return  # Нет активных методов — некого сравнивать

    lossy = [
        m for m in methods
        if Decimal(str(m['payin_fee_pct'])) < percent
    ]

    if lossy:
        names = ", ".join(
            f"{m['display_name']} ({m['payin_fee_pct']}%)"
            for m in lossy
        )
        raise serializers.ValidationError({
            "percent": (
                f"Процент сотрудника ({percent}%) превышает комиссию "
                f"следующих активных методов: {names}. "
                f"Уменьшите процент или увеличьте паyin_fee_pct методов."
            )
        })


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        data = super().validate(attrs)
        self.user.last_login = now()
        UserActionLog.objects.create(user = self.user, action='Вход',path='token/', method="post")
        self.user.save(update_fields=['last_login'])
        return data


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(read_only=True)

    class Meta:
        model = User
        fields = ('full_name', 'email', 'password', "percent", 'role')

    def validate(self, attrs):
        # Проверяем процент только для сотрудников
        if attrs.get('role') == 'worker':
            _validate_worker_percent(attrs.get('percent'))
        return attrs

    def create(self, validated_data):
        generated_password = ''.join(random.choices(
            string.ascii_letters + string.digits, k=10))
        user = User.objects.create(
            full_name=validated_data['full_name'],
            email=validated_data['email'],
            percent=validated_data['percent'],
            role=validated_data['role']
        )
        user.set_password(generated_password)
        user.generated_password = generated_password
        user.save()
        return user

    def to_representation(self, instance):
        rep = super().to_representation(instance)

        if hasattr(instance, 'generated_password'):
            rep['password'] = instance.generated_password
        return rep


class UserPasswordRegenerateSerializer(serializers.ModelSerializer):
    password = serializers.CharField(read_only=True)
    id = serializers.CharField(read_only=False)

    class Meta:
        model = User
        fields = ('id', 'password')

    def create(self, validated_data):
        generated_password = ''.join(random.choices(
            string.ascii_letters + string.digits, k=10))
        user = User.objects.get(id=validated_data['id'])
        user.set_password(generated_password)
        user.save()
        user.generated_password = generated_password
        # UserActionLog.objects.create(user = self.user, action='Изменил пароль',path='generate_password/', method="post")
        return user

    def to_representation(self, instance):
        rep = super().to_representation(instance)

        if hasattr(instance, 'generated_password'):
            rep['password'] = instance.generated_password
        return rep
    
class PasswordChangeSerializer(serializers.Serializer):
    password = serializers.CharField(write_only=True, min_length=6)
    password_confirm = serializers.CharField(write_only=True, min_length=6)

    def validate(self, data):
        if data['password'] != data['password_confirm']:
            raise serializers.ValidationError("Пароли не совпадают.")
        return data

class LoginLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = LoginLog
        fields = ['timestamp', 'ip_address', 'device', 'browser', 'os', 'location', 'status']

class UserDeleteSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=False)

    class Meta:
        model = User
        fields = ('id',)

    def create(self, validated_data):
        user = User.objects.get(id=validated_data['id'])
        user.is_deleted = True
        user.save()
        return user


class UserBlockSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=False)

    class Meta:
        model = User
        fields = ('id',)

    def create(self, validated_data):
        user = User.objects.get(id=validated_data['id'])
        user.is_blocked = True
        user.save()
        return user





class BankDetailsSerializer(serializers.ModelSerializer):
    # фронт может слать { bank: "..." } вместо bank_name
    bank = serializers.CharField(write_only=True, required=False, allow_blank=True, allow_null=True)
    is_expired = serializers.BooleanField(read_only=True)

    class Meta:
        model = BankDetails
        fields = (
            "id",
            "token",
            "user",
            "bank_name",   # строка без ограничений
            "bank",        # алиас -> bank_name
            "full_name",
            "account_number",
            "card_number",
            "phone_sbp",
            "txn_min_limit",
            "txn_max_limit",
            "status",
            "limit_fill",
            "max_limit",
            "is_busy",
            "expires_at",
            "is_expired",
            "last_used_at",
            "created_date",
        )
        read_only_fields = ("id", "token", "is_busy", "is_expired", "last_used_at", "created_date", "user")

    def _dec(self, v):
        if v is None or v == "":
            return None
        try:
            return Decimal(str(v))
        except Exception:
            raise serializers.ValidationError("Числовое поле имеет неверный формат.")

    def validate(self, attrs):
        # алиас bank -> bank_name (если bank_name не прислали)
        if "bank" in self.initial_data and "bank_name" not in attrs:
            attrs["bank_name"] = (self.initial_data.get("bank") or "").strip()

        # банк — просто строка
        bank_name = attrs.get("bank_name", getattr(self.instance, "bank_name", ""))
        if bank_name:
            attrs["bank_name"] = str(bank_name).strip()

        # хотя бы один идентификатор
        acc = (attrs.get("account_number") or getattr(self.instance, "account_number", "") or "").strip()
        card = (attrs.get("card_number") or getattr(self.instance, "card_number", "") or "").strip()
        phone = (attrs.get("phone_sbp") or getattr(self.instance, "phone_sbp", "") or "").strip()
        if not (acc or card or phone):
            raise serializers.ValidationError("Укажите номер счёта, карту или телефон СБП.")

        # карта: оставить только цифры 12–19
        if card:
            digits = "".join(ch for ch in card if ch.isdigit())
            if not (12 <= len(digits) <= 19):
                raise serializers.ValidationError("Номер карты должен содержать 12–19 цифр.")
            attrs["card_number"] = digits

        # лимиты
        min_lim = attrs.get("txn_min_limit", getattr(self.instance, "txn_min_limit", None))
        max_lim = attrs.get("txn_max_limit", getattr(self.instance, "txn_max_limit", None))
        max_limit = attrs.get("max_limit", getattr(self.instance, "max_limit", None))

        min_lim_d = self._dec(min_lim)
        max_lim_d = self._dec(max_lim)
        max_limit_d = self._dec(max_limit)

        if max_limit_d is None:
            raise serializers.ValidationError("Укажите максимальный лимит.")
        if min_lim_d is None or max_lim_d is None:
            raise serializers.ValidationError("Укажите минимальный и максимальный лимиты транзакции.")
        if min_lim_d < 0:
            raise serializers.ValidationError("Минимальный лимит транзакции не может быть отрицательным.")
        if max_lim_d <= 0:
            raise serializers.ValidationError("Максимальный лимит транзакции должен быть > 0.")
        if max_lim_d < min_lim_d:
            raise serializers.ValidationError("Максимальный лимит транзакции не может быть меньше минимального.")
        if max_limit_d < max_lim_d:
            raise serializers.ValidationError("Поле 'max_limit' не может быть меньше 'txn_max_limit'.")

        # опционально нормализуем суммы до копеек на сохранение
        attrs["txn_min_limit"] = min_lim_d.quantize(Decimal("0.01"))
        attrs["txn_max_limit"] = max_lim_d.quantize(Decimal("0.01"))
        attrs["max_limit"] = max_limit_d.quantize(Decimal("0.01"))

        return attrs

class BankLimitUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = BankDetails
        fields = ['max_limit']

class UpdateLimitFillSerializer(serializers.ModelSerializer):
    class Meta:
        model = BankDetails
        fields = ['limit_fill']

    def validate_limit_fill(self, value):
        bank_details = self.instance
        if value > bank_details.max_limit:
            raise serializers.ValidationError(
                f"Значение limit_fill ({value}) не может превышать max_limit ({bank_details.max_limit})"
            )
        return value

class AllowedIPSerializers(serializers.ModelSerializer):
    class Meta:
        model = AllowedIP
        fields = ('id', 'ip_adress','user') # Добавили 'id' для фронтенда

class UserSerializer(serializers.ModelSerializer):
    allowed_method_type_ids = serializers.PrimaryKeyRelatedField(
        source="allowed_method_types",
        queryset=MethodType.objects.all(),
        many=True,
        required=False,
    )
    allowed_method_types = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = User
        fields = (
            'id',
            'last_login',
            'full_name',
            'is_active',
            'email',
            'role',
            'percent',
            'telegram_id',
            'is_online',
            'is_blocked',
            'is_deleted',
            'usdt_collateral',
            'usdt_debt',
            'usdt_deposit',
            'deposit_target_usdt',
            'allowed_method_types',
            'allowed_method_type_ids',
        )
        read_only_fields = [
            'id',
            'last_login',
        ]

    def get_allowed_method_types(self, obj):
        return list(obj.allowed_method_types.order_by("slug").values("slug", "name"))

    def validate(self, attrs):
        # Определяем итоговую роль (новая из запроса или текущая у инстанса)
        role = attrs.get('role') or (self.instance.role if self.instance else None)
        # Проверяем percent только если меняем его у сотрудника
        if role == 'worker' and 'percent' in attrs:
            _validate_worker_percent(attrs['percent'])
        if role != 'worker' and 'allowed_method_types' in attrs:
            raise serializers.ValidationError({
                "allowed_method_type_ids": "Allowed methods can be assigned only to workers."
            })
        return attrs


class TransactionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Transaction
        fields = ['id', 'sender', 'receiver', 'amount', 'status', 'profit', 'created_at']
        read_only_fields = ['id', 'profit', 'created_at', 'status']

    def validate(self, data):
        if data['sender'] == data['receiver']:
            raise serializers.ValidationError("Нельзя переводить самому себе.")
        return data

    def create(self, validated_data):
        # При создании статус всегда "новая"
        validated_data['status'] = 'new'
        return super().create(validated_data)
