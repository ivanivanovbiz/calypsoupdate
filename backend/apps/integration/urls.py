from django.urls import path, include
from rest_framework.routers import DefaultRouter

from .views import *

router = DefaultRouter()
router.register(r'merchants',        MerchantViewSet,        basename='merchant')
router.register(r'methods',          MerchantMethodViewSet,  basename='method')
router.register(r'rate-providers',   RateProviderViewSet,    basename='rate-provider')
router.register(r'payments',         PaymentRequestViewSet,  basename='payment')
router.register(r'appeals',          AppealViewSet,          basename='appeal')
router.register(r'merchant-payouts', MerchantPayoutViewSet, basename='merchant-payout')

# личный кабинет мерчанта
router.register(r'merchant/payments',  MerchantPaymentViewSet, basename='merchant-payments')
router.register(r'merchant/balance',   BalanceView,            basename='merchant-balance')
router.register(r'merchant/withdraw',  WithdrawalViewSet,      basename='merchant-withdraw')

router.register(r'partner/transactions', PartnerTransactionViewSet, basename='partner-transactions')
router.register(r'admin/partners', PartnerAdminViewSet, basename='admin-partners')
router.register(r'admin/method-types', MethodTypeViewSet, basename='admin-method-types')
router.register(r'admin/partner-methods', PartnerMethodAdminViewSet, basename='admin-partner-methods')
router.register(r'admin/partner-transactions', PartnerTransactionAdminViewSet, basename='admin-partner-transactions')

urlpatterns = [
    # --- токены ---
    path("payments/<str:payment_id>/status/", PaymentStatusView.as_view(), name="payment-status"),

    path('tokens/create/', APITokenCreateView.as_view(), name='api_token_create'),
    path('tokens/',        APITokenListView.as_view(),   name='api_token_list'),
    path("merchants/me/", MyMerchantView.as_view()),
    path("payments/me/",  MyPaymentsView.as_view()),
    path('method-types/', MethodTypeListView.as_view(), name='method-type-list'),

    # --- подтверждение / отклонение ---
    path('confirm-payment/',           ConfirmPaymentListView.as_view(),  name='confirm_payment_list'),
    path('confirm-payment/<uuid:pk>/', ConfirmPaymentDetailView.as_view(),name='confirm_payment_detail'),
    path('reject-payment/<uuid:pk>/',  RejectPaymentDetailView.as_view(), name='reject_payment_detail'),

    # --- публичные реквизиты ---
    path('bank-details/', BankDetailsExternalView.as_view(), name='bank_details_external'),
    path('payments/auto-confirm/', AutoConfirmPaymentView.as_view(), name='auto-confirm-payment'),

    # --- submit платежа (method_id) ---
    # path('payments/submit/<int:bank_details_id>/', PaymentSubmitView.as_view(), name='payment_submit'),


    # --- submit апелляции ---
    path('appeals/submit/', AppealSubmitView.as_view(), name='appeal_submit'),

    path("rates/", HybridRateView.as_view(), name="hybrid-rates"),
    path("merchant/test-payment/", MerchantTestPaymentCreateView.as_view(), name="merchant-test-payment-create"),
    path("merchant/test-payment/methods/", MerchantTestPaymentMethodsView.as_view(), name="merchant-test-payment-methods"),

    # --- профиль партнера ---
    path('partner/me/', PartnerProfileView.as_view(), name='partner_me'),

    # --- вебхук партнера ---
    path('partners/webhook/', PartnerWebhookView.as_view(), name='partner_webhook'),

    path('', include(router.urls)),
]
