import requests
from bs4 import BeautifulSoup
import time, json, hashlib, hmac
from urllib.parse import urlparse, urlencode
from decimal import Decimal

PROVIDER_CHOICES = ("rapira", "bybit", "hybrid", "rapirared", "rapiragreen")
RAPIRA_RATE_PROVIDERS = {"rapirared": "askPrice", "rapiragreen": "bidPrice"}


def _to_decimal(val) -> Decimal:
    """Вспомогательная функция для преобразования строки в Decimal."""
    return Decimal(str(val).replace(" ", "").replace(",", ".")).quantize(Decimal("0.01"))


def _get_rapira_orderbook_rate(provider: str) -> Decimal:
    field = RAPIRA_RATE_PROVIDERS[provider]
    resp = requests.get("https://api.rapira.net/open/market/rates", timeout=7)
    resp.raise_for_status()

    payload = resp.json()
    markets = payload.get("data", payload) if isinstance(payload, dict) else payload
    if not isinstance(markets, list):
        raise ValueError("Rapira вернула неизвестный формат курса")

    market = next(
        (
            item for item in markets
            if isinstance(item, dict)
            and str(item.get("symbol", "")).upper() == "USDT/RUB"
        ),
        None,
    )
    if not market or market.get(field) is None:
        raise ValueError(f"Rapira не вернула {field} для USDT/RUB")

    return _to_decimal(market[field])


def get_hybrid_rate(provider: str = "rapira") -> Decimal:
    """
    Возвращает Decimal-курс для провайдера курса.
    rapirared/rapiragreen берутся напрямую из стакана Rapira.
    """
    provider = str(provider or "rapira").lower()
    if provider not in PROVIDER_CHOICES:
        raise ValueError("Неверный провайдер курса")

    # Проверяем кэш
    from django.core.cache import cache
    cache_key = f"hybrid_rate:{provider}"
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    if provider in RAPIRA_RATE_PROVIDERS:
        rate = _get_rapira_orderbook_rate(provider)
        cache.set(cache_key, rate, timeout=10)
        return rate

    url = "https://hybrid-rate.com/"
    headers = {"User-Agent": "Mozilla/5.0"}

    resp = requests.get(url, headers=headers, timeout=7)
    resp.raise_for_status()

    soup = BeautifulSoup(resp.text, "html.parser")
    if provider == "rapira":
        val = soup.find("span", id="rapira-rate").get_text(strip=True)
    elif provider == "bybit":
        val = soup.find("span", id="bybit-rate").get_text(strip=True)
    else:
        val = soup.find("span", id="hybrid-rate").get_text(strip=True)

    rate = _to_decimal(val)
    cache.set(cache_key, rate, timeout=30)
    return rate

# sdk/signing.py  (пример Python-SDK)


def make_signature(secret_hex: str, method: str, url: str, *, params=None, body_obj=None):
    parsed = urlparse(url)
    path   = parsed.path
    query  = urlencode(sorted((params or {}).items()))
    body   = b"" if body_obj is None else json.dumps(body_obj, separators=(",", ":")).encode()
    ts     = str(int(time.time()))

    canonical = "\n".join([
        method.upper(),
        path,
        query,
        ts,
        hashlib.sha256(body).hexdigest()
    ])
    sign = hmac.new(bytes.fromhex(secret_hex), canonical.encode(), hashlib.sha256).hexdigest()
    return sign, ts
