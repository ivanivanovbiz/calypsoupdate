import os
import requests
from rest_framework import generics, permissions, mixins, viewsets, status, serializers
from rest_framework.response import Response
from rest_framework_simplejwt.views import TokenObtainPairView
from rest_framework.views import APIView
from django.http import HttpResponse
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import SearchFilter
from django.db import models
from django.db.models import Sum
from django.db import transaction
from django.utils import timezone

from apps.integration.tasks import expire_bank_details
from apps.integration.utils import get_hybrid_rate
from rest_framework.decorators import action
from django.contrib.auth.hashers import make_password
from django.shortcuts import get_object_or_404
from tronpy import Tron

if os.environ.get("SKIP_USER_MIDDLEWARE_IMPORT") == "1":
    def log_authentication(*args, **kwargs):
        return None
else:
    from apps.users.middleware import log_authentication
from apps.wallet.models import CryptoTransaction, WithdrawalRequest
from apps.users.permissions import IsAdminRole, IsRoleAndAllowedIP
from apps.users.models import LoginLog, Transaction, User, BankDetails, UserActionLog, AllowedIP
from .serializers import (BankLimitUpdateSerializer, LoginLogSerializer, PasswordChangeSerializer, RegisterSerializer, TransactionSerializer, UserPasswordRegenerateSerializer, UserDeleteSerializer, UserBlockSerializer, BankDetailsSerializer,
                          UserSerializer, CustomTokenObtainPairSerializer, AllowedIPSerializers, UpdateLimitFillSerializer)
from .pagination import StandardResultsSetPagination
from .filters import TransactionFilter
from decimal import Decimal,ROUND_DOWN
import openpyxl
from openpyxl import Workbook
from openpyxl.utils import get_column_letter

import datetime



USDT_CONTRACT_ADDRESS = 'TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf'  # для Nile

def get_usdt_balance(wallet_address: str) -> float:
    client = Tron(network='nile')  # Или 'mainnet' для боевой сети
    contract = client.get_contract(USDT_CONTRACT_ADDRESS)
    raw_balance = contract.functions.balanceOf(wallet_address)
    return float(raw_balance) / 1_000_000  # 6 знаков после запятой


def get_usdt_to_rub_rate() -> Decimal:
    try:
        response = requests.get("https://api.binance.com/api/v3/ticker/price?symbol=USDTRUB", timeout=5)
        response.raise_for_status()
        data = response.json()
        return Decimal(data["price"])
    except Exception as e:
        # В случае ошибки — можно задать дефолтный курс
        return Decimal("91.0")








class CustomTokenObtainPairView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer
    # permission_classes = []
    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)

        if response.status_code == 200:
            user = User.objects.get(email=request.data.get('email'))
            log_authentication(user, request, status='success')
        else:
            log_authentication(None, request, status='fail')

        return response

class RegisterAPIView(generics.CreateAPIView):
    queryset = User.objects.all()
    serializer_class = RegisterSerializer      
    # permission_classes = [IsAdminRole,]


class UserPasswordRegenerateAPIView(generics.CreateAPIView):
    queryset = User.objects.all()
    serializer_class = UserPasswordRegenerateSerializer
    permission_classes = [IsAdminRole,]

class PasswordChangeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = PasswordChangeSerializer(data=request.data)
        if serializer.is_valid():
            user = request.user
            user.password = make_password(serializer.validated_data['password'])
            user.save()
            return Response({"detail": "Пароль успешно изменён."})
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

class LoginLogListView(generics.ListAPIView):
    serializer_class = LoginLogSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.role=='admin':
            return LoginLog.objects.all().order_by('-timestamp')
        return LoginLog.objects.filter(user=user).order_by('-timestamp')
    
class UserBlockAPIView(generics.CreateAPIView):
    queryset = User.objects.all()
    serializer_class = UserBlockSerializer
    permission_classes = [IsAdminRole,]


class UserDeleteAPIView(generics.CreateAPIView):
    queryset = User.objects.all()
    serializer_class = UserDeleteSerializer
    permission_classes = [IsAdminRole,]


USDT_Q = Decimal("0.000001")  # точность USDT 6 знаков
RUB_Q = Decimal("0.01")
BANK_CHOICES = [
    ("sber", "Сбербанк"),
    ("tinkoff", "Т-Банк (Тинькофф)"),
    ("raif", "Райффайзен банк"),
    ("otkritie", "Открытие"),
    ("alfa", "Альфа-банк"),
    ("renessans", "Ренессанс Банк"),
    ("rosbank", "Росбанк"),
    ("otp", "ОТП Банк"),
    ("ozon", "Озон Банк"),
    ("psb", "Промсвязьбанк"),
    ("rnkb", "РНКБ"),
    ("rosselhoz", "Россельхозбанк"),
    ("sinara", "Синара банк"),
    ("sovkom", "Совкомбанк"),
    ("gazprom", "Газпромбанк"),
    ("zhivago", "Живаго банк"),
    ("uralsib", "Уралсиб банк"),
    ("yandex", "Яндекс Банк"),
    ("klyukva", "Клюква"),
    ("mts_money", "МТС Деньги"),
    ("akbars", "Ак Барс Банк"),
    ("chel", "Челиндвестбанк"),
    ("mts", "МТС Банк"),
    ("prim", "Примсоцбанк"),
    ("khlynov", "Банк Хлынов"),
    ("fora", "ФОРА-Банк"),
    ("europe", "Кредит Европа Банк"),
    ("novikom", "Новиком"),
    ("expo", "Экспобанк"),
    ("amobile", "А-Мобайл"),
    ("wb", "Вайлдберриз Банк"),
    ("pochta", "Почта Банк"),
    ("spb", "СПБ Банк"),
    ("mkb", "Московский кредитный банк"),
    ("domrf", "ДОМ.РФ"),
    ("tsifra", "Цифра банк"),
    ("zenit", "Банк ЗЕНИТ"),
    ("elplat", "ЭЛПЛАТ"),
    ("unicredit", "ЮниКредит Банк"),
    ("rsb", "Русский стандарт"),
    ("yumoney", "ЮMoney"),
    ("spb_bank", "Банк 'Санкт-Петербург'"),
    ("bks", "БКС Банк"),
    ("niko", "НИКО-БАНК"),
    ("unistream", "Юнистрим"),
]
ALLOWED_BANK_CODES = {code for code, _ in BANK_CHOICES}




class BankDetailsAPIView(viewsets.ModelViewSet):
    queryset = BankDetails.objects.all()
    serializer_class = BankDetailsSerializer
    pagination_class = StandardResultsSetPagination
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        qs = super().get_queryset().filter(is_deleted=False)

        # сотрудники видят только свои
        if user.is_authenticated and getattr(user, "is_worker", lambda: False)():
            qs = qs.filter(user=user)

        # --- ФИЛЬТРАЦИЯ ПО НАЗВАНИЮ БАНКА ---
        bank_name  = self.request.query_params.get("bank_name") or self.request.query_params.get("bank")
        bank_names = self.request.query_params.get("bank_names") or self.request.query_params.get("banks")

        if bank_names:
            names = [n.strip() for n in bank_names.split(",") if n.strip()]
            if names:
                qs = qs.filter(bank_name__in=names)
        elif bank_name:
            qs = qs.filter(bank_name=bank_name)

        return qs

    # ---------- вспомогательные методы ----------
    @staticmethod
    def _dec(v, q="0.01"):
        try:
            return Decimal(str(v)).quantize(Decimal(q))
        except Exception:
            raise serializers.ValidationError({"detail": "Неверный числовой формат."})

    def _get_rate(self) -> Decimal:
        try:
            rate = Decimal(str(get_hybrid_rate()))
        except Exception as e:
            raise serializers.ValidationError({"detail": f"Не удалось получить курс: {e}"})
        if rate <= 0:
            raise serializers.ValidationError({"detail": "Получен некорректный курс USDT/фиат."})
        return rate

    def _validate_capacity(self, *, user: "User", delta_limit_rub: Decimal, make_active: bool, rate: Decimal):
        # usdt_deposit = self._dec(getattr(user, "usdt_deposit", "0"), "0.01")
        # if usdt_deposit <= 0 and make_active and delta_limit_rub > 0:
        #     raise serializers.ValidationError({"detail": "Недостаточно рабочего депозита USDT."})

        current_active_total = (
            user.bank_details.filter(status=True)
            .aggregate(s=Sum("max_limit"))
            .get("s") or Decimal("0")
        )
        current_active_total = self._dec(current_active_total, "0.01")

        # projected_total = current_active_total + (delta_limit_rub if make_active else Decimal("0"))
        # max_allowed_rub = self._dec(usdt_deposit * rate, "0.01")

        # if projected_total > max_allowed_rub:
        #     raise serializers.ValidationError({
        #         "detail": "Недостаточно рабочего депозита для такого суммарного лимита.",
        #         "projected_active_limit": f"{projected_total}",
        #         "max_allowed_by_deposit": f"{max_allowed_rub}",
        #         "rate_used": f"{rate}",
        #     })

    @staticmethod
    def _schedule_expiration(bank_details: "BankDetails"):
        if not bank_details.status or not bank_details.expires_at:
            return
        if bank_details.expires_at <= timezone.now():
            return
        transaction.on_commit(
            lambda: expire_bank_details.apply_async(
                (bank_details.pk,),
                eta=bank_details.expires_at,
            )
        )

    # ---------- create / update ----------
    @transaction.atomic
    def perform_create(self, serializer):
        req_user = self.request.user
        if not getattr(req_user, "is_worker", lambda: False)():
            raise serializers.ValidationError({"detail": "Только сотрудники могут добавлять реквизиты."})

        user = User.objects.select_for_update().get(pk=req_user.pk)
        vd = serializer.validated_data

        # числа
        new_max = self._dec(vd.get("max_limit"), "0.01")
        txn_min = self._dec(vd.get("txn_min_limit"), "0.01")
        txn_max = self._dec(vd.get("txn_max_limit"), "0.01")

        # базовые проверки лимитов
        if new_max <= 0:
            raise serializers.ValidationError({"max_limit": "'max_limit' должен быть > 0."})
        if txn_max <= 0:
            raise serializers.ValidationError({"txn_max_limit": "Должен быть > 0."})
        if txn_max < txn_min:
            raise serializers.ValidationError({"txn_max_limit": "Не может быть меньше минимального лимита."})
        if new_max < txn_max:
            raise serializers.ValidationError({"max_limit": "Не может быть меньше 'txn_max_limit'."})

        requested_active = bool(vd.get("status", True))
        rate = self._get_rate()

        # мягкая проверка: если не хватает депозита — создаём выключенным
        will_be_active = requested_active
        if requested_active:
            try:
                self._validate_capacity(user=user, delta_limit_rub=new_max, make_active=True, rate=rate)
            except serializers.ValidationError:
                will_be_active = False

        expires_at = vd.get("expires_at") or (timezone.now() + datetime.timedelta(minutes=15))
        if expires_at and expires_at <= timezone.now():
            will_be_active = False

        bank_details = serializer.save(
            user=user,
            created_rate=rate,
            max_limit=new_max,
            txn_min_limit=txn_min,
            txn_max_limit=txn_max,
            status=will_be_active,
            expires_at=expires_at,
        )
        self._schedule_expiration(bank_details)

    @transaction.atomic
    def perform_update(self, serializer):
        req_user = self.request.user
        if not getattr(req_user, "is_worker", lambda: False)():
            raise serializers.ValidationError({"detail": "Только сотрудники могут изменять реквизиты."})

        user = User.objects.select_for_update().get(pk=req_user.pk)
        instance: "BankDetails" = self.get_object()
        instance = BankDetails.objects.select_for_update().get(pk=instance.pk)

        vd = serializer.validated_data

        # берём новые значения или старые
        new_status = vd.get("status", instance.status)
        new_max    = self._dec(vd.get("max_limit", instance.max_limit), "0.01")
        txn_min    = self._dec(vd.get("txn_min_limit", instance.txn_min_limit), "0.01")
        txn_max    = self._dec(vd.get("txn_max_limit", instance.txn_max_limit), "0.01")
        new_expires_at = vd.get("expires_at", instance.expires_at)

        # проверки лимитов
        if new_max <= 0:
            raise serializers.ValidationError({"max_limit": "'max_limit' должен быть > 0."})
        if txn_max <= 0:
            raise serializers.ValidationError({"txn_max_limit": "Должен быть > 0."})
        if txn_max < txn_min:
            raise serializers.ValidationError({"txn_max_limit": "Не может быть меньше минимального лимита."})
        if new_max < txn_max:
            raise serializers.ValidationError({"max_limit": "Не может быть меньше 'txn_max_limit'."})

        # capacity-check только при фактическом росте активного лимита
        old_active = bool(instance.status)
        new_active = bool(new_status)
        delta_limit = Decimal("0.00")
        if not old_active and new_active:
            delta_limit = new_max
        elif old_active and new_active:
            old_max = self._dec(instance.max_limit, "0.01")
            if new_max > old_max:
                delta_limit = new_max - old_max

        if delta_limit > 0:
            rate = self._get_rate()
            self._validate_capacity(user=user, delta_limit_rub=delta_limit, make_active=True, rate=rate)

        if new_status and new_expires_at and new_expires_at <= timezone.now():
            new_status = False

        bank_details = serializer.save(
            max_limit=new_max,
            txn_min_limit=txn_min,
            txn_max_limit=txn_max,
            status=new_status,
        )
        if "expires_at" in vd or (not old_active and new_status):
            self._schedule_expiration(bank_details)
    def perform_destroy(self, instance):
        """
        Не удаляем объект, а помечаем его как удалённый (is_deleted = True).
        """
        instance.is_deleted = True
        instance.save()

    @action(detail=True, methods=['get'], url_path='get-token')
    def get_token(self, request, pk=None):
        """
        Возвращает расшифрованный токен для указанного реквизита.
        Доступно только владельцу реквизита или администратору.
        """
        bank_detail = self.get_object()  # Уважаются права доступа из get_queryset

        decrypted_token = bank_detail.decrypt_token()
        
        if not decrypted_token:
            return Response(
                {"detail": "Токен для этого реквизита не найден или не может быть расшифрован."},
                status=status.HTTP_404_NOT_FOUND
            )

        return Response({"token": decrypted_token})

class UserViewSet(viewsets.GenericViewSet, mixins.UpdateModelMixin, mixins.DestroyModelMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin):
    queryset = User.objects.all().prefetch_related("allowed_method_types")
    serializer_class = UserSerializer
    filter_backends = [DjangoFilterBackend, SearchFilter]
    filterset_fields = ('is_blocked','is_deleted','role',)
    search_fields = (
        'full_name', 
        'email', 
        'telegram_id',
    )

    def get_permissions(self):
        # Разные permission в зависимости от действия
        if self.action in ['list', 'retrieve', 'update', 'partial_update', 'destroy']:
            return [permissions.IsAuthenticated()]
        elif self.action == 'me':
            return [permissions.IsAuthenticated()]
        return super().get_permissions()

    @action(detail=False, methods=['get'], url_path='me')
    def me(self, request):
      
        serializer = self.get_serializer(request.user)
        return Response(serializer.data) 


class AllowedIPAPIView(viewsets.GenericViewSet, mixins.CreateModelMixin, mixins.RetrieveModelMixin, mixins.ListModelMixin, mixins.UpdateModelMixin, mixins.DestroyModelMixin):
    queryset = AllowedIP.objects.all()
    serializer_class = AllowedIPSerializers
    filter_backends = [DjangoFilterBackend,]
    filterset_fields = ('user','ip_adress',)
    
    
class UpdateBankLimitView(APIView):
    permission_classes = [permissions.IsAuthenticated]  # Или только админ?

    def patch(self, request, pk):
        bank_detail = get_object_or_404(BankDetails, pk=pk)

        # Опционально: если пользователь не админ, разрешать только свои реквизиты
        if not request.user.is_staff and bank_detail.user != request.user:
            return Response({"detail": "Недостаточно прав."}, status=status.HTTP_403_FORBIDDEN)

        serializer = BankLimitUpdateSerializer(bank_detail, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response({"detail": "Лимит успешно обновлён", "max_limit": serializer.data['max_limit']})
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    
class UpdateLimitFillView(APIView):
    def patch(self, request, pk):
        bank_details = get_object_or_404(BankDetails, pk=pk)
        serializer = UpdateLimitFillSerializer(
            bank_details, data=request.data, partial=True
        )
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data, status=status.HTTP_200_OK)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    
class TransactionViewSet(viewsets.ModelViewSet):
    queryset = Transaction.objects.all().order_by('-created_at')
    serializer_class = TransactionSerializer
    pagination_class = StandardResultsSetPagination
    filter_backends = [DjangoFilterBackend]
    filterset_class = TransactionFilter
    filterset_fields = ('status', )
    
    
    def get_queryset(self):
        user = self.request.user
        qs = Transaction.objects.all().order_by('-created_at')

        if not user.is_authenticated:
            return Transaction.objects.none()

        if user.is_admin():
            return qs

        # Не админ — только его реквизиты
        return qs.filter(
            models.Q(sender__user=user)
        )

    def perform_create(self, serializer):
        try:
            serializer.save()
        except ValueError as e:
            raise serializers.ValidationError({'detail': str(e)})

    @action(detail=False, methods=['get'], url_path='export')
    def export_to_excel(self, request):
        # Фильтрация
        filtered_qs = self.filter_queryset(self.get_queryset())

        # Excel
        wb = Workbook()
        ws = wb.active
        ws.title = "Transactions"

        headers = [
            "ID", "Отправитель", "Получатель", "Сумма", "Доход", "Статус", "Дата"
        ]
        ws.append(headers)

        for tx in filtered_qs:
            ws.append([
                str(tx.id),
                str(tx.sender),
                str(tx.receiver),
                float(tx.amount),
                float(tx.profit),
                tx.get_status_display(),
                tx.created_at.strftime('%Y-%m-%d %H:%M'),
            ])

        response = HttpResponse(
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        )
        filename = f"transactions_{datetime.datetime.now().strftime('%Y%m%d_%H%M')}.xlsx"
        response['Content-Disposition'] = f'attachment; filename={filename}'

        wb.save(response)
        return response
    
class ConfirmTransactionView(APIView):
    def post(self, request, pk):
        transaction = get_object_or_404(Transaction, pk=pk)

        if transaction.status == 'confirmed':
            return Response({"detail": "Транзакция уже подтверждена."}, status=status.HTTP_400_BAD_REQUEST)

        transaction.status = 'confirmed'
        transaction.save()

        return Response({
            "detail": "Статус успешно обновлён.",
            "id": str(transaction.id),
            "status": transaction.status,
            "profit": str(transaction.profit),
            "created_at": transaction.created_at
        }, status=status.HTTP_200_OK)
    

class ExportUserReportView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, user_id):
        # Только владелец или админ
        if request.user.id != user_id and not request.user.is_staff:
            return HttpResponse("Forbidden", status=403)

        try:
            user = User.objects.get(id=user_id)
        except User.DoesNotExist:
            return HttpResponse("User not found", status=404)

        wb = openpyxl.Workbook()
        wb.remove(wb.active)  # удалим дефолтный лист

        # ============ Transactions ============
        ws1 = wb.create_sheet("Transactions")
        transactions = CryptoTransaction.objects.filter(
            sender=user
        ) | CryptoTransaction.objects.filter(
            recipient=user
        )
        ws1.append(['Sender', 'Recipient', 'Amount (USDT)', 'Hash', 'Status', 'Date'])
        for tx in transactions.order_by('-created_at'):
            ws1.append([
                tx.sender.full_name,
                tx.recipient.full_name,
                float(tx.amount),
                tx.tx_hash or '',
                tx.status,
                tx.created_at.strftime('%Y-%m-%d %H:%M')
            ])

        # ============ Withdrawals ============
        ws2 = wb.create_sheet("Withdrawals")
        withdrawals = WithdrawalRequest.objects.filter(user=user)
        ws2.append(['Amount (USDT)', 'To Address', 'Status', 'TX Hash', 'Created', 'Processed'])
        for wd in withdrawals.order_by('-created_at'):
            ws2.append([
                float(wd.amount),
                wd.destination_address,
                wd.status,
                wd.tx_hash or '',
                wd.created_at.strftime('%Y-%m-%d %H:%M'),
                wd.processed_at.strftime('%Y-%m-%d %H:%M') if wd.processed_at else ''
            ])

        # ============ Action Logs ============
        ws3 = wb.create_sheet("User Logs")
        logs = UserActionLog.objects.filter(user=user)
        ws3.append(['Action', 'Path', 'Method', 'Timestamp'])
        for log in logs.order_by('-timestamp'):
            ws3.append([
                log.action,
                log.path,
                log.method,
                log.timestamp.strftime('%Y-%m-%d %H:%M')
            ])

        # автоширина колонок
        for sheet in wb.worksheets:
            for col in sheet.columns:
                max_length = max(len(str(cell.value)) if cell.value else 0 for cell in col)
                sheet.column_dimensions[get_column_letter(col[0].column)].width = max_length + 2

        response = HttpResponse(content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        response['Content-Disposition'] = f'attachment; filename="{user.username}_report.xlsx"'

        wb.save(response)
        return response
    

class ToggleUserStatusView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, user_id):
        try:
            user = User.objects.get(pk=user_id)
        except User.DoesNotExist:
            return Response({"detail": "Пользователь не найден."}, status=status.HTTP_404_NOT_FOUND)

        action = request.data.get("action")
        if action == "disable":
            user.is_online = False
        elif action == "enable":
            user.is_online = True
        else:
            return Response({"detail": "Используйте 'enable' или 'disable'."}, status=status.HTTP_400_BAD_REQUEST)

        user.save(update_fields=["is_online"])
        return Response(
            {
                "user_id": user.id,
                "email": user.email,
                "is_online": user.is_online,
                "message": f"Пользователь {'доступен' if user.is_online else 'выключен'}.",
            },
            status=status.HTTP_200_OK
        )
    
