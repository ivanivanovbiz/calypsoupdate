# apps/wallet/signals.py (или где у вас находится этот сигнал)

from django.db.models.signals import post_save
from django.dispatch import receiver
from apps.users.models import User 
from .models import Wallet
from .utils import create_tron_wallet, activate_wallet 
from django.conf import settings
import logging


logger = logging.getLogger(__name__)

@receiver(post_save, sender=User)
def create_wallet_for_user(sender, instance, created, **kwargs):
    if created and not hasattr(instance, 'wallet'):
        try:
            address, private_key_hex = create_tron_wallet() 

            wallet = Wallet(user=instance, address=address, role='worker') 
            wallet.set_private_key(private_key_hex) 
            print(private_key_hex)
            wallet.save()
            logger.info(f"Кошелек успешно создан для пользователя {instance.username}: {wallet.address}")

            admin_private_key_hex = 'c08a314be4206d3a3b6b548aecbb356f5f5a8b641e42f4a87dfded67e3107d02'

            if not admin_private_key_hex:
                logger.error("Ошибка: ADMIN_PRIVATE_KEY_NILE не определен в настройках Django. Активация кошелька невозможна.")
                return 

            tx_result = activate_wallet(wallet.address, admin_private_key_hex, amount_trx=1) 

            if tx_result["success"]:
                logger.info(f"Кошелек {wallet.address} успешно активирован. ID транзакции: {tx_result['transaction_id']}")
            else:
                logger.error(f"Не удалось активировать кошелек {wallet.address}: {tx_result['message']}. Результат: {tx_result.get('transaction_result', 'N/A')}")

        except Exception as e:
            logger.exception(f"Произошла ошибка при создании/активации кошелька для пользователя {instance.username}: {e}")