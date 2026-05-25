from decimal import Decimal
from typing import Any, Dict, Optional


class BasePartnerAdapter:
    """
    Base adapter interface for partner integrations.
    """

    def __init__(self, partner_method):
        self.partner_method = partner_method
        partner = getattr(partner_method, "partner", None)
        partner_config = getattr(partner, "adapter_config", None) or {}
        method_config = partner_method.adapter_config or {}
        self.config = {**partner_config, **method_config}

    def create_payment(self, amount: Decimal, method: str, **kwargs) -> Dict[str, Any]:
        """
        Create a payment on the partner side.
        """
        raise NotImplementedError("Adapter must implement create_payment().")

    def get_status(self, partner_transaction) -> str:
        """
        Poll partner status for an existing transaction.
        """
        raise NotImplementedError("Adapter must implement get_status().")

    def handle_webhook(self, request) -> Dict[str, Any]:
        """
        Validate and normalize an inbound partner webhook.
        """
        raise NotImplementedError("Adapter must implement handle_webhook().")

    def submit_appeal(
        self,
        partner_transaction,
        reason: str,
        amount: Optional[Decimal] = None,
        **kwargs,
    ) -> Dict[str, Any]:
        """
        Submit an appeal/dispute to the partner side.

        Expected response shape:
        {
            "status": True/False,
            "payload": dict|list|str|None,
            "error": "message if status=False",
            "http_status": int|None
        }
        """
        raise NotImplementedError("Adapter must implement submit_appeal().")
