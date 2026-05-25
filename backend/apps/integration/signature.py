# utils/signature.py
import time, hmac, hashlib

WINDOW = 300  # ±5 минут

def canonical_string(request):
    query = request.META.get("QUERY_STRING", "")
    body_hash = hashlib.sha256(request.body).hexdigest() if request.body else ""
    return "\n".join([
        request.method.upper(),
        request.path,
        query,
        request.headers.get("X-Timestamp", ""),
        body_hash
    ])

def is_valid_signature(request, secret_hex: str) -> bool:
    ts = request.headers.get("X-Timestamp")
    if not ts or abs(time.time() - int(ts)) > WINDOW:
        return False                   # старый/будущий запрос

    expected = hmac.new(
        bytes.fromhex(secret_hex),
        canonical_string(request).encode(),
        hashlib.sha256
    ).hexdigest()

    return hmac.compare_digest(expected, request.headers.get("X-Signature", ""))
