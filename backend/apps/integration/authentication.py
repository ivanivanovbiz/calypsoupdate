# api/authentication.py
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed, PermissionDenied
from rest_framework.permissions import BasePermission
from .models import APIToken

class APITokenAuthentication(BaseAuthentication):
    """
    Custom authentication class for API tokens.
    Expects Authorization: Bearer <token_key> in headers.
    """
    def authenticate(self, request):
        auth_header = request.META.get('HTTP_AUTHORIZATION', '')
        if not auth_header:
            return None

        parts = auth_header.split()
        if parts[0].lower() != 'bearer':
            return None
        if len(parts) == 1:
            raise AuthenticationFailed('Invalid token header. No credentials provided.')
        if len(parts) > 2:
            raise AuthenticationFailed('Invalid token header. Token string should not contain spaces.')

        token_key = parts[1]

        try:
            token = APIToken.objects.select_related('user').get(key=token_key)
        except APIToken.DoesNotExist:
            raise AuthenticationFailed('Invalid API token.')

        # if not token.user.is_active:
        #     raise AuthenticationFailed('User associated with token is inactive.')
        
        # Attach the token object to the request for permission checks
        request.api_token = token 
        return (token.user, None) # (user, auth) tuple



class HasAPITokenScope(BasePermission):
    """
    Custom permission to check if the API token has the required scopes.
    Requires APITokenAuthentication to be used first.
    """
    def has_permission(self, request, view):
        if not hasattr(request, 'api_token') or not isinstance(request.api_token, APIToken):
            # If APITokenAuthentication wasn't used or failed, deny permission.
            # This permission should be used after APITokenAuthentication.
            raise PermissionDenied("API token authentication required.")

        # Get required scopes from the view (e.g., view.required_scopes = ['read_bank_details'])
        required_scopes = getattr(view, 'required_scopes', None)

        if not required_scopes:
            # If no scopes are defined for the view, allow access if token is valid.
            return True

        # Check if the token has all required scopes
        for scope in required_scopes:
            if scope not in request.api_token.scopes:
                raise PermissionDenied(f"API token does not have '{scope}' scope.")
        return True