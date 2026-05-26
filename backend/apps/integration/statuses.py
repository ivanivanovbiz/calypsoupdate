SUCCESS_PAYMENT_STATUSES = {
    "paid",
    "finished",
    "success",
    "successful",
    "succeeded",
    "completed",
    "confirmed",
    "approved",
}

EXPIRABLE_PAYMENT_STATUSES = {
    "pending",
    "checking",
    "process",
    "processing",
    "created",
    "in_check",
    "new",
}


def normalize_status(status):
    return str(status or "").strip().lower()


def is_success_status(status):
    return normalize_status(status) in SUCCESS_PAYMENT_STATUSES


def is_expirable_status(status):
    return normalize_status(status) in EXPIRABLE_PAYMENT_STATUSES
