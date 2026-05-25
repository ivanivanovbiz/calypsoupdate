from django.urls import path
from .views import (
    RevenueSeriesView,
    DashboardSummaryView,
    EmployeesIncomeView,
    ApplicationsByStatusView,
    AppealsByStatusView,
    AnalyticsExportExcelView
)

from .views import (
    EmployeeAnalyticsSummaryView,
    EmployeeIncomeSeriesView,
    EmployeeRequestsStatsView,
)


urlpatterns = [
    path("admin/revenue/series/", RevenueSeriesView.as_view()),
    path("admin/dashboard/", DashboardSummaryView.as_view()),
    path("admin/employees/income/", EmployeesIncomeView.as_view()),
    path("admin/applications/statuses/", ApplicationsByStatusView.as_view()),
    path("admin/appeals/statuses/", AppealsByStatusView.as_view()),
    path("admin/export.xlsx", AnalyticsExportExcelView.as_view()),  

    path("employee/summary", EmployeeAnalyticsSummaryView.as_view()),
    path("employee/income/series", EmployeeIncomeSeriesView.as_view()),
    path("employee/requests/stats", EmployeeRequestsStatsView.as_view()),

]
