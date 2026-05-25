from rest_framework import permissions
from django.contrib.auth import get_user_model
from apps.users.models import AllowedIP
from apps.users.models import User
from apps.integration.models import Merchant
import logging

logger = logging.getLogger(__name__)


class IsAdminRole(permissions.BasePermission):
    def has_permission(self, request, view):
        # return request.user and request.user.is_authenticated and request.user.role == 'admin' and request.user.role == 'superadmin'
        return (
        request.user
        and request.user.is_authenticated
        and (request.user.role == 'admin' or request.user.role == 'superadmin')
        )
    
class IsRoleAndAllowedIP(permissions.BasePermission):
    def has_permission(self, request, view):
        email = request.data.get('email')
        if not email:
            return False

        try:
            user = User.objects.get(email=email)
        except User.DoesNotExist:
            return False

        x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
        if x_forwarded_for:
            request_ip = x_forwarded_for.split(',')[0].strip()
        else:
            request_ip = request.META.get('REMOTE_ADDR')

        print("Request IP:", request_ip)
        logger.info(f"Request IP: {request_ip}")

        allowed_ip_obj = AllowedIP.objects.filter(user=user).first()
        if not allowed_ip_obj:
            return False

        print("Allowed IP:", allowed_ip_obj.ip_adress)
        logger.info(f"Allowed IP: {allowed_ip_obj.ip_adress}")

        if allowed_ip_obj.ip_adress != request_ip:
            return False

        return True



class IsMerchant(permissions.BasePermission):
    """
    Авторизация мерчанта по X-Merchant-Id и X-Signature (HMAC SHA256).
    """
    def has_permission(self, request, view):
        return request.user and request.user.is_authenticated and request.user.role == 'merchant'

class IsPartner(permissions.BasePermission):
    """
    Доступ только для партнеров.
    """
    def has_permission(self, request, view):
        return request.user and request.user.is_authenticated and request.user.role == 'partner'