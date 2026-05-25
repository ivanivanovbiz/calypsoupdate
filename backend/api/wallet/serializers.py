from rest_framework import serializers
from apps.wallet.models import Wallet, CryptoTransaction, WithdrawalRequest, UsdtTransactionsRequest,Deposit
from django.conf import settings
from django.utils import timezone
from decimal import Decimal


class WalletBalanceSerializer(serializers.Serializer):
    # currency = serializers.CharField()
    # network = serializers.CharField()
    usdt_deposit = serializers.DecimalField(max_digits=18, decimal_places=6)
    total_worked_amount = serializers.DecimalField(max_digits=18, decimal_places=6)
    is_deposit_unlocked = serializers.BooleanField()
    remaining_to_unlock = serializers.DecimalField(max_digits=18, decimal_places=6)

    available_working_balance = serializers.DecimalField(max_digits=18, decimal_places=6)
    usdt_debt = serializers.DecimalField(max_digits=18, decimal_places=6)
    usdt_collateral = serializers.DecimalField(max_digits=18, decimal_places=6)

    # available_for_withdrawal = serializers.DecimalField(max_digits=18, decimal_places=6)
    # pending_deposits_amount = serializers.DecimalField(max_digits=18, decimal_places=6)
    # pending_deposits_count = serializers.IntegerField()


class WalletSerializer(serializers.ModelSerializer):
    class Meta:
        model = Wallet
        fields = ['address', 'role']


class SendCryptoSerializer(serializers.Serializer):
    recipient_address = serializers.CharField()
    amount = serializers.FloatField()


class CryptoTransactionSerializer(serializers.ModelSerializer):
    sender_full_name = serializers.CharField(
        source='sender.full_name', read_only=True)
    # recipient_full_name = serializers.CharField(
    #     source='recipient.full_name', read_only=True)

    class Meta:
        model = CryptoTransaction
        fields = [
            'id', 'sender', 'sender_full_name',
            'amount', 'tx_hash', 'status', 'created_at', 'actions', 'target_address'
        ]
        read_only_fields = ['id', 'tx_hash', 'created_at']


class WithdrawalRequestSerializer(serializers.ModelSerializer):
    user_full_name = serializers.CharField(
        source='user.full_name', read_only=True)

    class Meta:
        model = WithdrawalRequest
        fields = [
            'id', 'user', 'user_full_name', 'amount', 'destination_address',
            'status', 'tx_hash', 'created_at', 'processed_at'
        ]
        read_only_fields = ['id', 'status',
                            'tx_hash', 'created_at', 'processed_at']

class UsdtTransactionSerializer(serializers.ModelSerializer):
    class Meta:
        model = UsdtTransactionsRequest
        fields = '__all__'
        read_only_fields = ['request_user']

    def update(self, instance, validated_data):
        prev_status = instance.status
        instance = super().update(instance, validated_data)

        if prev_status != 'confirmed' and instance.status == 'confirmed':
            from apps.wallet.utils import transfer_usdt
            try:
                tx_id = transfer_usdt(
                    instance.request_user.wallet,
                    instance.destination_address,
                    instance.amount
                )
                # Можно сохранить хэш в отдельное поле, если нужно
            except Exception as e:
                raise serializers.ValidationError({'transfer_error': str(e)})

        return instance
    


class WithdrawalRequestSerializer(serializers.ModelSerializer):
    class Meta:
        model = WithdrawalRequest
        fields = ['amount', 'destination_address'] # Поля, которые пользователь отправляет
        read_only_fields = ['user', 'status', 'tx_hash', 'created_at', 'processed_at']
        
    def validate_amount(self, value):
        user = self.context['request'].user
        if value > user.total_worked_amount:
            raise serializers.ValidationError(
                f"Недостаточно отработанной суммы. Максимально доступно: {user.total_worked_amount}"
            )
        if value <= Decimal('0.00'):
            raise serializers.ValidationError("Сумма должна быть больше нуля.")
        return value

# class CryptoTransactionSerializer(serializers.ModelSerializer):
#     class Meta:
#         model = CryptoTransaction
#         fields = '__all__' # Или п еречислите нужные поля 



class DepositIntentCreateSerializer(serializers.Serializer):
    """
    Вход: base_amount (целая часть суммы), например 500 -> ожидаемая сумма станет 500.{short_id_tail}
    """
    base_amount = serializers.DecimalField(max_digits=18, decimal_places=6, min_value=Decimal("1"))

    def create(self, validated_data):
        user = self.context["request"].user
        if not user.short_id:
            raise serializers.ValidationError("У пользователя отсутствует short_id.")
        base_amount = validated_data["base_amount"].quantize(Decimal("1"))

        expected_amount, tail = Deposit.build_expected_amount(base_amount, user.short_id)
        expires_at = timezone.now() + timezone.timedelta(
            minutes=getattr(settings, "DEPOSIT_EXPIRES_MIN", 120)
        )
        

        return Deposit.objects.create(
            user=user,
            base_amount=base_amount,
            expected_amount=expected_amount,
            short_id_tail=tail,
            to_address=getattr(settings, "TRON_RECEIVE_ADDRESS", ""),
            token_contract=getattr(settings, "TRON_USDT_CONTRACT", ""),
            expires_at=expires_at,
        )

# class DepositSerializer(serializers.ModelSerializer):
#     """
#     Ответ с удобными полями для фронта.
#     short_id_tail_str — с ведущими нулями, ровно 6 знаков.
#     """
#     short_id_tail_str = serializers.SerializerMethodField()

#     class Meta:
#         model = Deposit
#         fields = [
#             "id", "status",
#             "base_amount", "expected_amount",
#             "short_id_tail", "short_id_tail_str",
#             "to_address", "token_contract",
#             "expires_at", "created_at", "confirmed_at",
#             "tx_hash", "tx_amount", "tx_from", "tx_confirmations", "tx_timestamp",
#         ]
#         read_only_fields = fields

#     def get_short_id_tail_str(self, obj: Deposit) -> str:
#         return f"{obj.short_id_tail:04d}"



class DepositVerifySerializer(serializers.Serializer):
    """
    Вход: хеш транзакции TRON (Nile).
    """
    tx_hash = serializers.CharField(max_length=128)


class DepositIntentCreateSerializer(serializers.Serializer):
    """
    Вход: base_amount — целая часть суммы (например 500).
    Итоговая expected_amount = base_amount + (user.short_id % 1_000_000) / 1e6
    """
    base_amount = serializers.DecimalField(max_digits=18, decimal_places=6, min_value=Decimal("1"))

    def validate_base_amount(self, value: Decimal) -> Decimal:
        # Оставляем только целую часть: 500.7 -> 500.000000
        return value.quantize(Decimal("1"))

    def create(self, validated_data):
        user = self.context["request"].user
        if not getattr(user, "short_id", None):
            raise serializers.ValidationError("У пользователя отсутствует short_id.")

        base_amount: Decimal = validated_data["base_amount"]
        expected_amount, tail = Deposit.build_expected_amount(base_amount, user.short_id)

        expires_at = timezone.now() + timezone.timedelta(
            minutes=getattr(settings, "DEPOSIT_EXPIRES_MIN", 120)
        )

        return Deposit.objects.create(
            user=user,
            base_amount=base_amount,
            expected_amount=expected_amount,
            short_id_tail=tail,
            to_address=getattr(settings, "TRON_RECEIVE_ADDRESS", ""),
            token_contract=getattr(settings, "TRON_USDT_CONTRACT", ""),
            expires_at=expires_at,
        )


class DepositSerializer(serializers.ModelSerializer):
    """
    Ответ для фронта. Включает id, expected_amount, адрес и мета.
    """
    short_id_tail_str = serializers.SerializerMethodField()

    class Meta:
        model = Deposit
        fields = [
            "id", "status",
            "base_amount", "expected_amount",
            "short_id_tail", "short_id_tail_str",
            "to_address", "token_contract",
            "expires_at", "created_at", "confirmed_at",
            "tx_hash", "tx_amount", "tx_from", "tx_confirmations", "tx_timestamp",
        ]
        read_only_fields = fields

    def get_short_id_tail_str(self, obj: Deposit) -> str:
        return f"{int(obj.short_id_tail) % 10000:04d}"
    

class SubmitTxHashSerializer(serializers.Serializer):
    tx_hash = serializers.CharField(max_length=128)




class DepositResponseSerializer(serializers.ModelSerializer):
    class Meta:
        model = Deposit
        fields = [
            "id", "status", "base_amount", "expected_amount", "short_id_tail",
            "to_address", "token_contract", "expires_at",
        ]