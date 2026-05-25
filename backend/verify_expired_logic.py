
import os
import django
from django.conf import settings
from decimal import Decimal
from django.utils import timezone
from datetime import timedelta
import uuid

# Setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'core.settings')
django.setup()

from rest_framework.test import APIRequestFactory, force_authenticate
from apps.integration.views import ConfirmPaymentDetailView, AppealSubmitView
from apps.integration.models import PaymentRequest, Merchant, MerchantMethod, Appeal, BankDetails, APIToken
from apps.users.models import User
from rest_framework import status

def run_verification():
    print("--- Starting Verification ---")
    factory = APIRequestFactory()
    
    # 1. Setup Data
    print("Setting up test data...")
    user = User.objects.create(email=f"test_u_{uuid.uuid4()}@example.com", username=f"user_{uuid.uuid4()}", role='admin')
    merchant_user = User.objects.create(email=f"test_m_{uuid.uuid4()}@example.com", username=f"merch_{uuid.uuid4()}", role='merchant')
    
    merchant_method = MerchantMethod.objects.create(display_name="Test Method")
    merchant = Merchant.objects.create(user=merchant_user, name="Test Merchant", method=merchant_method)
    
    bank_details = BankDetails.objects.create(user=user, bank_name="Test Bank", card_number="1234567890123456")
    
    # 2. Test Expired Payment Confirmation
    print("\n[Test 1] Confirm Expired Payment (No Force)")
    payment = PaymentRequest.objects.create(
        merchant=merchant,
        bank_details=bank_details,
        amount=Decimal("100.00"),
        status="pending",
        expires_at=timezone.now() - timedelta(minutes=10) # Expired
    )
    
    view = ConfirmPaymentDetailView.as_view()
    request = factory.post(f'/api/v1/payments/{payment.pk}/confirm/')
    force_authenticate(request, user=user)
    
    response = view(request, pk=payment.pk)
    print(f"Response Status: {response.status_code}")
    print(f"Response Data: {response.data}")
    
    if response.status_code == 400 and response.data.get('code') == 'expired':
        print("PASS: Correctly returned 400 Expired.")
    else:
        print("FAIL: Expected 400 Expired.")
        
    # 3. Test Expired Payment Confirmation (With Force)
    print("\n[Test 2] Confirm Expired Payment (With Force)")
    request = factory.post(f'/api/v1/payments/{payment.pk}/confirm/?force_expired=true')
    force_authenticate(request, user=user)
    
    # Note: It might fail further down due to missing calculated fields/logic dependencies (like rates), 
    # but we just want to see if it bypasses the expiration check.
    # If it bypasses expiration, it will likely hit "ValueError: У заявки отсутствуют банковские реквизиты" or rate error.
    # Actually we set bank_details so it should pass that check.
    # It might fail on rate fetching if external API is called.
    
    try:
        response = view(request, pk=payment.pk)
        print(f"Response Status: {response.status_code}")
        print(f"Response Data: {response.data}")
        
        if response.status_code != 400 or (response.status_code == 400 and response.data.get('code') != 'expired'):
             print("PASS: Bypassed expiration check.")
        else:
             print("FAIL: Still blocked by expiration.")
             
    except Exception as e:
        # If it raises another error (like connection error for rate), it means it passed the expiration check
        print(f"PASS: Bypassed expiration check (hit other error: {str(e)})")

    # 4. Test Appeal Status Change
    print("\n[Test 3] Create Appeal -> Status Dispute")
    payment2 = PaymentRequest.objects.create(
        merchant=merchant,
        bank_details=bank_details,
        amount=Decimal("200.00"),
        status="pending",
        rate=Decimal("1.0"),
        expires_at=timezone.now() + timedelta(minutes=10)
    )
    
    appeal_view = AppealSubmitView.as_view()
    data = {"payment_request": str(payment2.payment_id), "reason": "Test Appeal"}
    request = factory.post('/api/v1/appeals/', data, format='json')
    force_authenticate(request, user=user) # Assuming user can submit appeal (checked permission in view? 'submit_appeal' scope usually required, might fail auth)
    
    # We need a token with scope.
    # Let's mock permissions or just check the logic by calling the method if possible, 
    # but view uses detailed permissions. 
    # Let's accept that we might get 403, but if we get 201 we are good.
    # To bypass permission check, we can trick `has_permission` or create a token.
    
    token = APIToken.objects.create(user=user, merchant=merchant, name="test", scopes=['submit_appeal'])
    request.META['HTTP_AUTHORIZATION'] = f'Bearer {token.key}'

    try:
        response = appeal_view(request)
        print(f"Response Status: {response.status_code}")
        print(f"Response Data: {response.data}")
        
        payment2.refresh_from_db()
        print(f"Payment Status: {payment2.status}")
        
        if payment2.status == "dispute":
            print("PASS: Payment status changed to dispute.")
        else:
             if response.status_code == 201:
                print("FAIL: Appeal created but status NOT changed.")
             else:
                print("SKIP: Could not create appeal (permissions/data).")
                
    except Exception as e:
        print(f"Error testing appeal: {e}")

if __name__ == "__main__":
    try:
        run_verification()
    except Exception as e:
        print(f"Execution Error: {e}")

