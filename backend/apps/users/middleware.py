# users/middleware.py
import logging
from django.utils.timezone import now
from user_agents import parse
from .models import LoginLog
import geoip2.database
import os

logger = logging.getLogger('user_actions')


class UserActionLoggingMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        ip = get_client_ip(request)
        ua_string = request.META.get('HTTP_USER_AGENT', '')
        user_agent = parse(ua_string)

        # лог запроса
        user = getattr(request, 'user', None)
        logger.info(
            f"[REQUEST] {request.method} {request.get_full_path()} "
            f"IP={ip} User={user if user and user.is_authenticated else 'Anon'} "
            f"UA='{ua_string}' at {now()}"
        )

        import time
        start_time = time.time()
        
        response = self.get_response(request)
        
        elapsed_sec = time.time() - start_time
        
        response_body = ""
        # Проверяем, что ответ не потоковый, и пытаемся декодировать тело
        if not getattr(response, 'streaming', False):
            try:
                response_body = response.content.decode('utf-8')
            except (UnicodeDecodeError, AttributeError):
                response_body = "<Binary or no content>"

        # лог ответа
        logger.info(
            f"[RESPONSE] {request.method} {request.get_full_path()} "
            f"Status={response.status_code} "
            f"User={user if user and user.is_authenticated else 'Anon'} "
            f"Duration={elapsed_sec:.4f}s"
            # f"Body='{response_body}'"
        )

        return response


def get_client_ip(request):
    x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
    return x_forwarded_for.split(',')[0] if x_forwarded_for else request.META.get('REMOTE_ADDR')


def log_authentication(user, request, status='success'):
    ip = get_client_ip(request)
    ua_string = request.META.get('HTTP_USER_AGENT', '')
    user_agent = parse(ua_string)

    device = user_agent.device.family
    browser = f"{user_agent.browser.family} {user_agent.browser.version_string}"
    os_name = f"{user_agent.os.family} {user_agent.os.version_string}"

    location = None
    try:
        reader = geoip2.database.Reader(os.path.join('geoip', 'GeoLite2-City.mmdb'))
        response = reader.city(ip)
        location = f"{response.country.name}, {response.city.name}"
    except Exception:
        location = "Неизвестно"

    LoginLog.objects.create(
        user=user,
        ip_address=ip,
        user_agent=ua_string,
        device=device,
        browser=browser,
        os=os_name,
        location=location,
        status=status
    )
