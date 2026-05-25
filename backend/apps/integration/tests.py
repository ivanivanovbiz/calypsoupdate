"""
Тесты для BankDetailsExternalView
Запуск: python manage.py test apps.integration.tests
"""
import hashlib
import hmac
import json
from decimal import Decimal
from unittest.mock import patch, MagicMock

from django.test import TestCase
from rest_framework.test import APIClient

from apps.integration.models import (
    APIToken,
    Merchant,
    MerchantMethod,
    MethodType,
    Partner,
    PartnerMethod,
    PartnerTransaction,
    PaymentRequest,
)
from apps.users.models import BankDetails, User


# ---------------------------------------------------------------------------
# Мок для TRON-кошелька: предотвращаем реальные сетевые вызовы при создании User
# ---------------------------------------------------------------------------

import itertools as _itertools

_wallet_counter = _itertools.count(1)

def _fake_create_tron_wallet():
    """Каждый вызов возвращает уникальный адрес, чтобы не нарушать UNIQUE constraint."""
    n = next(_wallet_counter)
    address = f"TFake{n:030d}"   # длина 34: "TFake" + 30 цифр
    private_key = f"{n:064x}"    # hex-строка 64 символа
    return address, private_key

_FAKE_TX = {"success": True, "transaction_id": "fakeid"}


# ---------------------------------------------------------------------------
# Хелпер для создания данных
# ---------------------------------------------------------------------------

def make_user(email, full_name, is_online=True, usdt_deposit=Decimal("1000.00"), usdt_debt=Decimal("0.00")):
    """Создаёт пользователя-сотрудника."""
    user = User.objects.create_user(
        full_name=full_name,
        email=email,
        password="testpass",
    )
    user.role = "worker"
    user.is_online = is_online
    user.is_blocked = False
    user.is_deleted = False
    user.usdt_deposit = usdt_deposit
    user.usdt_debt = usdt_debt
    user.save()
    return user


def make_merchant_user(email="merchant@test.com", full_name="Merchant User"):
    user = User.objects.create_user(
        full_name=full_name,
        email=email,
        password="testpass",
    )
    user.role = "merchant"
    user.save()
    return user


def make_method(slug_list=("sbp",), rate_provider="rapira"):
    """Создаёт MerchantMethod со связанными MethodType."""
    mm = MerchantMethod.objects.create(
        display_name="Test Method",
        currency="RUB",
        rate_provider=rate_provider,
        wallet_address=None,
    )
    for slug in slug_list:
        mt, _ = MethodType.objects.get_or_create(slug=slug, defaults={"name": slug.upper()})
        mm.method_types.add(mt)
    return mm


def make_merchant(user, method):
    return Merchant.objects.create(
        user=user,
        name="Test Merchant",
        method=method,
        secret_key="secret",
    )


def make_token(user, merchant, scopes=None):
    if scopes is None:
        scopes = ["read_bank_details"]
    token = APIToken.objects.create(
        user=user,
        merchant=merchant,
        name="test-token",
        scopes=scopes,
    )
    return token


def make_bank_details(owner, **kwargs):
    """Создаёт BankDetails с разумными дефолтами."""
    defaults = dict(
        full_name=owner.full_name,
        phone_sbp="+79001234567",
        card_number=None,
        txn_min_limit=Decimal("100.00"),
        txn_max_limit=Decimal("50000.00"),
        max_limit=Decimal("0.00"),  # 0 = безлимит
        status=True,
        is_deleted=False,
    )
    defaults.update(kwargs)
    bd = BankDetails(user=owner, **defaults)
    bd.save()
    return bd


# ---------------------------------------------------------------------------
# Миксин: стандартная инфраструктура для тестов
# ---------------------------------------------------------------------------

class BankDetailsExternalViewSetup(TestCase):
    URL = "/api/v1/bank-details/"

    def setUp(self):
        self.client = APIClient()

        # Мокаем TRON-сигнал, чтобы не было реальных сетевых вызовов
        patcher_wallet = patch(
            "apps.wallet.signals.create_tron_wallet",
            side_effect=_fake_create_tron_wallet,   # уникальный адрес на каждый вызов
        )
        patcher_activate = patch(
            "apps.wallet.signals.activate_wallet",
            return_value=_FAKE_TX,
        )
        patcher_wallet.start()
        patcher_activate.start()
        self.addCleanup(patcher_wallet.stop)
        self.addCleanup(patcher_activate.stop)

        # Мерчантская инфраструктура
        self.merchant_user = make_merchant_user()
        self.method = make_method(slug_list=("sbp", "c2c"))
        self.merchant = make_merchant(self.merchant_user, self.method)
        self.token = make_token(self.merchant_user, self.merchant)

        # Сотрудник с реквизитом
        self.owner = make_user(
            email="worker@test.com",
            full_name="Worker One",
            usdt_deposit=Decimal("500.00"),
        )
        self.bd = make_bank_details(self.owner)

    def auth_headers(self, token_key=None):
        key = token_key or self.token.key
        return {"HTTP_AUTHORIZATION": f"Bearer {key}"}

    def get(self, params=None, token_key=None):
        return self.client.get(
            self.URL,
            params or {},
            **self.auth_headers(token_key),
        )



# ===========================================================================
# 1. Аутентификация и авторизация
# ===========================================================================

class TestAuth(BankDetailsExternalViewSetup):

    def test_no_auth_header_returns_403(self):
        resp = self.client.get(self.URL, {"sum": "1000", "method": "sbp"})
        self.assertIn(resp.status_code, (401, 403))


class PartnerTransactionAdminApiTests(TestCase):
    URL = "/api/v1/admin/partner-transactions/"

    def setUp(self):
        self.client = APIClient()

        patcher_wallet = patch(
            "apps.wallet.signals.create_tron_wallet",
            side_effect=_fake_create_tron_wallet,
        )
        patcher_activate = patch(
            "apps.wallet.signals.activate_wallet",
            return_value=_FAKE_TX,
        )
        patcher_wallet.start()
        patcher_activate.start()
        self.addCleanup(patcher_wallet.stop)
        self.addCleanup(patcher_activate.stop)

        self.admin = User.objects.create_user(
            full_name="Super Admin",
            email="admin@test.com",
            password="testpass",
        )
        self.admin.role = "superadmin"
        self.admin.save()
        self.client.force_authenticate(self.admin)

        method_type, _ = MethodType.objects.get_or_create(slug="sbp", defaults={"name": "SBP"})

        partner_user = User.objects.create_user(
            full_name="Partner User",
            email="partner@test.com",
            password="testpass",
        )
        partner_user.role = "partner"
        partner_user.save()

        self.partner = Partner.objects.create(user=partner_user, name="Alpha Partner")
        self.partner_method = PartnerMethod.objects.create(
            partner=self.partner,
            display_name="Alpha RUB",
            currency="RUB",
            commission_pct=Decimal("1.50"),
            api_url="https://partner.example.com",
        )
        self.partner_method.method_types.add(method_type)

        merchant_user = make_merchant_user(
            email="merchant-admin-test@test.com",
            full_name="Merchant Admin Test",
        )
        merchant_method = make_method(slug_list=("sbp",))
        self.merchant = make_merchant(merchant_user, merchant_method)

        self.payment_request = PaymentRequest.objects.create(
            merchant=self.merchant,
            bank_details=None,
            amount=Decimal("1500.00"),
            currency="RUB",
            rate=Decimal("90.5000"),
            status="pending",
        )
        PartnerTransaction.objects.create(
            payment_request=self.payment_request,
            partner_method=self.partner_method,
            external_payment_id="ext-123",
            external_status="pending",
            external_bank_details={"bank": "Sber"},
        )

    def test_admin_can_list_partner_transactions(self):
        response = self.client.get(self.URL)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 1)

        item = response.data["results"][0]
        self.assertEqual(item["external_payment_id"], "ext-123")
        self.assertEqual(item["partner_name"], "Alpha Partner")
        self.assertEqual(item["merchant_name"], self.merchant.name)

    def test_admin_filters_partner_transactions(self):
        response = self.client.get(self.URL, {"partner_method__partner": self.partner.id})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 1)

        response = self.client.get(self.URL, {"external_status": "paid"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 0)

    def test_invalid_token_returns_403(self):
        resp = self.client.get(
            self.URL,
            {"sum": "1000", "method": "sbp"},
            HTTP_AUTHORIZATION="Bearer invalidtoken123",
        )
        self.assertIn(resp.status_code, (401, 403))

    def test_token_without_required_scope_returns_403(self):
        token_no_scope = make_token(self.merchant_user, self.merchant, scopes=["other_scope"])
        resp = self.get({"sum": "1000", "method": "sbp"}, token_key=token_no_scope.key)
        self.assertIn(resp.status_code, (401, 403))

    def test_valid_token_passes_auth(self):
        """Токен со scope read_bank_details не должен возвращать 401/403 (может вернуть 400 если нет кандидата)."""
        with patch("apps.integration.views.get_hybrid_rate", return_value="90.00"):
            resp = self.get({"sum": "1000", "method": "sbp"})
        self.assertNotIn(resp.status_code, (401, 403))


# ===========================================================================
# 2. Валидация входных параметров
# ===========================================================================

class PartnerWebhookAmountTests(TestCase):
    URL = "/api/v1/partners/webhook/"

    def setUp(self):
        self.client = APIClient()

        patcher_wallet = patch(
            "apps.wallet.signals.create_tron_wallet",
            side_effect=_fake_create_tron_wallet,
        )
        patcher_activate = patch(
            "apps.wallet.signals.activate_wallet",
            return_value=_FAKE_TX,
        )
        patcher_wallet.start()
        patcher_activate.start()
        self.addCleanup(patcher_wallet.stop)
        self.addCleanup(patcher_activate.stop)

        method_type, _ = MethodType.objects.get_or_create(slug="sbp", defaults={"name": "SBP"})
        partner_user = User.objects.create_user(
            full_name="Webhook Partner",
            email="webhook-partner@test.com",
            password="testpass",
        )
        partner_user.role = "partner"
        partner_user.save()
        partner = Partner.objects.create(user=partner_user, name="Webhook Partner")
        self.partner_method = PartnerMethod.objects.create(
            partner=partner,
            display_name="Aggrepay RUB",
            currency="RUB",
            adapter_type="aggrepay",
            commission_pct=Decimal("1.00"),
            api_url="https://partner.example.com",
            callback_secret="webhook-secret",
        )
        self.partner_method.method_types.add(method_type)

        merchant_user = make_merchant_user(
            email="webhook-merchant@test.com",
            full_name="Webhook Merchant",
        )
        merchant_method = make_method(slug_list=("sbp",))
        merchant = make_merchant(merchant_user, merchant_method)
        self.payment_request = PaymentRequest.objects.create(
            merchant=merchant,
            amount=Decimal("5.00"),
            currency="RUB",
            rate=Decimal("78.20000000"),
            status="pending",
            merchant_fee_pct_snapshot=Decimal("0.00"),
            partner_fee_pct_snapshot=Decimal("0.00"),
        )
        self.partner_tx = PartnerTransaction.objects.create(
            payment_request=self.payment_request,
            partner_method=self.partner_method,
            external_payment_id="d45f792b-fd85-4ff7-8b87-e9b7bdaf50d1",
            external_status="pending",
        )

    @patch("apps.integration.tasks.send_callback_task.delay")
    def test_aggrepay_webhook_uses_amount_not_init_amount(self, _delay):
        payload = {
            "datetime": 1777923701,
            "id": "pcf6219b0-391c-4e23-abbd-243a5502efb9u",
            "orderId": self.partner_tx.external_payment_id,
            "status": True,
            "state": "finished",
            "type": "payin",
            "amount": "10.00",
            "init_amount": "5.00",
            "currency": "RUB",
        }
        raw_body = json.dumps(payload, separators=(",", ":")).encode("utf-8")
        signature = hmac.new(
            self.partner_method.callback_secret.encode("utf-8"),
            raw_body,
            hashlib.sha256,
        ).hexdigest()

        response = self.client.post(
            self.URL,
            data=raw_body,
            content_type="application/json",
            HTTP_SIGNATURE=signature,
        )

        self.assertEqual(response.status_code, 200)
        self.payment_request.refresh_from_db()
        self.partner_tx.refresh_from_db()
        self.assertEqual(self.payment_request.amount, Decimal("10.00"))
        self.assertEqual(self.payment_request.status, "paid")
        self.assertTrue(self.payment_request.confirmed)
        self.assertEqual(self.partner_tx.external_status, "paid")

    @patch("apps.integration.tasks.send_callback_task.delay")
    def test_aggrepay_webhook_boolean_false_status_marks_rejected(self, _delay):
        payload = {
            "datetime": 1777923701,
            "id": "pcf6219b0-391c-4e23-abbd-243a5502efb9u",
            "orderId": self.partner_tx.external_payment_id,
            "status": False,
            "type": "payin",
            "amount": "5.00",
            "currency": "RUB",
        }
        raw_body = json.dumps(payload, separators=(",", ":")).encode("utf-8")
        signature = hmac.new(
            self.partner_method.callback_secret.encode("utf-8"),
            raw_body,
            hashlib.sha256,
        ).hexdigest()

        response = self.client.post(
            self.URL,
            data=raw_body,
            content_type="application/json",
            HTTP_SIGNATURE=signature,
        )

        self.assertEqual(response.status_code, 200)
        self.payment_request.refresh_from_db()
        self.partner_tx.refresh_from_db()
        self.assertEqual(self.payment_request.status, "rejected")
        self.assertFalse(self.payment_request.confirmed)
        self.assertEqual(self.payment_request.reject_reason, "rejected")
        self.assertEqual(self.partner_tx.external_status, "rejected")


class TestInputValidation(BankDetailsExternalViewSetup):

    def _get_with_rate(self, params):
        with patch("apps.integration.views.get_hybrid_rate", return_value="90.00"):
            return self.get(params)

    def test_missing_sum_returns_400(self):
        resp = self._get_with_rate({"method": "sbp"})
        self.assertEqual(resp.status_code, 400)
        self.assertIn("sum", str(resp.data))

    def test_zero_sum_returns_400(self):
        resp = self._get_with_rate({"sum": "0", "method": "sbp"})
        self.assertEqual(resp.status_code, 400)

    def test_negative_sum_returns_400(self):
        resp = self._get_with_rate({"sum": "-500", "method": "sbp"})
        self.assertEqual(resp.status_code, 400)

    def test_non_numeric_sum_returns_400(self):
        resp = self._get_with_rate({"sum": "abc", "method": "sbp"})
        self.assertEqual(resp.status_code, 400)

    def test_missing_method_returns_400(self):
        resp = self._get_with_rate({"sum": "1000"})
        self.assertEqual(resp.status_code, 400)

    def test_disallowed_method_returns_400(self):
        """Запрашиваем метод, которого нет у мерчанта."""
        # Создаём мерчанта только с sbp
        mm = make_method(slug_list=("sbp",))
        merchant2 = make_merchant(
            make_merchant_user("m2@test.com", "Merchant Two"), mm
        )
        token2 = make_token(merchant2.user, merchant2)
        resp = self.get({"sum": "1000", "method": "c2c"}, token_key=token2.key)
        self.assertEqual(resp.status_code, 400)
        self.assertIn("allowed_methods", resp.data)

    def test_invalid_sender_bank_slug_returns_400(self):
        resp = self._get_with_rate({"sum": "1000", "method": "sbp", "senderBank": "Invalid Bank!!"})
        self.assertEqual(resp.status_code, 400)

    def test_valid_sender_bank_slug_accepted(self):
        """Валидный slug не должен вызывать ошибку валидации."""
        resp = self._get_with_rate({"sum": "1000", "method": "sbp", "senderBank": "sber"})
        # Может вернуть 400 из-за «нет реквизитов», но не из-за формата slug
        if resp.status_code == 400:
            self.assertNotIn("senderBank", str(resp.data).lower())


# ===========================================================================
# 3. Выбор кандидата — фильтрация
# ===========================================================================

class TestCandidateFiltering(BankDetailsExternalViewSetup):

    def _ok_get(self, params):
        with patch("apps.integration.views.get_hybrid_rate", return_value="90.00"), \
             patch("apps.integration.tasks.expire_payment_request.apply_async"):
            return self.get(params)

    # -- метод sbp --

    def test_sbp_method_returns_bd_with_phone_sbp(self):
        resp = self._ok_get({"sum": "1000", "method": "sbp"})
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.data["status"])

    def test_sbp_method_ignores_bd_without_phone_sbp(self):
        """Если у реквизита нет phone_sbp — он не должен выбираться."""
        self.bd.phone_sbp = None
        self.bd.card_number = "4111111111111111"
        self.bd.save()
        resp = self._ok_get({"sum": "1000", "method": "sbp"})
        self.assertEqual(resp.status_code, 400)

    # -- метод c2c --

    def test_c2c_method_returns_bd_with_card_number(self):
        self.bd.card_number = "4111111111111111"
        self.bd.phone_sbp = None
        self.bd.save()
        resp = self._ok_get({"sum": "1000", "method": "c2c"})
        self.assertEqual(resp.status_code, 200)

    def test_c2c_method_ignores_bd_without_card_number(self):
        # bd имеет только phone_sbp
        resp = self._ok_get({"sum": "1000", "method": "c2c"})
        self.assertEqual(resp.status_code, 400)

    def test_worker_allowed_methods_restrict_candidate(self):
        c2c_type, _ = MethodType.objects.get_or_create(slug="c2c", defaults={"name": "C2C"})
        self.owner.allowed_method_types.set([c2c_type])

        resp = self._ok_get({"sum": "1000", "method": "sbp"})
        self.assertEqual(resp.status_code, 400)

        self.bd.card_number = "4111111111111111"
        self.bd.phone_sbp = None
        self.bd.save()
        resp = self._ok_get({"sum": "1000", "method": "c2c"})
        self.assertEqual(resp.status_code, 200)

    # -- txn лимиты --

    def test_sum_below_txn_min_limit_returns_400(self):
        self.bd.txn_min_limit = Decimal("500.00")
        self.bd.txn_max_limit = Decimal("50000.00")
        self.bd.save()
        resp = self._ok_get({"sum": "100", "method": "sbp"})
        self.assertEqual(resp.status_code, 400)

    def test_sum_above_txn_max_limit_returns_400(self):
        self.bd.txn_min_limit = Decimal("100.00")
        self.bd.txn_max_limit = Decimal("1000.00")
        self.bd.save()
        resp = self._ok_get({"sum": "2000", "method": "sbp"})
        self.assertEqual(resp.status_code, 400)

    def test_sum_within_txn_limits_succeeds(self):
        resp = self._ok_get({"sum": "1000", "method": "sbp"})
        self.assertEqual(resp.status_code, 200)

    # -- статус реквизита --

    def test_inactive_bd_not_selected(self):
        self.bd.status = False
        self.bd.save()
        resp = self._ok_get({"sum": "1000", "method": "sbp"})
        self.assertEqual(resp.status_code, 400)

    def test_deleted_bd_not_selected(self):
        self.bd.is_deleted = True
        self.bd.save()
        resp = self._ok_get({"sum": "1000", "method": "sbp"})
        self.assertEqual(resp.status_code, 400)

    # -- статус владельца --

    def test_blocked_owner_bd_not_selected(self):
        self.owner.is_blocked = True
        self.owner.save()
        resp = self._ok_get({"sum": "1000", "method": "sbp"})
        self.assertEqual(resp.status_code, 400)

    def test_offline_owner_bd_not_selected(self):
        self.owner.is_online = False
        self.owner.save()
        resp = self._ok_get({"sum": "1000", "method": "sbp"})
        self.assertEqual(resp.status_code, 400)


# ===========================================================================
# 4. Проверка депозита / долга
# ===========================================================================

class TestDepositChecks(BankDetailsExternalViewSetup):

    def _ok_get(self, params, rate="90.00"):
        with patch("apps.integration.views.get_hybrid_rate", return_value=rate), \
             patch("apps.integration.tasks.expire_payment_request.apply_async"):
            return self.get(params)

    def test_insufficient_deposit_returns_400(self):
        """При нулевом депозите заявка не должна создаваться."""
        self.owner.usdt_deposit = Decimal("0.00")
        self.owner.save()
        resp = self._ok_get({"sum": "1000", "method": "sbp"})
        self.assertEqual(resp.status_code, 400)

    def test_deposit_exactly_covers_debt_succeeds(self):
        """
        usdt_deposit = new_debt (sum/rate).
        При rate=90, sum=9000 → new_debt = 100 USDT.
        Ставим deposit=100, debt=0.
        """
        self.owner.usdt_deposit = Decimal("100.00")
        self.owner.usdt_debt = Decimal("0.00")
        self.owner.save()
        resp = self._ok_get({"sum": "9000", "method": "sbp"}, rate="90.00")
        self.assertEqual(resp.status_code, 200)

    def test_debt_plus_new_exceeds_deposit_returns_400(self):
        """Существующий долг + новый долг > депозит → 400."""
        # sum=1000, rate=90 → new_debt≈11.11 USDT
        self.owner.usdt_deposit = Decimal("20.00")
        self.owner.usdt_debt = Decimal("15.00")  # остаток: 5.00 < 11.11
        self.owner.save()
        resp = self._ok_get({"sum": "1000", "method": "sbp"})
        self.assertEqual(resp.status_code, 400)


# ===========================================================================
# 5. Проверка общего лимита (max_limit)
# ===========================================================================

class TestMaxLimit(BankDetailsExternalViewSetup):

    def _ok_get(self, params):
        with patch("apps.integration.views.get_hybrid_rate", return_value="90.00"), \
             patch("apps.integration.tasks.expire_payment_request.apply_async"):
            return self.get(params)

    def test_unlimited_bd_always_passes_limit_check(self):
        """max_limit=0 → безлимит, заявка создаётся."""
        self.bd.max_limit = Decimal("0.00")
        self.bd.save()
        resp = self._ok_get({"sum": "1000", "method": "sbp"})
        self.assertEqual(resp.status_code, 200)

    def test_max_limit_with_sufficient_capacity_passes(self):
        self.bd.max_limit = Decimal("50000.00")
        self.bd.save()
        resp = self._ok_get({"sum": "1000", "method": "sbp"})
        self.assertEqual(resp.status_code, 200)

    def test_max_limit_fully_used_returns_400(self):
        """Все активные заявки заполнили max_limit → 400."""
        self.bd.max_limit = Decimal("1000.00")
        self.bd.save()
        # Создаём активную заявку на весь лимит
        PaymentRequest.objects.create(
            bank_details=self.bd,
            merchant=self.merchant,
            amount=Decimal("1000.00"),
            status="pending",
            method="sbp",
        )
        resp = self._ok_get({"sum": "500", "method": "sbp"})
        self.assertEqual(resp.status_code, 400)

    def test_max_limit_partially_used_allows_smaller_sum(self):
        self.bd.max_limit = Decimal("5000.00")
        self.bd.save()
        PaymentRequest.objects.create(
            bank_details=self.bd,
            merchant=self.merchant,
            amount=Decimal("2000.00"),
            status="pending",
            method="sbp",
        )
        # Осталось 3000, запрашиваем 1000 — должно пройти
        resp = self._ok_get({"sum": "1000", "method": "sbp"})
        self.assertEqual(resp.status_code, 200)


# ===========================================================================
# 6. Дублирование суммы (conflict check)
# ===========================================================================

class TestConflictingPayments(BankDetailsExternalViewSetup):

    def _ok_get(self, params):
        with patch("apps.integration.views.get_hybrid_rate", return_value="90.00"), \
             patch("apps.integration.tasks.expire_payment_request.apply_async"):
            return self.get(params)

    def test_same_amount_in_active_payment_returns_400(self):
        """Уже есть активная заявка с такой же суммой → реквизит исключается."""
        PaymentRequest.objects.create(
            bank_details=self.bd,
            merchant=self.merchant,
            amount=Decimal("1000.00"),
            status="pending",
            method="sbp",
        )
        resp = self._ok_get({"sum": "1000", "method": "sbp"})
        self.assertEqual(resp.status_code, 400)

    def test_different_amount_in_active_payment_passes(self):
        PaymentRequest.objects.create(
            bank_details=self.bd,
            merchant=self.merchant,
            amount=Decimal("500.00"),
            status="pending",
            method="sbp",
        )
        resp = self._ok_get({"sum": "1000", "method": "sbp"})
        self.assertEqual(resp.status_code, 200)

    def test_expired_payment_with_same_amount_not_blocked(self):
        """Истёкшая заявка не должна блокировать новую с той же суммой."""
        PaymentRequest.objects.create(
            bank_details=self.bd,
            merchant=self.merchant,
            amount=Decimal("1000.00"),
            status="expired",
            method="sbp",
        )
        resp = self._ok_get({"sum": "1000", "method": "sbp"})
        self.assertEqual(resp.status_code, 200)


# ===========================================================================
# 7. Начисление долга (debt accrual)
# ===========================================================================

class TestDebtAccrual(BankDetailsExternalViewSetup):

    def test_debt_increases_after_successful_request(self):
        initial_debt = self.owner.usdt_debt
        with patch("apps.integration.views.get_hybrid_rate", return_value="90.00"), \
             patch("apps.integration.tasks.expire_payment_request.apply_async"):
            resp = self.get({"sum": "9000", "method": "sbp"})
        self.assertEqual(resp.status_code, 200)
        self.owner.refresh_from_db()
        # new_debt = 9000/90 = 100 USDT
        self.assertGreater(self.owner.usdt_debt, initial_debt)
        expected_new_debt = (Decimal("9000") / Decimal("90")).quantize(Decimal("0.01"))
        self.assertEqual(self.owner.usdt_debt, initial_debt + expected_new_debt)

    def test_response_contains_debt_added_usdt(self):
        with patch("apps.integration.views.get_hybrid_rate", return_value="90.00"), \
             patch("apps.integration.tasks.expire_payment_request.apply_async"):
            resp = self.get({"sum": "9000", "method": "sbp"})
        self.assertEqual(resp.status_code, 200)
        self.assertIn("debt_added_usdt", resp.data["result"])
        self.assertEqual(resp.data["result"]["debt_added_usdt"], "100.00")

    def test_response_contains_owner_usdt_debt_after(self):
        with patch("apps.integration.views.get_hybrid_rate", return_value="90.00"), \
             patch("apps.integration.tasks.expire_payment_request.apply_async"):
            resp = self.get({"sum": "9000", "method": "sbp"})
        self.assertIn("owner_usdt_debt_after", resp.data["result"])


# ===========================================================================
# 8. Создание PaymentRequest
# ===========================================================================

class TestPaymentRequestCreation(BankDetailsExternalViewSetup):

    def _make_request(self, params=None):
        params = params or {"sum": "1000", "method": "sbp"}
        with patch("apps.integration.views.get_hybrid_rate", return_value="90.00"), \
             patch("apps.integration.tasks.expire_payment_request.apply_async"):
            return self.get(params)

    def test_payment_request_created_in_db(self):
        count_before = PaymentRequest.objects.count()
        resp = self._make_request()
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(PaymentRequest.objects.count(), count_before + 1)

    def test_payment_request_has_pending_status(self):
        self._make_request()
        pr = PaymentRequest.objects.latest("created_at")
        self.assertEqual(pr.status, "pending")

    def test_payment_request_has_correct_amount(self):
        self._make_request({"sum": "2500", "method": "sbp"})
        pr = PaymentRequest.objects.latest("created_at")
        self.assertEqual(pr.amount, Decimal("2500.00"))

    def test_payment_request_has_correct_merchant(self):
        self._make_request()
        pr = PaymentRequest.objects.latest("created_at")
        self.assertEqual(pr.merchant, self.merchant)

    def test_payment_request_has_correct_bank_details(self):
        self._make_request()
        pr = PaymentRequest.objects.latest("created_at")
        self.assertEqual(pr.bank_details, self.bd)

    def test_payment_request_has_expires_at(self):
        self._make_request()
        pr = PaymentRequest.objects.latest("created_at")
        self.assertIsNotNone(pr.expires_at)

    def test_payment_request_expire_task_scheduled(self):
        with patch("apps.integration.views.get_hybrid_rate", return_value="90.00"), \
             patch("apps.integration.tasks.expire_payment_request.apply_async") as mock_task:
            resp = self.get({"sum": "1000", "method": "sbp"})
        self.assertEqual(resp.status_code, 200)
        mock_task.assert_called_once()


# ===========================================================================
# 9. Структура успешного ответа
# ===========================================================================

class TestSuccessfulResponse(BankDetailsExternalViewSetup):

    def setUp(self):
        super().setUp()
        import time
        with patch("apps.integration.views.get_hybrid_rate", return_value="90.00"), \
             patch("apps.integration.tasks.expire_payment_request.apply_async"):
            
            start_time = time.time()
            self.resp = self.get({"sum": "1000", "method": "sbp"})
            end_time = time.time()
            
            print(f"\n[МЕТРИКА ТЕСТА] Время выполнения GET /api/v1/bank-details/: {end_time - start_time:.4f} сек")

    def test_status_200(self):
        self.assertEqual(self.resp.status_code, 200)

    def test_status_true_in_body(self):
        self.assertTrue(self.resp.data["status"])

    def test_result_present(self):
        self.assertIn("result", self.resp.data)

    def test_url_present(self):
        self.assertIn("url", self.resp.data)

    def test_amount_in_result(self):
        self.assertIn("amount", self.resp.data["result"])

    def test_rate_used_in_result(self):
        self.assertIn("rate_used", self.resp.data["result"])

    def test_payment_request_block_in_result(self):
        result = self.resp.data["result"]
        self.assertIn("payment_request", result)
        pr_info = result["payment_request"]
        self.assertIn("id", pr_info)
        self.assertIn("status", pr_info)

    def test_payment_request_status_is_pending(self):
        pr_info = self.resp.data["result"]["payment_request"]
        self.assertEqual(pr_info["status"], "pending")


# ===========================================================================
# 10. Курс провайдера — обработка ошибок
# ===========================================================================

class TestRateProviderErrors(BankDetailsExternalViewSetup):

    def test_rate_provider_exception_returns_400(self):
        with patch("apps.integration.views.get_hybrid_rate", side_effect=Exception("Network error")):
            resp = self.get({"sum": "1000", "method": "sbp"})
        self.assertEqual(resp.status_code, 400)
        self.assertIn("курса", str(resp.data).lower())

    def test_zero_rate_returns_400(self):
        with patch("apps.integration.views.get_hybrid_rate", return_value="0"):
            resp = self.get({"sum": "1000", "method": "sbp"})
        self.assertEqual(resp.status_code, 400)

    def test_negative_rate_returns_400(self):
        with patch("apps.integration.views.get_hybrid_rate", return_value="-5"):
            resp = self.get({"sum": "1000", "method": "sbp"})
        self.assertEqual(resp.status_code, 400)


# ===========================================================================
# 11. Выбор реквизита по last_used_at (ordering)
# ===========================================================================

class TestCandidateOrdering(BankDetailsExternalViewSetup):

    def test_least_recently_used_bd_selected(self):
        """
        Из двух реквизитов первым должен выбраться тот, у которого last_used_at
        меньше (т.е. наименее недавно использованный).
        self.bd помечаем «свежим» (future), bd2 остаётся «старым» — должен выбраться bd2.
        """
        owner2 = make_user(
            email="worker2@test.com",
            full_name="Worker Two",
            usdt_deposit=Decimal("500.00"),
        )
        bd2 = make_bank_details(owner2, phone_sbp="+79007654321")

        from django.utils import timezone
        # Ставим self.bd в будущее — он «самый свежий», должен быть в конце очереди
        BankDetails.objects.filter(pk=self.bd.pk).update(
            last_used_at=timezone.now() + timezone.timedelta(hours=1)
        )
        # bd2.last_used_at остаётся «now» — он в прошлом относительно self.bd

        with patch("apps.integration.views.get_hybrid_rate", return_value="90.00"), \
             patch("apps.integration.tasks.expire_payment_request.apply_async"):
            resp = self.get({"sum": "1000", "method": "sbp"})

        self.assertEqual(resp.status_code, 200)
        pr = PaymentRequest.objects.latest("created_at")
        # Ожидаем bd2 (у которого last_used_at меньше — «давно не использован»)
        self.assertEqual(pr.bank_details_id, bd2.pk)



# ===========================================================================
# 12. Количество активных заявок не ограничивает при безлимите
# ===========================================================================

class TestMultipleActivePayments(BankDetailsExternalViewSetup):

    def test_multiple_requests_different_amounts_all_succeed(self):
        """При max_limit=0 несколько заявок с разными суммами должны создаваться."""
        owner2 = make_user("w3@test.com", "Worker Three", usdt_deposit=Decimal("5000.00"))
        bd2 = make_bank_details(owner2, phone_sbp="+79001110000")

        for amount in ("500", "1000", "1500"):
            with patch("apps.integration.views.get_hybrid_rate", return_value="90.00"), \
                 patch("apps.integration.tasks.expire_payment_request.apply_async"):
                resp = self.get({"sum": amount, "method": "sbp"})
            self.assertEqual(resp.status_code, 200, f"Failed for amount={amount}")


# ===========================================================================
# 13. Подтверждение заявки (ConfirmPaymentDetailView)
# ===========================================================================

class TestConfirmPayment(BankDetailsExternalViewSetup):
    """
    Тесты для POST /api/v1/integration/confirm-payment/<uuid>/

    Сценарии:
    - Успешное подтверждение: статус, депозит, долг, worker_percent_at_confirm
    - Двойное подтверждение → 404
    - Несуществующая заявка → 404
    - Истёкшая заявка без force_expired → 400
    - Недостаточно средств на депозите → 400
    """

    CONFIRM_URL = "/api/v1/confirm-payment/{}/"

    def setUp(self):
        super().setUp()

        # Воркеру нужны деньги для подтверждения
        self.owner.percent = Decimal("5.00")
        self.owner.usdt_deposit = Decimal("1000.00")
        self.owner.usdt_debt = Decimal("100.00")
        self.owner.save()

        # Метод мерчанта: комиссия 8%
        self.method.payin_fee_pct = Decimal("8.00")
        self.method.save()

        # Создаём pending-заявку напрямую
        self.payment = PaymentRequest.objects.create(
            bank_details=self.bd,
            merchant=self.merchant,
            amount=Decimal("9000.00"),   # 9000 ₽, rate=90 → 100 USDT
            status="pending",
            method="sbp",
        )

    def _confirm(self, pk=None, user=None, extra_params=""):
        """Отправляем POST от имени воркера."""
        pk = pk or self.payment.payment_id
        url = self.CONFIRM_URL.format(pk)
        if extra_params:
            url = f"{url}?{extra_params}"
        worker = user or self.owner
        # force_authenticate устанавливает пользователя для всех последующих запросов
        self.client.force_authenticate(user=worker)
        with patch("apps.integration.views.get_hybrid_rate", return_value="90.00"), \
             patch("apps.integration.views.send_callback_task") as mock_cb:
            mock_cb.delay = MagicMock()
            resp = self.client.post(url)
        # Сбрасываем аутентификацию после запроса
        self.client.force_authenticate(user=None)
        return resp

    # ------------------------------------------------------------------
    # 13.1 Успешное подтверждение
    # ------------------------------------------------------------------

    def test_confirm_returns_200(self):
        resp = self._confirm()
        self.assertEqual(resp.status_code, 200, resp.data)

    def test_confirm_payment_status_becomes_paid(self):
        self._confirm()
        self.payment.refresh_from_db()
        self.assertEqual(self.payment.status, "paid")

    def test_confirm_payment_confirmed_flag_true(self):
        self._confirm()
        self.payment.refresh_from_db()
        self.assertTrue(self.payment.confirmed)

    def test_confirm_payment_confirmed_at_set(self):
        self._confirm()
        self.payment.refresh_from_db()
        self.assertIsNotNone(self.payment.confirmed_at)

    # ------------------------------------------------------------------
    # 13.2 worker_percent_at_confirm сохраняется
    # ------------------------------------------------------------------

    def test_worker_percent_at_confirm_saved(self):
        """Ключевой тест: снимок процента должен совпасть с worker.percent."""
        self._confirm()
        self.payment.refresh_from_db()
        self.assertEqual(
            self.payment.worker_percent_at_confirm,
            self.owner.percent,
            "worker_percent_at_confirm должен равняться проценту воркера на момент подтверждения"
        )

    def test_worker_percent_at_confirm_is_snapshot(self):
        """После изменения percent у воркера, снимок в заявке НЕ должен меняться."""
        self._confirm()
        # Меняем процент воркера ПОСЛЕ подтверждения
        self.owner.percent = Decimal("99.00")
        self.owner.save()
        # Перечитываем заявку — снимок не должен поменяться
        self.payment.refresh_from_db()
        self.assertNotEqual(
            self.payment.worker_percent_at_confirm,
            Decimal("99.00"),
            "Снимок процента не должен меняться при изменении user.percent"
        )
        self.assertEqual(self.payment.worker_percent_at_confirm, Decimal("5.00"))

    # ------------------------------------------------------------------
    # 13.3 Депозит и долг корректно пересчитываются
    # ------------------------------------------------------------------

    def test_confirm_worker_deposit_decreases(self):
        """
        amount=9000, rate=90 → usdt=100.
        worker_percent=5% → share_fiat=450, share_usdt=5.
        new_deposit = 1000 + 5 - 100 = 905.
        """
        initial = self.owner.usdt_deposit
        self._confirm()
        self.owner.refresh_from_db()
        self.assertLess(self.owner.usdt_deposit, initial)
        self.assertEqual(self.owner.usdt_deposit, Decimal("905.00"))

    def test_confirm_worker_debt_decreases(self):
        """usdt_debt = 100 - 100 = 0."""
        self._confirm()
        self.owner.refresh_from_db()
        self.assertEqual(self.owner.usdt_debt, Decimal("0.00"))

    def test_confirm_worker_share_accumulates(self):
        """worker_share += 450 ₽ (5% от 9000)."""
        before = Decimal(self.owner.worker_share or 0)
        self._confirm()
        self.owner.refresh_from_db()
        self.assertEqual(self.owner.worker_share, before + Decimal("450.00"))

    def test_confirm_merchant_balance_increases(self):
        """
        fee=8%: total_fee_usdt=8. merchant_income=100-8=92.
        """
        before = Decimal(self.merchant.balance or 0)
        self._confirm()
        self.merchant.refresh_from_db()
        self.assertGreater(self.merchant.balance, before)

    def test_confirm_response_contains_expected_fields(self):
        resp = self._confirm()
        for key in ("payment_id", "amount", "rate_used", "usdt_amount",
                    "worker_percent", "worker_share_fiat", "worker_deposit_after",
                    "worker_debt_after", "merchant_income_usdt", "platform_fee_usdt"):
            self.assertIn(key, resp.data, f"Ключ '{key}' отсутствует в ответе")

    def test_confirm_response_worker_percent_matches(self):
        resp = self._confirm()
        self.assertEqual(resp.data["worker_percent"], str(self.owner.percent))

    # ------------------------------------------------------------------
    # 13.4 Граничные случаи
    # ------------------------------------------------------------------

    def test_double_confirm_returns_404(self):
        """Второе подтверждение той же заявки → 404 (status != pending)."""
        self._confirm()
        resp = self._confirm()
        self.assertEqual(resp.status_code, 404)

    def test_confirm_nonexistent_payment_returns_404(self):
        """Несуществующий UUID → 404."""
        import uuid
        resp = self._confirm(pk=uuid.uuid4())
        self.assertEqual(resp.status_code, 404)

    def test_expired_payment_returns_400_without_force(self):
        """Истёкшая заявка без force_expired → 400 с кодом 'expired'."""
        from django.utils import timezone
        from datetime import timedelta
        self.payment.expires_at = timezone.now() - timedelta(minutes=5)
        self.payment.save()
        resp = self._confirm()
        self.assertEqual(resp.status_code, 400)
        self.assertEqual(resp.data.get("code"), "expired")

    def test_expired_payment_with_force_succeeds(self):
        """Истёкшая заявка С force_expired=true → 200."""
        from django.utils import timezone
        from datetime import timedelta
        self.payment.expires_at = timezone.now() - timedelta(minutes=5)
        self.payment.save()
        resp = self._confirm(extra_params="force_expired=true")
        self.assertEqual(resp.status_code, 200)

    def test_insufficient_deposit_returns_400(self):
        """Если депозит воркера меньше чем (usdt_amount - worker_share) → 400."""
        # usdt_amount = 100, worker_share_usdt = 5
        # Ставим deposit = 50 → new_deposit = 50+5-100 = -45 → ошибка
        self.owner.usdt_deposit = Decimal("50.00")
        self.owner.save()
        resp = self._confirm()
        self.assertEqual(resp.status_code, 400)
        self.assertIn("депозит", resp.data.get("detail", "").lower())

    def test_unauthenticated_returns_401(self):
        """Без токена → 401."""
        url = self.CONFIRM_URL.format(self.payment.payment_id)
        resp = self.client.post(url)
        self.assertIn(resp.status_code, (401, 403))
