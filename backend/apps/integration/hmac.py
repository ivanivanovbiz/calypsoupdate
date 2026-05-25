# auth/hmac.py
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed
from .models import Merchant
from .signature import is_valid_signature

class HMACMerchantAuth(BaseAuthentication):
    keyword = "ApiKey"   

    def authenticate(self, request):
        api_key = request.headers.get("X-Api-Key")
        if not api_key:
            raise AuthenticationFailed("X-Api-Key header missing")

        try:
            merchant = Merchant.objects.get(api_key=api_key)
        except Merchant.DoesNotExist:
            raise AuthenticationFailed("Unknown merchant")

        if not is_valid_signature(request, merchant.secret_key):
            raise AuthenticationFailed("Bad or expired signature")

        # Успех → возвращаем пользователя (или merchant.user)
        return (merchant.user, None)
