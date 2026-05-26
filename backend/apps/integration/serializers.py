# api/serializers.py
from rest_framework import exceptions
from rest_framework import serializers
# from .models import APIToken, PaymentRequest, Appeal
from .choices import API_TOKEN_SCOPES
from apps.users.models import BankDetails
from apps.users.models import User
from .models import *

class MethodTypeSerializer(serializers.ModelSerializer):
    """
    Сериализатор для модели типов методов.
    Отдает только slug и name.
    """
    class Meta:
        model = MethodType
        fields = ['slug', 'name']

    def validate_slug(self, value):
        return str(value).strip().lower()
class APITokenCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100, required=False, allow_blank=True)
    scopes = serializers.MultipleChoiceField(choices=API_TOKEN_SCOPES, required=False)

    def create(self, validated_data):
        request = self.context['request']
        merchant = getattr(request, "merchant_instance", None)

        scopes_list = list(validated_data.get('scopes') or dict(API_TOKEN_SCOPES).keys())
        token = APIToken.objects.create(
            user=request.user,
            merchant=merchant,  # теперь merchant сохраняется
            name=validated_data.get('name') or f"{merchant.name}-token",
            scopes=scopes_list
        )
        return token

class APITokenListSerializer(serializers.ModelSerializer):
    class Meta:
        model = APIToken
        fields = ['id', 'name', 'scopes', 'created_at']

class BankDetailsPublicSerializer(serializers.Serializer):
    """
    Публичное отображение банковского реквизита.
    Адрес подбирается строго по запрошенному method (из контекста):
      - method=c2c  -> card_number
      - method=sbp  -> phone_sbp
      - иначе — безопасный фолбэк (sbp -> card -> account)
    """
    id = serializers.CharField()

    state = serializers.SerializerMethodField()
    address = serializers.SerializerMethodField()

    bank = serializers.CharField(source='bank_name')
    recipient = serializers.CharField(source='full_name')

    rate = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    amount = serializers.DecimalField(max_digits=12, decimal_places=2, required=False)
    init_amount = serializers.DecimalField(max_digits=12, decimal_places=2, required=False)
    bankName = serializers.CharField(source='bank_name')

    def get_state(self, obj):
        # На выдаче реквизита у нас всегда "pending" до оплаты.
        return "pending"

    def get_address(self, obj):
        method = (self.context.get("method") or "").lower()

        # Жёстко под выбранный способ:
        if method == "c2c":
            return getattr(obj, "card_number", None) or None
        if method == "sbp":
            return getattr(obj, "phone_sbp", None) or None

        # Фолбэк если method не указан/неизвестен:
        # if getattr(obj, "phone_sbp", None):
        #     return obj.phone_sbp
        # if getattr(obj, "card_number", None):
        #     return obj.card_number
        # if getattr(obj, "account_number", None):
        #     return obj.account_number
        return None

    







class PaymentRequestSerializer(serializers.ModelSerializer):
    payment_id = serializers.UUIDField(read_only=True)
    status = serializers.CharField(read_only=True)
    bank_details = serializers.SerializerMethodField()
    status_updated_at = serializers.SerializerMethodField()
    receipt_url = serializers.SerializerMethodField()

    class Meta:
        model = PaymentRequest
        fields = [
            'payment_id',
            'merchant_order_id',
            'amount',
            'currency',
            'description',
            'status',
            'bank_details',
            'receipt_url',
            'created_at',
            'status_updated_at',
            'rate',
            'method',
        ]
        read_only_fields = ['payment_id', 'status']

    def get_bank_details(self, obj):
        # Передаём method в контекст вложенного сериализатора
        return BankDetailsPublicSerializer(
            obj.bank_details,
            context={**self.context, "method": getattr(obj, "method", None)},
        ).data

    def get_status_updated_at(self, obj):
        partner_transaction = getattr(obj, "partner_transaction", None)
        if partner_transaction and getattr(partner_transaction, "updated_at", None):
            return partner_transaction.updated_at
        if obj.status in {"paid", "finished"} and obj.confirmed_at:
            return obj.confirmed_at
        if obj.status == "expired" and obj.expires_at:
            return obj.expires_at
        return None

    def get_receipt_url(self, obj):
        receipt = getattr(obj, "receipt", None)
        if not receipt:
            return None
        request = self.context.get("request")
        try:
            return request.build_absolute_uri(receipt.url) if request else receipt.url
        except Exception:
            return None
class WorkerPublicSerializer(serializers.ModelSerializer):
    phone = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "full_name", "email", "phone"]

    def get_phone(self, obj):
        return getattr(obj, "phone", None)
        
class AppealSerializer(serializers.ModelSerializer):
    # Поле amount для изменения суммы связанной заявки
    amount = serializers.DecimalField(
        max_digits=12, 
        decimal_places=2, 
        required=False,
        allow_null=True,
        help_text="Сумма заявки (обновляет PaymentRequest.amount)"
    )

    class Meta:
        model = Appeal
        fields = ["appeal_id", "payment_request", "reason", "status", "created_at", "amount"]
        read_only_fields = ["appeal_id", "created_at", "payment_request"]

    def to_representation(self, instance):
        """При чтении добавляем текущую сумму из PaymentRequest"""
        data = super().to_representation(instance)
        if instance.payment_request:
            data["amount"] = str(instance.payment_request.amount)
        return data

    # статус валидируем в .validate, т.к. нужен доступ к instance
    def validate_status(self, value):
        return value  # формат/choices проверяет модель; права ниже

    def validate_amount(self, value):
        """Валидация суммы - должна быть положительной"""
        if value is not None and value <= 0:
            raise exceptions.ValidationError("Сумма должна быть больше нуля.")
        return value

    def validate(self, attrs):
        request = self.context.get("request")
        if not request or not request.user or not request.user.is_authenticated:
            raise exceptions.NotAuthenticated()

        user = request.user
        inst = self.instance  # текущая апелляция при PATCH
        if not inst:
            return attrs  # на создание отдельных правил нет

        new_status = attrs.get("status", inst.status)
        old_status = inst.status

        # Работник видит/меняет только свои апелляции
        if user.is_worker():
            # чужие апелляции запрещены
            if inst.payment_request.bank_details.user_id != user.id:
                raise exceptions.PermissionDenied("Нет доступа к этой апелляции.")

        # Админ
        # elif user.is_admin():
        #     # по правилам: админ ставит resolved, но не paid
        #     if new_status == "paid":
        #         raise exceptions.PermissionDenied("Статус paid подтверждает сотрудник, не админ.")

        # Иные роли — запрещено
        # else:
        #     raise exceptions.PermissionDenied("Недостаточно прав.")

        return attrs

    def update(self, instance, validated_data):
        # Извлекаем amount и обновляем PaymentRequest если передан
        new_amount = validated_data.pop("amount", None)
        if new_amount is not None and instance.payment_request:
            instance.payment_request.amount = new_amount
            instance.payment_request.save(update_fields=["amount"])
        
        # Проводки выполняются во вьюхе (_settle_on_confirm) при переходе в paid.
        return super().update(instance, validated_data)
    
    
class AppealReadSerializer(serializers.ModelSerializer):
    payment_request = PaymentRequestSerializer()
    worker = serializers.SerializerMethodField()
    merchant_transaction_id = serializers.SerializerMethodField()
    calypso_transaction_id = serializers.SerializerMethodField()
    provider_transaction_id = serializers.SerializerMethodField()

    class Meta:
        model = Appeal
        fields = [
            "appeal_id",
            "payment_request",
            "status",
            "created_at",
            "reason",
            "worker",
            "merchant_transaction_id",
            "calypso_transaction_id",
            "provider_transaction_id",
        ]

    def get_worker(self, obj):
        u = getattr(getattr(obj.payment_request, "bank_details", None), "user", None)
        if not u:
            return None
        return WorkerPublicSerializer(u, context=self.context).data

    def get_merchant_transaction_id(self, obj):
        payment = obj.payment_request
        return getattr(payment, "merchant_order_id", None)

    def get_calypso_transaction_id(self, obj):
        payment = obj.payment_request
        payment_id = getattr(payment, "payment_id", None)
        return str(payment_id) if payment_id else None

    def get_provider_transaction_id(self, obj):
        payment = obj.payment_request
        partner_transaction = getattr(payment, "partner_transaction", None)
        if partner_transaction:
            return getattr(partner_transaction, "external_payment_id", None) or str(partner_transaction.id)

        bank_details = getattr(payment, "bank_details", None)
        worker = getattr(bank_details, "user", None)
        if worker:
            return str(worker.id)
        if bank_details:
            return str(bank_details.id)
        return None
class MerchantMethodSerializer(serializers.ModelSerializer):
    method_types = serializers.SlugRelatedField(
        slug_field="slug",
        queryset=MethodType.objects.all(),
        many=True,
        required=False,
    )
    partner_method_ids = serializers.PrimaryKeyRelatedField(
        queryset=PartnerMethod.objects.filter(is_active=True),
        source="partner_methods",
        many=True,
        required=False,
    )
    partner_methods = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model  = MerchantMethod
        fields = [
            "id",
            "method_types",
            "partner_methods",
            "partner_method_ids",
            "display_name",
            "currency",
            "is_active",
            "payin_fee_pct",
            "rate_provider",
            "wallet_network",
            "wallet_address",
        ]

    def to_internal_value(self, data):
        if hasattr(data, "copy"):
            data = data.copy()
        if "method_types" not in data and "method_type" in data:
            data["method_types"] = data.get("method_type")
        return super().to_internal_value(data)

    def validate(self, attrs):
        attrs = super().validate(attrs)
        if self.instance is None and not attrs.get("method_types"):
            raise serializers.ValidationError({"method_types": "Выберите хотя бы один тип метода."})
        return attrs

    def get_partner_methods(self, obj):
        return [
            {
                "id": method.id,
                "partner": method.partner_id,
                "partner_name": method.partner.name if method.partner else None,
                "display_name": method.display_name,
                "display_label": method.display_name or ", ".join(method.method_types.values_list("slug", flat=True)),
                "adapter_type": method.adapter_type,
                "method_type_codes": list(method.method_types.order_by("slug").values_list("slug", flat=True)),
                "currency": method.currency,
                "commission_pct": str(method.commission_pct),
            }
            for method in obj.partner_methods.select_related("partner").prefetch_related("method_types").all()
        ]

class MerchantBindingsMixin(serializers.ModelSerializer):
    method_ids = serializers.PrimaryKeyRelatedField(
        queryset=MerchantMethod.objects.filter(is_active=True),
        source="methods",
        many=True,
        required=False,
    )
    methods = MerchantMethodSerializer(many=True, read_only=True)
    assigned_worker_ids = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(role="worker"),
        source="assigned_workers",
        many=True,
        required=False,
    )
    assigned_partner_ids = serializers.PrimaryKeyRelatedField(
        queryset=Partner.objects.all(),
        source="assigned_partners",
        many=True,
        required=False,
    )
    assigned_workers = serializers.SerializerMethodField(read_only=True)
    assigned_partners = serializers.SerializerMethodField(read_only=True)
    method_settings = serializers.JSONField(required=False)

    def get_assigned_workers(self, obj):
        return [
            {
                "id": user.id,
                "full_name": user.full_name,
                "email": user.email,
            }
            for user in obj.assigned_workers.all().order_by("full_name")
        ]

    def get_assigned_partners(self, obj):
        return [
            {
                "id": partner.id,
                "name": partner.name,
            }
            for partner in obj.assigned_partners.all().order_by("name")
        ]


class MerchantSerializer(MerchantBindingsMixin, serializers.ModelSerializer):
    method = MerchantMethodSerializer(read_only=True)
    method_id = serializers.PrimaryKeyRelatedField(
        queryset=MerchantMethod.objects.filter(is_active=True),
        write_only=True,
        source="method",
        required=False,
        allow_null=True,
    )

    class Meta:
        model  = Merchant
        fields = [
            "merchant_id",
            "user",
            "name",
            "balance",
            "is_active",
            "requisite_ttl_minutes",
            "method",
            "method_id",
            "methods",
            "method_ids",
            "assigned_workers",
            "assigned_worker_ids",
            "assigned_partners",
            "assigned_partner_ids",
            "secret_key",
            "callback_url",
            "success_url",
            "fail_url",
            "flow_url",
            "dispute_telegram_chat_id",
            "method_settings",
            "created_at",
        ]



class RateProviderSerializer(serializers.ModelSerializer):
    class Meta:
        model  = RateProvider
        fields = "__all__"

class APITokenSerializer(serializers.ModelSerializer):
    """Используется для GET — key виден"""
    class Meta:
        model  = APIToken
        fields = ["id", "name", "key", "scopes", "created_at"]




class MerchantCreateSerializer(MerchantBindingsMixin, serializers.ModelSerializer):
    """
    Создать мерчанта + пользователя.
    Обязательные поля: name, email, full_name, method_id.
    Можно дополнительно передать method_ids для нескольких шлюзовых методов.
    """
    email       = serializers.EmailField(write_only=True)
    full_name   = serializers.CharField(max_length=120, write_only=True)
    secret_key  = serializers.CharField(required=False, allow_blank=True)
    method_id   = serializers.PrimaryKeyRelatedField(
        queryset=MerchantMethod.objects.filter(is_active=True),
        write_only=True,
        source="method"
    )

    class Meta:
        model  = Merchant
        fields = [
            "merchant_id", "name", "callback_url", "success_url", "fail_url", "flow_url",
            "dispute_telegram_chat_id", "secret_key",
            "email", "full_name", "method_id",
            "methods", "method_ids",
            "requisite_ttl_minutes",
            "method_settings",
            "assigned_workers", "assigned_worker_ids",
            "assigned_partners", "assigned_partner_ids",
        ]
        read_only_fields = ["merchant_id"]


class MerchantMeSerializer(serializers.ModelSerializer):
    method = MerchantMethodSerializer(read_only=True)
    methods = MerchantMethodSerializer(many=True, read_only=True)

    class Meta:
        model  = Merchant
        fields = ("merchant_id","name","balance","callback_url",
                  "success_url","fail_url","flow_url","dispute_telegram_chat_id",
                  "method","methods","method_settings","requisite_ttl_minutes","created_at","user_id")
        

class MerchantMeUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Merchant
        fields = ("callback_url", "dispute_telegram_chat_id")


class MerchantPayoutSerializer(serializers.ModelSerializer):
    merchant_name = serializers.CharField(source="merchant.name", read_only=True)
    wallet = serializers.CharField(write_only=True, required=False, allow_blank=True, allow_null=True)
    walletAddress = serializers.CharField(write_only=True, required=False, allow_blank=True, allow_null=True)

    class Meta:
        model = MerchantPayout
        fields = [
            'payout_id', 'merchant', 'merchant_name', 'amount', 'wallet_address',
            'wallet', 'walletAddress',
            'status', 'created_at', 'confirmed_at', 'admin_comment',
        ]
        read_only_fields = ['payout_id', 'status', 'created_at', 'confirmed_at', 'admin_comment']

    def validate(self, attrs):
        wallet_alias = attrs.pop("wallet", None) or attrs.pop("walletAddress", None)
        wallet_address = attrs.get("wallet_address") or wallet_alias
        if wallet_address is not None:
            wallet_address = str(wallet_address).strip()
        if not wallet_address:
            raise serializers.ValidationError({"wallet_address": "Укажите кошелек для вывода."})
        attrs["wallet_address"] = wallet_address
        return attrs


class PartnerSerializer(serializers.ModelSerializer):
    adapter_config = serializers.JSONField(required=False)

    class Meta:
        model = Partner
        fields = [
            'id', 'name', 'adapter_type', 'api_url', 'api_key',
            'callback_secret', 'dispute_telegram_chat_id',
            'review_telegram_chat_id', 'provider_bot_business_chat_id',
            'adapter_config', 'is_active', 'created_at',
        ]

    def validate_adapter_config(self, value):
        if value is None:
            return {}
        if not isinstance(value, dict):
            raise serializers.ValidationError("adapter_config должен быть JSON-объектом.")
        return value

class PartnerCreateSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(write_only=True)
    full_name = serializers.CharField(max_length=120, write_only=True, required=False, allow_blank=True)
    adapter_config = serializers.JSONField(required=False)

    class Meta:
        model = Partner
        fields = [
            'id', 'name', 'email', 'full_name', 'adapter_type',
            'api_url', 'api_key', 'callback_secret',
            'dispute_telegram_chat_id', 'review_telegram_chat_id',
            'provider_bot_business_chat_id',
            'adapter_config', 'is_active',
        ]
        read_only_fields = ['id']

    def validate_adapter_config(self, value):
        if value is None:
            return {}
        if not isinstance(value, dict):
            raise serializers.ValidationError("adapter_config должен быть JSON-объектом.")
        return value

    def validate_email(self, value):
        from apps.users.models import User
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError("Пользователь с таким email уже существует.")
        return value

    def validate_full_name(self, value):
        from apps.users.models import User
        if User.objects.filter(full_name=value).exists():
            raise serializers.ValidationError("Пользователь с таким именем уже существует.")
        return value

class PartnerMethodAdminSerializer(serializers.ModelSerializer):
    method_types = serializers.PrimaryKeyRelatedField(
        queryset=MethodType.objects.all(),
        many=True,
        required=False,
    )
    adapter_config = serializers.JSONField(required=False)
    method_types_detail = MethodTypeSerializer(source='method_types', many=True, read_only=True)
    partner_name = serializers.CharField(source='partner.name', read_only=True)
    method_type_slugs = serializers.ListField(
        child=serializers.CharField(),
        write_only=True,
        required=False,
        help_text="Удобная запись типов методов по slug вместо id"
    )
    method_type_codes = serializers.SerializerMethodField()
    method_type_names = serializers.SerializerMethodField()
    display_label = serializers.SerializerMethodField()

    class Meta:
        model = PartnerMethod
        fields = [
            'id', 'partner', 'partner_name', 'method_types', 'method_types_detail',
            'method_type_slugs', 'method_type_codes', 'method_type_names',
            'adapter_type', 'adapter_config',
            'display_name', 'display_label', 'is_active', 'currency', 'commission_pct',
            'api_url', 'api_key', 'callback_secret'
        ]

    def _ordered_method_types(self, obj):
        return obj.method_types.order_by("slug")

    def get_method_type_codes(self, obj):
        return list(self._ordered_method_types(obj).values_list("slug", flat=True))

    def get_method_type_names(self, obj):
        return list(self._ordered_method_types(obj).values_list("name", flat=True))

    def get_display_label(self, obj):
        return obj.display_name or ", ".join(self.get_method_type_names(obj))

    def validate_method_type_slugs(self, value):
        slugs = [slug.strip() for slug in value if slug and slug.strip()]
        if not slugs:
            raise serializers.ValidationError("Передайте хотя бы один slug метода.")

        existing = MethodType.objects.filter(slug__in=slugs)
        existing_by_slug = {item.slug: item for item in existing}
        missing = [slug for slug in slugs if slug not in existing_by_slug]
        if missing:
            raise serializers.ValidationError(f"Неизвестные slug методов: {', '.join(missing)}")
        return slugs

    def validate_adapter_config(self, value):
        if value is None:
            return {}
        if not isinstance(value, dict):
            raise serializers.ValidationError("adapter_config должен быть JSON-объектом.")
        return value

    def _apply_method_type_slugs(self, instance, method_type_slugs):
        if method_type_slugs is None:
            return

        method_types = list(MethodType.objects.filter(slug__in=method_type_slugs))
        ordered = sorted(method_types, key=lambda item: method_type_slugs.index(item.slug))
        instance.method_types.set(ordered)

    def create(self, validated_data):
        method_type_slugs = validated_data.pop("method_type_slugs", None)
        instance = super().create(validated_data)
        self._apply_method_type_slugs(instance, method_type_slugs)
        return instance

    def update(self, instance, validated_data):
        method_type_slugs = validated_data.pop("method_type_slugs", None)
        instance = super().update(instance, validated_data)
        self._apply_method_type_slugs(instance, method_type_slugs)
        return instance

class PartnerProfileSerializer(serializers.ModelSerializer):
    # Для самого партнера (ЛК)
    methods = PartnerMethodAdminSerializer(many=True, read_only=True)
    email = serializers.EmailField(source='user.email', read_only=True)
    full_name = serializers.CharField(source='user.full_name', read_only=True)

    class Meta:
        model = Partner
        fields = ['id', 'name', 'is_active', 'email', 'full_name', 'methods']

class PartnerTransactionSerializer(serializers.ModelSerializer):
    external_status = serializers.SerializerMethodField()
    merchant_name = serializers.SerializerMethodField()
    amount = serializers.DecimalField(source='payment_request.amount', max_digits=12, decimal_places=2, read_only=True)
    currency = serializers.CharField(source='payment_request.currency', read_only=True)
    created_at = serializers.DateTimeField(source='payment_request.created_at', read_only=True)
    rate = serializers.DecimalField(source='payment_request.rate', max_digits=10, decimal_places=4, read_only=True)
    provider_rate = serializers.DecimalField(max_digits=18, decimal_places=8, read_only=True)

    class Meta:
        model = PartnerTransaction
        fields = [
            'id',
            'external_payment_id',
            'external_status',
            'merchant_name',
            'amount',
            'rate',
            'provider_rate',
            'currency',
            'created_at',
            'external_bank_details'
        ]

    def get_merchant_name(self, obj):
        if obj.payment_request and obj.payment_request.merchant:
            return obj.payment_request.merchant.name
        return None

    def get_external_status(self, obj):
        payment_status = getattr(getattr(obj, "payment_request", None), "status", None)
        if payment_status in {"paid", "rejected", "expired", "dispute"}:
            return payment_status
        return obj.external_status


class PartnerTransactionAdminSerializer(serializers.ModelSerializer):
    external_status = serializers.SerializerMethodField()
    partner_id = serializers.IntegerField(source="partner_method.partner_id", read_only=True)
    partner_name = serializers.CharField(source="partner_method.partner.name", read_only=True)
    partner_method_id = serializers.IntegerField(source="partner_method.id", read_only=True)
    partner_method_name = serializers.CharField(source="partner_method.display_name", read_only=True)
    payment_request_id = serializers.UUIDField(source="payment_request.payment_id", read_only=True)
    merchant_id = serializers.UUIDField(source="payment_request.merchant.merchant_id", read_only=True)
    merchant_name = serializers.CharField(source="payment_request.merchant.name", read_only=True)
    amount = serializers.DecimalField(source="payment_request.amount", max_digits=12, decimal_places=2, read_only=True)
    currency = serializers.CharField(source="payment_request.currency", read_only=True)
    rate = serializers.DecimalField(source="payment_request.rate", max_digits=10, decimal_places=4, read_only=True)
    provider_rate = serializers.DecimalField(max_digits=18, decimal_places=8, read_only=True)
    created_at = serializers.DateTimeField(source="payment_request.created_at", read_only=True)

    class Meta:
        model = PartnerTransaction
        fields = [
            "id",
            "external_payment_id",
            "external_status",
            "partner_id",
            "partner_name",
            "partner_method_id",
            "partner_method_name",
            "payment_request_id",
            "merchant_id",
            "merchant_name",
            "amount",
            "currency",
            "rate",
            "provider_rate",
            "created_at",
            "external_bank_details",
        ]

    def get_external_status(self, obj):
        payment_status = getattr(getattr(obj, "payment_request", None), "status", None)
        if payment_status in {"paid", "rejected", "expired", "dispute"}:
            return payment_status
        return obj.external_status
