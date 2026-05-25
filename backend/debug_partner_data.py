import os
import django

# Set up Django environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'core.settings')
django.setup()

from apps.integration.models import Partner, PartnerTransaction, PartnerMethod
from apps.users.models import User

print("--- Partners ---")
partners = Partner.objects.all()
for p in partners:
    print(f"Partner: {p.name}, User: {p.user.email if p.user else 'None'}, Active: {p.is_active}")

print("\n--- Partner Methods ---")
methods = PartnerMethod.objects.all()
for m in methods:
    print(f"Method: {m.display_name}, Partner: {m.partner.name if m.partner else 'None'}, Active: {m.is_active}")

print("\n--- Partner Transactions ---")
txs = PartnerTransaction.objects.all()
print(f"Total Transactions: {txs.count()}")
for tx in txs[:10]:
    print(f"ID: {tx.id}, Partner Method: {tx.partner_method.display_name}, PR Status: {tx.payment_request.status}")
