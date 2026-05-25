from .models import PaymentRequest
from .models import Merchant, MerchantMethod

default_merchant = Merchant.objects.first()         # или create(...)
default_method   = MerchantMethod.objects.first()   # или create...

for p in PaymentRequest.objects.filter(merchant__isnull=True):
    p.merchant = default_merchant
    p.method   = default_method
    p.rate     = 0        # или fetch_rate(...)
    p.save(update_fields=["merchant", "method", "rate"])
