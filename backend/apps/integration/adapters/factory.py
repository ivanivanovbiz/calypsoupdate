from apps.integration.models import PartnerMethod

def get_adapter(partner_method: PartnerMethod):
    """
    Фабрика для получения нужного адаптера по типу.
    """
    adapter_type = partner_method.adapter_type
    
    if adapter_type == 'standard':
        from .standard import StandardAdapter
        return StandardAdapter(partner_method)
        
    elif adapter_type == 'aggrepay':
        from .aggrepay import AggrepayAdapter
        return AggrepayAdapter(partner_method)

    elif adapter_type == 'pulsar':
        from .pulsar import PulsarAdapter
        return PulsarAdapter(partner_method)
        
    # По умолчанию фолбэк на старый стандарт для безопасности
    from .standard import StandardAdapter
    return StandardAdapter(partner_method)
