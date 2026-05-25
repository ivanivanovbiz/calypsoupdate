from typing import Any, Optional


SENSITIVE_KEYS = {
    "authorization",
    "api_key",
    "apikey",
    "callback_secret",
    "secret",
    "token",
    "access_token",
    "refresh_token",
    "signature",
    "x-signature",
    "password",
    "cvv",
}

CARD_KEYS = {"card", "card_number", "cardnumber", "number", "pan"}


def mask_secret(value: Optional[Any], prefix: int = 10, suffix: int = 6) -> Optional[str]:
    if value is None:
        return None
    text = str(value)
    if not text:
        return text
    if len(text) <= prefix + suffix:
        return f"{text[:3]}***len={len(text)}"
    return f"{text[:prefix]}...{text[-suffix:]} (len={len(text)})"


def mask_card(value: Optional[Any]) -> Optional[str]:
    if value is None:
        return None
    digits = str(value)
    if len(digits) <= 8:
        return "***"
    return f"{digits[:6]}***{digits[-4:]}"


def redact_payload(payload: Any) -> Any:
    if isinstance(payload, dict):
        redacted = {}
        for key, value in payload.items():
            normalized_key = str(key).replace("_", "").replace("-", "").lower()
            lower_key = str(key).lower()

            if lower_key in SENSITIVE_KEYS or normalized_key in SENSITIVE_KEYS:
                redacted[key] = "***"
            elif lower_key == "card" and isinstance(value, dict):
                redacted[key] = redact_payload(value)
            elif normalized_key in CARD_KEYS:
                redacted[key] = mask_card(value)
            else:
                redacted[key] = redact_payload(value)
        return redacted

    if isinstance(payload, list):
        return [redact_payload(item) for item in payload]

    return payload
