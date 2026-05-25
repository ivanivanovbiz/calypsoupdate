# from tronpy.exceptions import TronError
from tronpy.exceptions import TransactionError, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from cryptography.fernet import Fernet
from rest_framework import viewsets
from django_filters.rest_framework import DjangoFilterBackend
from tronpy.keys import PrivateKey
from rest_framework import status
from django.db import IntegrityError, transaction

import requests.exceptions
from django.conf import settings
from tronpy import Tron
from tronpy.keys import is_base58check_address
from tronpy.exceptions import AddressNotFound
from decimal import Decimal
from django.db.models import Sum
from tronpy.keys import to_base58check_address, to_hex_address

# Настройки сваггера
from drf_yasg.utils import swagger_auto_schema
from drf_yasg import openapi
from rest_framework.decorators import action

from apps.integration.models import PaymentRequest
from apps.users.models import BankDetails
from apps.wallet.models import  CryptoTransaction, WithdrawalRequest, UsdtTransactionsRequest, DepositAccount,Deposit
from .serializers import WithdrawalRequestSerializer, CryptoTransactionSerializer, UsdtTransactionSerializer,WalletBalanceSerializer,DepositIntentCreateSerializer,DepositSerializer,SubmitTxHashSerializer,DepositResponseSerializer
from apps.users.permissions import IsAdminRole
from django.utils import timezone
from datetime import datetime, timezone as dt_timezone  # псевдоним

import logging

logger = logging.getLogger(__name__)
tron = Tron(network='nile')


def get_usdt_to_rub_rate():
    try:
        response = requests.get(
            "https://api.binance.com/api/v3/ticker/price?symbol=USDTRUB")
        return float(response.json()['price'])
    except:
        return None
def _normalize_contract_addr(addr: str) -> str:
    return (addr or "").strip().lower()

def _to_base58_maybe(raw: str) -> str:
    """
    Tron events 'to' может быть в hex или уже base58.
    Возвращает base58 или кидает исключение.
    """
    s = (raw or "").strip()
    if not s:
        raise ValueError("empty address")
    # base58 адреса Tron обычно начинаются c 'T' и длина 34/35
    if s[0] == "T" and 33 <= len(s) <= 36:
        return s
    # иначе считаем, что это hex (41-prefixed) и конвертируем
    return to_base58check_address(s)
class TronClient:
    def __init__(self, base=None, api_key=None):
        self.base = base or settings.TRON_API_BASE  # mainnet: https://api.trongrid.io
        self.api_key = api_key or settings.TRON_API_KEY

    def _headers(self):
        h = {"Accept": "application/json"}
        if self.api_key:
            h["TRON-PRO-API-KEY"] = self.api_key  # TronGrid Pro ключ
        return h

    # /wallet/gettransactionbyid (node API, видит и pending)
    def get_tx(self, tx_hash: str):
        url = f"{self.base}/wallet/gettransactionbyid"
        r = requests.post(
            url,
            headers=self._headers(),
            json={"value": tx_hash},
            timeout=20
        )
        if r.status_code == 404:
            return None
        r.raise_for_status()
        j = r.json()
        return j or None

    # /walletsolidity/gettransactioninfobyid — только подтверждённые; даёт blockNumber
    def get_tx_info(self, tx_hash: str):
        url = f"{self.base}/walletsolidity/gettransactioninfobyid"
        r = requests.post(
            url,
            headers=self._headers(),
            json={"value": tx_hash},
            timeout=20
        )
        if r.status_code == 404:
            return None
        r.raise_for_status()
        return r.json() or None

    # /v1/transactions/{tx_hash} (TronGrid v1, бывает confirmed/blockNumber)
    def get_tx_v1(self, tx_hash: str):
        url = f"{self.base}/v1/transactions/{tx_hash}"
        r = requests.get(url, headers=self._headers(), timeout=20)
        if r.status_code == 404:
            return None
        r.raise_for_status()
        data = r.json()
        # TronGrid v1 может вернуть {"data":[...]} или один объект.
        if isinstance(data, dict) and "data" in data:
            arr = data.get("data") or []
            return arr[0] if arr else None
        return data

    # /v1/transactions/{tx_hash}/events — TRC20 события (Transfer)
    def get_tx_events(self, tx_hash: str):
        url = f"{self.base}/v1/transactions/{tx_hash}/events"
        r = requests.get(url, headers=self._headers(), timeout=20)
        if r.status_code == 404:
            return []
        r.raise_for_status()
        j = r.json()
        return (j or {}).get("data", [])

    # /wallet/getnowblock — текущий номер блока
    def get_now_block_number(self) -> int:
        url = f"{self.base}/wallet/getnowblock"
        r = requests.post(url, headers=self._headers(), timeout=20)
        r.raise_for_status()
        j = r.json() or {}
        return int(((j.get("block_header") or {}).get("raw_data") or {}).get("number") or 0)


def verify_usdt_transfer(tx_hash: str, to_address: str, contract_addr: str,
                         expected_amount: Decimal, min_conf: int = 20):
    """
    Проверяет TRC20 USDT (mainnet/testnet зависит от settings.TRON_API_BASE):
      - tx SUCCESS (node API)
      - есть событие Transfer по нужному контракту
      - получатель совпадает с to_address (hex/base58)
      - сумма ровно expected_amount (на ончейне 6 знаков, сравнение в микро-USDT)
      - подтверждений >= min_conf
    Возвращает dict: {ok, reason? ... метаданные}
    """
    cli = TronClient()

    # 0) нормализуем контракт
    contract_addr_norm = _normalize_contract_addr(contract_addr)
    if not contract_addr_norm:
        return {"ok": False, "reason": "bad_contract_addr"}

    # 1) базовая инфа о tx (видит и pending)
    tx = cli.get_tx(tx_hash)
    if not tx:
        return {"ok": False, "reason": "tx_not_found"}

    if tx.get("ret", [{}])[0].get("contractRet") != "SUCCESS":
        return {"ok": False, "reason": "tx_failed"}

    # 2) события TRC20 (ищем Transfer по контракту)
    events = cli.get_tx_events(tx_hash)
    transfer = next(
        (
            e for e in events
            if e.get("event_name") == "Transfer"
            and _normalize_contract_addr(e.get("contract_address")) == contract_addr_norm
        ),
        None
    )
    if not transfer:
        return {"ok": False, "reason": "no_trc20_transfer_event"}

    result = transfer.get("result") or {}
    # 'to' может быть hex или base58
    try:
        to_b58 = _to_base58_maybe(result.get("to"))
    except Exception:
        return {"ok": False, "reason": "bad_to_address_in_event"}

    if to_b58 != to_address:
        return {"ok": False, "reason": "to_mismatch", "to": to_b58}

    # сумма в микросатоши USDT (USDT = 6 decimals)
    try:
        value_int = int(result.get("value"))
    except Exception:
        return {"ok": False, "reason": "bad_value"}

    # ВНИМАНИЕ: даже если short_id теперь 4 знака (хвост .dddd),
    # сравниваем в микросатоши (1e6), т.к. токен USDT имеет 6 знаков.
    exp = (expected_amount or Decimal("0")).quantize(Decimal("0.000001"))
    expected_int = int((exp * Decimal("1e6")).quantize(Decimal("1")))
    if value_int != expected_int:
        return {
            "ok": False,
            "reason": "amount_mismatch",
            "got": value_int,
            "expected": expected_int
        }

    # 3) подтверждения (v1 -> events -> walletsolidity) + nowblock
    tx_v1 = cli.get_tx_v1(tx_hash) or {}
    block_num = int(tx_v1.get("blockNumber") or 0)

    if block_num <= 0:
        # пробуем вытащить из событий
        if events:
            try:
                block_num = int((events[0] or {}).get("block_number") or 0)
            except Exception:
                block_num = 0

    if block_num <= 0:
        # пробуем ноду solidity (есть только у включенных в блок)
        info = cli.get_tx_info(tx_hash) or {}
        try:
            block_num = int(info.get("blockNumber") or 0)
        except Exception:
            block_num = 0

    if block_num <= 0:
        # если TronGrid явно говорит, что tx не подтверждена
        if isinstance(tx_v1, dict) and tx_v1.get("confirmed") is False:
            return {"ok": False, "reason": "not_confirmed_yet"}
        return {"ok": False, "reason": "no_block_number"}

    now_block = cli.get_now_block_number()
    if now_block <= 0:
        return {"ok": False, "reason": "no_now_block"}

    confirmations = max(0, now_block - block_num)
    min_required = (min_conf or getattr(settings, "TRON_MIN_CONFIRMATIONS", 20))
    if confirmations < min_required:
        return {"ok": False, "reason": "not_enough_confirmations", "confirmations": confirmations}

    # 4) timestamp — берем из node API (ms) или v1
    ts_ms = (tx.get("raw_data", {}) or {}).get("timestamp")
    if ts_ms is None:
        ts_ms = tx_v1.get("block_timestamp")

    return {
        "ok": True,
        "confirmations": confirmations,
        "timestamp_ms": ts_ms,
        "from": result.get("from"),  # может быть hex/base58 — при необходимости нормализуй аналогично 'to'
        "to": to_b58,
        "amount_usdt": exp,
        "block_number": block_num,
    }

class DepositViewSet(viewsets.GenericViewSet):
    permission_classes = [IsAuthenticated]
    queryset = Deposit.objects.select_related("user")

    @action(detail=False, methods=["post"])  # POST /deposits/intent/
    def intent(self, request):
        ser = DepositIntentCreateSerializer(data=request.data, context={"request": request})
        ser.is_valid(raise_exception=True)
        dep = ser.save()
        return Response(DepositSerializer(dep).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], url_path="verify-tx")  # POST /deposits/{id}/verify-tx/
    def verify_tx(self, request, pk=None):
        """
        Проверка хеша:
        - статус tx == SUCCESS
        - событие TRC20 Transfer по контракту USDT
        - to == dep.to_address (обычно TRON_RECEIVE_ADDRESS)
        - сумма == expected_amount (точно до 6 знаков)
        - confirmations >= TRON_MIN_CONFIRMATIONS
        - timestamp в окне [created_at - 10m; expires_at + 30m]
        При успехе — фиксируем транзакцию и распределяем сумму:
            сначала в залог (usdt_collateral) до deposit_target_usdt,
            остаток — в рабочий депозит (usdt_deposit).
        """
        dep = self.get_object()

        # Уже обработан?
        if dep.status in (Deposit.Status.CONFIRMED, Deposit.Status.REJECTED, Deposit.Status.EXPIRED):
            return Response(
                {
                    "ok": dep.status == Deposit.Status.CONFIRMED,
                    "status": dep.status,
                    "detail": "Deposit already processed.",
                    "deposit": DepositResponseSerializer(dep).data,
                },
                status=status.HTTP_200_OK
            )

        # Истёк?
        if dep.expires_at < timezone.now():
            dep.mark_expired()
            return Response(
                {
                    "ok": False,
                    "status": dep.status,
                    "detail": "Deposit intent expired.",
                    "deposit": DepositResponseSerializer(dep).data,
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        # Валидация входных данных (tx_hash)
        s = SubmitTxHashSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        tx_hash = s.validated_data["tx_hash"]

        # Проверяем транзакцию в Tron (TRC20 USDT)
        vr = verify_usdt_transfer(
            tx_hash=tx_hash,
            to_address=dep.to_address,
            contract_addr=dep.token_contract,
            expected_amount=dep.expected_amount,
            min_conf=getattr(settings, "TRON_MIN_CONFIRMATIONS", 20),
        )
        if not vr.get("ok"):
            # пробрасываем причину
            return Response(
                {"ok": False, "reason": vr.get("reason"), **vr},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Окно по времени (разрешаем -10 мин от created и +30 мин к expires)
        ts_ms = vr.get("timestamp_ms")
        if ts_ms is None:
            return Response({"ok": False, "reason": "no_timestamp"}, status=status.HTTP_400_BAD_REQUEST)

        tx_dt = datetime.fromtimestamp(ts_ms / 1000, tz=dt_timezone.utc)
        window_start = dep.created_at - timezone.timedelta(minutes=10)
        window_end = dep.expires_at + timezone.timedelta(minutes=30)
        if not (window_start <= tx_dt <= window_end):
            return Response(
                {
                    "ok": False,
                    "reason": "timestamp_out_of_window",
                    "tx_time": tx_dt.isoformat(),
                    "window_start": window_start.isoformat(),
                    "window_end": window_end.isoformat(),
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        # Фиксируем депозит и зачисляем пользователю по твоей бизнес-логике
        with transaction.atomic():
            dep.tx_hash = tx_hash
            dep.tx_amount = dep.expected_amount
            dep.tx_from = vr.get("from")
            dep.tx_confirmations = vr.get("confirmations")
            dep.tx_timestamp = tx_dt
            dep.mark_confirmed()

            user = dep.user
            credited = user.apply_topup_usdt(dep.expected_amount)  # {'to_collateral': ..., 'to_main': ...}

        return Response(
            {
                "ok": True,
                "status": dep.status,
                "credited": credited,
                "deposit": DepositResponseSerializer(dep).data,
            },
            status=status.HTTP_200_OK
        )


class WalletBalanceView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        now = timezone.now()

        # --- Балансы пользователя ---
        usdt_collateral = user.usdt_collateral or Decimal("0")
        usdt_deposit    = user.usdt_deposit or Decimal("0")        # рабочий депозит
        usdt_debt       = user.usdt_debt or Decimal("0")           # долг по активным заявкам
        target_coll     = user.deposit_target_usdt or Decimal("0")

        # доступно для новых лимитов = рабочий депозит - долг (не ниже 0)
        available_working_balance = usdt_deposit - usdt_debt
        if available_working_balance < 0:
            available_working_balance = Decimal("0")

        # дефицит до требуемого залога
        collateral_deficit = target_coll - usdt_collateral
        if collateral_deficit < 0:
            collateral_deficit = Decimal("0")

        # --- Legacy разблокировка (твоя прежняя логика) ---
        worked = user.total_worked_amount or Decimal("0")
        is_unlocked = (worked >= usdt_deposit) and (usdt_deposit > 0)
        remaining_to_unlock = (usdt_deposit - worked) if usdt_deposit > worked else Decimal("0")
        available_for_withdrawal = usdt_deposit if is_unlocked else Decimal("0")

        # --- Pending депозит-интенты (не истёкшие) ---
        pending_qs = user.deposits.filter(status="pending", expires_at__gte=now)
        pending_amount = pending_qs.aggregate(total=Sum("expected_amount"))["total"] or Decimal("0")
        pending_count = pending_qs.count()

        # --- Лимиты реквизитов пользователя ---
        # Суммарный текущий лимит по активным реквизитам (txn_max_limit)
        active_limit_total = (
            BankDetails.objects.filter(user=user, status=True)
            .aggregate(total=Sum("txn_max_limit"))
            .get("total") or Decimal("0")
        )

        # --- Pending суммы по заявкам на мои реквизиты (должны ~= usdt_debt) ---
        pending_req_amount = (
            PaymentRequest.objects.filter(
                status="pending",
                bank_details__user=user,
            ).aggregate(total=Sum("amount")).get("total") or Decimal("0")
        )

        data = {
            # "currency": "USDT-TRC20",
            # "network": getattr(settings, "TRON_NETWORK", "nile"),

            # кошельки
            # "wallets": {
            #     "collateral": {
            #         "target": target_coll,
            #         "locked": usdt_collateral,
            #         "deficit": collateral_deficit,
            #     },
            #     "working": {
            #         "deposit": usdt_deposit,
            #         "debt": usdt_debt,
            #         "available": available_working_balance,
            #     },
            # },

            # метрики по реквизитам/заявкам
            # "bank_details": {
            #     "active_limit_total": active_limit_total,      # Σ txn_max_limit по активным реквизитам
            #     "pending_requests_amount": pending_req_amount, # Σ сумм по pending заявкам (обычно = debt)
            # },

            # legacy-блок для совместимости с фронтом
            "usdt_deposit": usdt_deposit,
            "total_worked_amount": worked,
            "is_deposit_unlocked": is_unlocked,
            "remaining_to_unlock": remaining_to_unlock,
            "available_working_balance": available_working_balance,
            "usdt_debt": usdt_debt,
            "usdt_collateral": usdt_collateral,
            # "available_for_withdrawal": available_for_withdrawal,

            # депозиты-интенты
            # "pending_deposits_amount": pending_amount,
            # "pending_deposits_count": pending_count,
        }

        ser = WalletBalanceSerializer(instance=data)
        return Response(ser.data)
# class WalletBalanceView(APIView):
#     permission_classes = [IsAuthenticated]

#     @swagger_auto_schema(
#         operation_summary="Получение TRX и USDT-баланса",
#         operation_description="Возвращает текущий TRX и USDT (TRC20) балансы кошелька пользователя в тестовой сети Nile.",
#         responses={
#             200: openapi.Response("Успешный ответ", examples={
#                 "application/json": {
#                     "address": "TN...ваш_адрес...",
#                     "balance_trx": 123.456,
#                     "balance_usdt": 1000.0
#                 }
#             }),
#             503: openapi.Response("Ошибка сети"),
#             500: openapi.Response("Неожиданная ошибка")
#         }
#     )
#     def get(self, request):
#         wallet = request.user.wallet
#         tron = Tron(network='nile')     
        
#         # deposite = DepositAccount.objects.get(user = request.user)
#         usdt_contract_address = 'TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf' 

#         try:
#             balance_trx = tron.get_account_balance(wallet.address)
#             trx_to_rub = get_usdt_to_rub_rate()

#             contract = tron.get_contract(usdt_contract_address)
#             balance_raw = contract.functions.balanceOf(wallet.address)
#             balance_usdt = balance_raw / 1_000_000

#             balance_rub = round(float(balance_usdt) *
#                                 trx_to_rub, 2) if trx_to_rub else None
#             return Response({
#                 "address": wallet.address,
#                 "balance_trx": balance_trx,
#                 "balance_usdt": balance_usdt,
#                 'balance_rub': balance_rub,
#                 # 'deposite_balance':deposite.balance
#             })

#         except AddressNotFound:
#             return Response(
#                 {"error": "Кошелёк не найден в сети. Возможно, он ещё не активирован."},
#                 status=status.HTTP_400_BAD_REQUEST
#             )

#         except requests.exceptions.ConnectionError as e:
#             return Response(
#                 {"error": f"Ошибка подключения к узлу TRON: {e}"},
#                 status=status.HTTP_503_SERVICE_UNAVAILABLE
#             )

#         except Exception as e:
#             return Response(
#                 {"error": f"Неожиданная ошибка: {e}"},
#                 status=status.HTTP_500_INTERNAL_SERVER_ERROR
#             )


# class SendCryptoView(APIView):
#     permission_classes = [IsAuthenticated]

#     @swagger_auto_schema(
#         operation_summary="Отправка TRX",
#         operation_description="Позволяет отправить TRX на указанный TRON-адрес.",
#         request_body=openapi.Schema(
#             type=openapi.TYPE_OBJECT,
#             required=['recipient_address', 'amount'],
#             properties={
#                 'recipient_address': openapi.Schema(type=openapi.TYPE_STRING, description='Адрес получателя'),
#                 'amount': openapi.Schema(type=openapi.TYPE_NUMBER, description='Сумма TRX для отправки'),
#             },
#         ),
#         responses={
#             200: openapi.Response("Успешная транзакция", examples={
#                 "application/json": {
#                     "transaction_id": "abcd1234..."
#                 }
#             }),
#             400: openapi.Response("Ошибка валидации"),
#             500: openapi.Response("Ошибка выполнения транзакции"),
#         }
#     )
#     def post(self, request):
#         try:
#             wallet = request.user.wallet
#         except Wallet.DoesNotExist:
#             return Response({"error": "Wallet not found for this user"}, status=404)

#         recipient_address = request.data.get('recipient_address')
#         if not recipient_address:
#             return Response({"error": "Recipient address is required"}, status=400)

#         tron = Tron(network='nile')

#         amount = request.data.get('amount')
#         try:
#             amount_float = float(amount)
#             amount_sun = amount_float * 1_000_000
#             if amount_float <= 0:
#                 raise ValueError()
#         except:
#             return Response({"error": "Invalid amount"}, status=400)

#         try:
#             private_key_str = '249166e1d35f5111d4b8cbf5721ad0d4c3e14b95f559f38d92a37c8f57238c1f'
#             private_key = PrivateKey(bytes.fromhex(private_key_str))
#             private_key_212 = private_key.public_key.to_base58check_address()

#             balance = tron.get_account_balance(wallet.address)
#             if balance < (amount_float + 1):
#                 return Response({"error": "Insufficient balance"}, status=400)

#             txn = (
#                 tron.trx.transfer(
#                     private_key_212, recipient_address, int(amount_sun))
#                 .build()
#                 .sign(private_key)
#             )
#             result = txn.broadcast()
#             tx_id = result['txid']

#             # Шифруем amount
#             fernet = Fernet(settings.FERNET_SECRET_KEY)
#             recipient_user = request.user

#             CryptoTransaction.objects.create(
#                 sender=request.user,
#                 recipient=recipient_user,
#                 amount=amount_float,
#                 actions='translation',
#                 tx_hash=tx_id,
#                 status='success'
#             )
#             return Response({"transaction_id": result['txid']})
#         except TransactionError as e:
#             return Response({"error": str(e)}, status=400)
#         except ValidationError as e:
#             return Response({"error": f"Validation error: {str(e)}"}, status=400)
#         except Exception as e:
#             return Response({"error": f"Transaction failed: {str(e)}"}, status=500)

class SendUSDTView(APIView):
    permission_classes = [IsAuthenticated]

    @swagger_auto_schema(
        operation_summary="Отправка USDT",
        operation_description="Позволяет отправить USDT (TRC20) на указанный адрес.",
        request_body=openapi.Schema(
            type=openapi.TYPE_OBJECT,
            required=['recipient_address', 'amount'],
            properties={
                'recipient_address': openapi.Schema(type=openapi.TYPE_STRING, description='TRON-адрес получателя'),
                'amount': openapi.Schema(type=openapi.TYPE_NUMBER, description='Количество USDT для отправки'),
            },
        ),
        responses={
            200: openapi.Response("Успешная транзакция", examples={
                "application/json": {
                    "transaction_id": "txid123..."
                }
            }),
            400: openapi.Response("Ошибка запроса"),
        }
    )
    def post(self, request):
        wallet = request.user.wallet
        recipient_address = request.data.get('recipient_address')
        amount = float(request.data.get('amount'))
        
        contract_address = "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf"
        contract = tron.get_contract(contract_address)  

        try:
            private_key = wallet.decrypt_private_key()
            dd = PrivateKey(bytes.fromhex(private_key))
            txn = (
                contract.functions.transfer(
                    recipient_address, int(amount * 1_000_000))
                .with_owner(wallet.address)
                .fee_limit(10_000_000)
                .build()
                .sign(dd)
            )
            result = txn.broadcast()

            CryptoTransaction.objects.create(
                sender=request.user,
                # recipient=request.user,
                amount=int(amount * 1_000_000),
                actions='translation',
                tx_hash=result['txid'],
                status='success'
            )
            return Response({"transaction_id": result['txid']})
        except Exception as e:
            print("Ошибка при переводе USDT:", e)
            return Response({"error": str(e)}, status=500)


class CryptoTransactionViewSet(viewsets.ModelViewSet):
    queryset = CryptoTransaction.objects.select_related('sender',)
    serializer_class = CryptoTransactionSerializer
    filter_backends = [DjangoFilterBackend,]
    filterset_fields = ('actions', 'status')
    permission_classes = [IsAuthenticated]

    def perform_create(self, serializer):
        serializer.save(sender=self.request.user)
        # UserActionLog.objects.create(
        #     user=self.request.user,
        #     action='create_transaction',
        #     details=f"Created transaction with amount {serializer.validated_data['amount']}"
        # )

    def partial_update(self, request, *args, **kwargs):
        print("Partial update called with data:", request.data)
        instance = self.get_object()
        print("Instance before update:", instance)
        serializer = self.get_serializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)

        # UserActionLog.objects.create(
        #     user=self.request.user,
        #     action='update_transaction',
        #     details=f"Updated transaction {instance.id} with new status {serializer.validated_data.get('status', instance.status)}"
        # )

        if(request.data.get('status') == 'success' ):
            print("Transaction status is success, processing withdrawal")
            contract_address = "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf"
            contract = tron.get_contract(contract_address)

            
            try:
                private_key = instance.sender.wallet.decrypt_private_key()
                dd = PrivateKey(bytes.fromhex(private_key))
                txn = (
                    contract.functions.transfer(
                        instance.target_address, int(instance.amount * 1_000_000))
                    .with_owner(instance.sender.wallet.address)
                    .fee_limit(10_000_000)
                    .build()
                    .sign(dd)
                )
                result = txn.broadcast()
                instance.tx_hash = result['txid']
                instance.save(update_fields=['tx_hash'])
            except Exception as e:
                # logger.error(f"Error during USDT withdrawal: {e}")
                return Response({"error": str(e)}, status=500)


        return Response(serializer.data)
    

class WithdrawalRequestViewSet(viewsets.ModelViewSet):
    queryset = WithdrawalRequest.objects.select_related('user')
    serializer_class = WithdrawalRequestSerializer
    filter_backends = [DjangoFilterBackend,]
    filterset_fields = ('status',)
    # def get_permissions(self):
    #     if self.action in ['create']:
    #         return [IsAuthenticated()]
    #     # Только админ может изменять или просматривать чужие заявки
    #     return [IsAdminRole()]

    def perform_create(self, serializer):
        withdrawal = serializer.save(user=self.request.user)

        # Попробуем найти пользователя по адресу
        # recipient_user = User.objects.filter(wallet__address=withdrawal.destination_address).first()

        # Создаём транзакцию
        CryptoTransaction.objects.create(
            sender=self.request.user,
            target_address=withdrawal.destination_address,  # Здесь может быть ошибка, если recipient_user не найден
            amount=withdrawal.amount,
            actions='withdraw',
            tx_hash=None,
            status='pending'
        )


class UsdtTransactionViewSet(viewsets.ModelViewSet):
    queryset = UsdtTransactionsRequest.objects.all()
    serializer_class = UsdtTransactionSerializer
    # permission_classes = [IsAdminRole]

    def perform_create(self, serializer):
        serializer.save(request_user=self.request.user)




