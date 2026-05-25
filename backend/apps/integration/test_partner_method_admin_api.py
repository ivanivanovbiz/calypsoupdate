from decimal import Decimal
from unittest.mock import patch
import itertools

from django.test import TestCase
from rest_framework.test import APIClient

from apps.integration.models import MethodType, Partner, PartnerMethod
from apps.users.models import User


_wallet_counter = itertools.count(1)


def _fake_create_tron_wallet():
    n = next(_wallet_counter)
    return f"TFake{n:029d}", f"{n:064x}"


_FAKE_TX = {"success": True, "transaction_id": "fakeid"}


class PartnerMethodAdminApiTests(TestCase):
    URL = "/api/v1/admin/partner-methods/"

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
            email="admin-partner-method@test.com",
            password="testpass",
        )
        self.admin.role = "superadmin"
        self.admin.save()
        self.client.force_authenticate(self.admin)

        self.sbp_type, _ = MethodType.objects.get_or_create(slug="sbp", defaults={"name": "SBP"})
        self.c2c_type, _ = MethodType.objects.get_or_create(slug="c2c", defaults={"name": "C2C"})

        partner_user = User.objects.create_user(
            full_name="Partner Method User",
            email="partner-method@test.com",
            password="testpass",
        )
        partner_user.role = "partner"
        partner_user.save()

        self.partner = Partner.objects.create(user=partner_user, name="Beta Partner")

        self.partner_method = PartnerMethod.objects.create(
            partner=self.partner,
            display_name="Beta Multi",
            currency="RUB",
            commission_pct=Decimal("1.20"),
            adapter_type="aggrepay",
            adapter_config={"flow": "v2", "merchantId": "merchant-001"},
        )
        self.partner_method.method_types.add(self.sbp_type, self.c2c_type)

    def test_list_includes_frontend_friendly_method_fields(self):
        response = self.client.get(self.URL)
        self.assertEqual(response.status_code, 200)
        item = response.data[0]

        self.assertEqual(item["method_type_codes"], ["c2c", "sbp"])
        self.assertEqual(item["method_type_names"], ["C2C", "SBP"])
        self.assertEqual(item["display_label"], "Beta Multi")
        self.assertEqual(item["adapter_type"], "aggrepay")
        self.assertEqual(item["adapter_config"], {"flow": "v2", "merchantId": "merchant-001"})

    def test_create_accepts_method_type_slugs(self):
        payload = {
            "partner": self.partner.id,
            "display_name": "Slug Based Method",
            "currency": "RUB",
            "commission_pct": "0.90",
            "method_type_slugs": ["c2c", "sbp"],
            "adapter_type": "aggrepay",
            "adapter_config": {"flow": "v2", "merchantId": "merchant-002"},
        }

        response = self.client.post(self.URL, payload, format="json")
        self.assertEqual(response.status_code, 201)

        created = PartnerMethod.objects.get(id=response.data["id"])
        self.assertEqual(
            list(created.method_types.order_by("slug").values_list("slug", flat=True)),
            ["c2c", "sbp"],
        )
        self.assertEqual(created.adapter_type, "aggrepay")
        self.assertEqual(created.adapter_config, {"flow": "v2", "merchantId": "merchant-002"})
