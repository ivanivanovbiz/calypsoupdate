from django.urls import path, include
from .views import AnalyticsView, ConfirmedUSDTTransactionsView, ReportExportView, TotalAppealsView, TotalUSDTTransactionsView, UserActionLogViewSet, AppealViewSet, AdminAnalatiticView
from rest_framework.routers import DefaultRouter

router = DefaultRouter()

router.register(r'user_action_log', UserActionLogViewSet,
                basename='user_action_log')

router.register(r'appeals', AppealViewSet)

urlpatterns = [
    path('metrics/<int:id>/', AnalyticsView.as_view(), name='analitycs'),
    path('export/', ReportExportView.as_view(), name='export'),
    path('admin_analitic/', AdminAnalatiticView.as_view(), name='admin_analitic'),
    path('analytics/usdt/total/', TotalUSDTTransactionsView.as_view(), name='usdt-total'),
    path('analytics/usdt/confirmed/', ConfirmedUSDTTransactionsView.as_view(), name='usdt-confirmed'),
    path('analytics/appeals/total/', TotalAppealsView.as_view(), name='appeals-total'),
    path('', include(router.urls))
]
