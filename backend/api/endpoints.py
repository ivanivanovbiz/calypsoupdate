from rest_framework import routers
from django.urls import include, path

from .tg_notifications.endpoints import urlpatterns as notifications_urls
from .users.endpoints import urlpatterns as users_urls
from .wallet.endpoints import urlpatterns as wallet_urls
from .reports.endpoints import urlpatterns as reports_urls
from .analytics.endpoints import urlpatterns as analytics_urls
from .transactions import AllTransactionsView

urlpatterns=[
    path('transactions/', AllTransactionsView.as_view(), name='all-transactions'),
    path('transactions/<uuid:payment_id>/', AllTransactionsView.as_view(), name='all-transaction-detail'),
    path('transactions/<uuid:payment_id>/callback/', AllTransactionsView.as_view(), name='all-transaction-callback'),
    path('telegram/', include(notifications_urls)),
    path('users/', include(users_urls)),
    path('wallet/', include(wallet_urls)),
    path('reports/', include(reports_urls)),
    path('analytics/', include(analytics_urls))
]
