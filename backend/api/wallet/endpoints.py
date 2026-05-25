from rest_framework.routers import DefaultRouter
from django.urls import path, include

from .views import (WalletBalanceView,
                    # SendCryptoView,
                    SendUSDTView,
                    CryptoTransactionViewSet,
                    WithdrawalRequestViewSet,
                    UsdtTransactionViewSet,
                    DepositViewSet
                    )

router = DefaultRouter()
router.register(r"deposits", DepositViewSet, basename="deposits")

router.register(r'transactions', CryptoTransactionViewSet,
                basename='crypto-transaction')
router.register(r'withdrawals', WithdrawalRequestViewSet,
                basename='withdrawal')
router.register('usdt_transactions_request', UsdtTransactionViewSet,
                basename='usdt-transaction')
urlpatterns = [
    path('balance/', WalletBalanceView.as_view(), name='wallet-balance'),
    # path('send/', SendCryptoView.as_view(), name='send-crypto'),
    path('send-usdt/', SendUSDTView.as_view(), name='send-usdt'),
    path('', include(router.urls)),
]
