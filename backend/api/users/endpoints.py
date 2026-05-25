from django.urls import path, include
from rest_framework_simplejwt.views import (
    TokenObtainPairView,
    TokenRefreshView,
)
from rest_framework.routers import DefaultRouter
from .views import (
    ConfirmTransactionView, LoginLogListView, RegisterAPIView, UserPasswordRegenerateAPIView, UserBlockAPIView, UserDeleteAPIView,
    BankDetailsAPIView, UserViewSet, CustomTokenObtainPairView,
    ExportUserReportView, AllowedIPAPIView, UpdateLimitFillView,
    TransactionViewSet, PasswordChangeView,UpdateBankLimitView,ToggleUserStatusView
)
    
router = DefaultRouter()
router.register(r'bank_details', BankDetailsAPIView, basename='bank_details')
router.register(r'view', UserViewSet, basename='users_view')
router.register(r'ip', AllowedIPAPIView, basename='ip')
router.register(r'transactions', TransactionViewSet, basename='transaction')


urlpatterns = [
    path('token/', CustomTokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),

    path('register/', RegisterAPIView.as_view(), name='register'),
    path('generate_password/', UserPasswordRegenerateAPIView.as_view(),
         name='generate_password'),
    path('change_password/', PasswordChangeView.as_view(), name='change_password'),
    path('auth/logs/', LoginLogListView.as_view(), name='login_logs'),
    path('delete/', UserBlockAPIView.as_view(), name='delete'),
    path('block/', UserDeleteAPIView.as_view(), name='block'),
    path('export-user-report/<int:user_id>/', ExportUserReportView.as_view(), name='export_user_report'),
    path('bank-details/<int:pk>/update-limit/', UpdateBankLimitView.as_view(), name='update-limit'),
    path('bank-details/<int:pk>/update-limit-fill/', UpdateLimitFillView.as_view(), name='update-limit-fill'),
    path('transactions/<uuid:pk>/confirm/', ConfirmTransactionView.as_view(), name='confirm-transaction'),
    path("<int:user_id>/toggle-status/", ToggleUserStatusView.as_view(), name="toggle-user-status"),

    path('', include(router.urls)),
]
