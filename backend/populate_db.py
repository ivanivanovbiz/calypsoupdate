import os
import django
import random
from decimal import Decimal
import uuid
import uuid
from django.utils import timezone
from datetime import timedelta

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'core.settings')
django.setup()

from apps.users.models import User, BankDetails
from apps.integration.models import PaymentRequest, Merchant, MerchantMethod, MethodType

def populate_db(num_users=100, bd_per_user=5, requests_per_bd=5):
    print("Создаем мерчантов и методы...")
    try:
        mt_sbp, _ = MethodType.objects.get_or_create(slug="sbp", defaults={"name": "СБП"})
        mt_c2c, _ = MethodType.objects.get_or_create(slug="c2c", defaults={"name": "Перевод на карту"})
    except Exception as e:
        print("Ошибка MethodType:", e)
        return

    merchant_user, _ = User.objects.get_or_create(
        email="merchant@test.com",
        defaults={"full_name": "Test Merchant User", "role": "merchant"}
    )
    
    mm, _ = MerchantMethod.objects.get_or_create(
        display_name="Test Base Method",
        defaults={"rate_provider": "hybrid"}
    )
    mm.method_types.add(mt_sbp, mt_c2c)
    
    merchant, _ = Merchant.objects.get_or_create(
        user=merchant_user,
        defaults={"name": "Test Load Merchant", "secret_key": "test_load_secret", "method": mm}
    )
    
    print(f"Создаем {num_users} воркеров...")
    users = []
    for i in range(num_users):
        user_name = f"loadworker_{uuid.uuid4().hex[:8]}"
        users.append(User(
            full_name=user_name,
            email=f"{user_name}@test.com",
            role="worker",
            is_online=True,
            usdt_deposit=Decimal("10000.00")
        ))
    User.objects.bulk_create(users)
    users = list(User.objects.filter(email__contains="loadworker_"))

    print("Создаем реквизиты...")
    bds = []
    for u in users:
        for _ in range(bd_per_user):
            is_sbp = random.choice([True, False])
            bds.append(BankDetails(
                user=u,
                status=True,
                is_deleted=False,
                txn_min_limit=Decimal("100.00"),
                txn_max_limit=Decimal("50000.00"),
                max_limit=Decimal(random.choice(["100000.00", "500000.00", "0.00"])),
                phone_sbp=f"+7900{random.randint(100000, 999999)}" if is_sbp else "",
                card_number=f"4276{random.randint(100000000000, 999999999999)}" if not is_sbp else "",
                bank_name="Sber",
                limit_fill=Decimal("0.00")
            ))
    BankDetails.objects.bulk_create(bds)
    all_bds = list(BankDetails.objects.filter(user__in=users))

    print("Создаем PaymentRequests (active_load)...")
    prs = []
    for bd in all_bds:
        for _ in range(requests_per_bd):
            prs.append(PaymentRequest(
                merchant=merchant,
                method="sbp" if bd.phone_sbp else "c2c",
                bank_details=bd,
                amount=Decimal(str(random.randint(100, 5000))),
                status="pending",
                expires_at=timezone.now() + timedelta(minutes=15)
            ))
    PaymentRequest.objects.bulk_create(prs)

    print("Рассчитываем денормализованный active_load для реквизитов...")
    from apps.integration.signals import sync_bank_details_active_load
    for bd in all_bds:
        sync_bank_details_active_load(bd.pk)

    print(f"Готово! Создано Пользователей: {User.objects.count()}, Реквизитов: {BankDetails.objects.count()}, Заявок: {PaymentRequest.objects.count()}")

if __name__ == '__main__':
    populate_db()
