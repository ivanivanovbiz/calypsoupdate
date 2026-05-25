from tronpy import Tron
from tronpy.keys import PrivateKey
import requests.exceptions
from decimal import Decimal
from apps.wallet.models import CryptoTransaction
# import secrets

tron = Tron(network='nile')

def create_tron_wallet():
    private_key = PrivateKey.random()
    address = private_key.public_key.to_base58check_address()
    return address, str(private_key)


def activate_wallet(wallet_address: str, admin_private_key_hex: str, amount_trx: float = 1.0) -> dict:
    
    try:

        admin_pk = PrivateKey(bytes.fromhex(admin_private_key_hex))
        
        admin_wallet_address = admin_pk.public_key.to_base58check_address()

        amount_sun = int(amount_trx )

        admin_balance_sun = tron.get_account_balance(admin_wallet_address)
        if admin_balance_sun < amount_sun:
            return {
                "success": False,
                "message": f"Недостаточно TRX на административном кошельке {admin_wallet_address} для активации. "
                           f"Необходимо: {amount_trx} TRX, Доступно: {admin_balance_sun } TRX."
            }

        txn = (
            tron.trx.transfer(admin_wallet_address, wallet_address, amount_sun)
            .build()
            .sign(admin_pk)
        )

        result = txn.broadcast().wait() 

        if result and result.get('result', False):
            return {
                "success": True,
                "transaction_id": result.get('id'),
                "message": f"Кошелек {wallet_address} успешно активирован. "
                           f"ID транзакции: {result.get('id')}"
            }
        else:
            return {
                "success": False,
                "message": f"Ошибка активации кошелька {wallet_address}. "
                           f"Результат транзакции: {result}",
                "transaction_result": result 
            }

    except requests.exceptions.ConnectionError as e:
        return {
            "success": False,
            "message": f"Ошибка сетевого соединения с нодой TRON: {e}. Пожалуйста, попробуйте позже."
        }
    except ValueError as e: 
        return {
            "success": False,
            "message": f"Ошибка входных данных (возможно, некорректный приватный ключ): {e}"
        }
    except Exception as e:
        return {
            "success": False,
            "message": f"Произошла непредвиденная ошибка при активации кошелька: {e}"
        }

def transfer_usdt(from_wallet, to_address: str, amount: Decimal) -> str:
    contract_address = "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf"
    contract = tron.get_contract(contract_address)

    private_key = from_wallet.decrypt_private_key()
    pk = PrivateKey(bytes.fromhex(private_key))

    txn = (
        contract.functions.transfer(
            to_address, int(amount * 1_000_000))
        .with_owner(from_wallet.address)
        .fee_limit(10_000_000)
        .build()
        .sign(pk)
    )
    result = txn.broadcast()

    # Логируем в БД
    CryptoTransaction.objects.create(
        sender=from_wallet.user,
        recipient=None,
        amount=int(amount * 1_000_000),
        actions='translation',
        tx_hash=result['txid'],
        status='success'
    )
    return result['txid']