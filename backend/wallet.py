# Создать новый TRON-кошелёк (MAINNET)
from tronpy.keys import PrivateKey

key = PrivateKey.random()
PRIVATE_KEY_HEX = key.hex()                                   # сохрани в ENV: TRON_PRIVATE_KEY
ADDRESS_BASE58 = key.public_key.to_base58check_address()      # это твой TRON_RECEIVE_ADDRESS

print("ADDR:", ADDRESS_BASE58)
print("PRIV:", PRIVATE_KEY_HEX)
