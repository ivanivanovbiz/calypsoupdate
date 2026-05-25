from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAdminUser

from .serializers import DateRangeParamsSerializer
from .services import (
    revenue_timeseries, revenue_total,
    applications_total, applications_by_status,
    appeals_total, appeals_by_status,
    employees_income, employees_income_total,
)

from io import BytesIO
from datetime import datetime
from rest_framework.exceptions import PermissionDenied

from django.http import HttpResponse
from django.utils import timezone
from rest_framework.response import Response

from openpyxl import Workbook
from openpyxl.styles import Font, Alignment, PatternFill
from openpyxl.utils import get_column_letter

from rest_framework.permissions import IsAuthenticated

from .serializers import EmployeeRangeParamsSerializer
from .services import (
    employee_turnover_sum,
    employee_income_sum,
    employee_last_deal_amount,
    employee_requests_stats,
    employee_income_series,
)

from apps.integration.models import PaymentRequest  # поправь путь импорта если другой
from django.db.models import Prefetch

class AnalyticsExportExcelView(APIView):
    """
    GET /api/v1/admin/analytics/export.xlsx?date_from=YYYY-MM-DD&date_to=YYYY-MM-DD&bucket=day|week|month

    Отдаёт Excel-файл с несколькими листами аналитики.
    """
    permission_classes = [IsAdminUser]

    def get(self, request):
        params = DateRangeParamsSerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        d = params.validated_data
        date_from = d["date_from"]
        date_to = d["date_to"]
        bucket = d.get("bucket", "day")

        # 1) Подготовка агрегатов
        revenue_series = revenue_timeseries(date_from=date_from, date_to=date_to, bucket=bucket)
        revenue_sum = revenue_total(date_from=date_from, date_to=date_to)

        apps_total = applications_total(date_from=date_from, date_to=date_to)
        apps_status = applications_by_status(date_from=date_from, date_to=date_to)

        appeals_cnt = appeals_total(date_from=date_from, date_to=date_to)
        appeals_status = appeals_by_status(date_from=date_from, date_to=date_to)

        emp_items = employees_income(date_from=date_from, date_to=date_to, limit=100000)  # максимум
        emp_total = employees_income_total(date_from=date_from, date_to=date_to)

        # 2) Детализация платежей для листа Payments
        payments_qs = (
            PaymentRequest.objects
            .select_related("bank_details", "merchant")
            .filter(created_at__date__gte=date_from, created_at__date__lte=date_to)
            .order_by("created_at")
        )

        # 3) Формируем Excel
        wb = Workbook()
        ws_dashboard = wb.active
        ws_dashboard.title = "Dashboard"

        def style_header(row):
            for cell in row:
                cell.font = Font(bold=True)
                cell.fill = PatternFill(start_color="FFF3F4F6", end_color="FFF3F4F6", fill_type="solid")
                cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)

        def autofit(ws):
            # автоширина столбцов
            widths = {}
            for row in ws.iter_rows():
                for cell in row:
                    v = cell.value
                    length = len(str(v)) if v is not None else 0
                    widths[cell.column] = max(widths.get(cell.column, 0), length)
            for col, width in widths.items():
                ws.column_dimensions[get_column_letter(col)].width = min(max(10, width + 2), 60)

        def write_table(ws, title, headers, rows, number_format_map=None, freeze=True):
            ws.append([title])
            ws.merge_cells(start_row=ws.max_row, start_column=1, end_row=ws.max_row, end_column=len(headers))
            ws[ws.max_row][0].font = Font(bold=True)
            ws[ws.max_row][0].alignment = Alignment(horizontal="left")

            ws.append(headers)
            style_header(ws[ws.max_row])

            start_data_row = ws.max_row + 1
            for r in rows:
                ws.append(r)

            # форматы чисел
            if number_format_map:
                for row in ws.iter_rows(min_row=start_data_row, max_row=ws.max_row):
                    for cell in row:
                        if cell.column in number_format_map:
                            cell.number_format = number_format_map[cell.column]

            if freeze:
                ws.freeze_panes = ws.cell(row=3, column=1)

            ws.append([])  # пустая строка после таблицы
            autofit(ws)

        # Dashboard
        write_table(
            ws_dashboard,
            f"Период: {date_from} — {date_to} (bucket={bucket})",
            ["Метрика", "Значение"],
            [
                ["Total revenue", revenue_sum],
                ["Total applications", apps_total],
                ["Total appeals", appeals_cnt],
                ["Employees income total", emp_total],
            ],
            number_format_map={2: '#,##0.00'}
        )

        # Revenue (series)
        ws_rev = wb.create_sheet("Revenue (series)")
        rev_rows = [
            [timezone.localtime(item["period"]).strftime("%Y-%m-%d %H:%M:%S") if item["period"] else "", item["total"] or 0]
            for item in revenue_series
        ]
        write_table(
            ws_rev,
            "Доход по периодам",
            ["Период", "Доход"],
            rev_rows,
            number_format_map={2: '#,##0.00'}
        )

        ws_pay = wb.create_sheet("Payments (details)")
        headers = [
            "#", "Payment ID", "Merchant", "Amount", "Currency", "Status",
            "Confirmed", "Confirmed at", "Created at",
            "Bank owner", "Bank identifier", "Bank name", "Description",
        ]
        rows = []
        i = 0
        for p in payments_qs:
            i += 1
            bank = p.bank_details
            # безопасная обработка времени
            conf_at = timezone.localtime(p.confirmed_at).strftime("%Y-%m-%d %H:%M:%S") if p.confirmed_at else ""
            created_at = timezone.localtime(p.created_at).strftime("%Y-%m-%d %H:%M:%S") if p.created_at else ""
            rows.append([
                i,
                str(p.payment_id),
                str(p.merchant) if getattr(p, "merchant", None) else "",
                float(p.amount or 0),
                p.currency or "",
                p.status or "",
                "Yes" if p.confirmed else "No",
                conf_at,
                created_at,
                getattr(bank, "full_name", "") if bank else "",
                bank.display_identifier if bank else "",
                getattr(bank, "bank_name", "") if bank else "",
                p.description or "",
            ])
        write_table(
            ws_pay,
            "Транзакции (детально)",
            headers,
            rows,
            number_format_map={4: '@',  # currency как текст
                               4+0: '@',  # (чтобы индексация не съехала — оставляем как есть)
                               4: '@'},
        )
        # Применим валютный формат к колонке Amount (4-я колонка):
        for row in ws_pay.iter_rows(min_row=3, min_col=4, max_col=4):
            for cell in row:
                cell.number_format = '#,##0.00'

        # Employees income
        ws_emp = wb.create_sheet("Employees income")
        emp_rows = [
            [item["user_id"], item.get("full_name") or "", item["count"], float(item["total"] or 0)]
            for item in emp_items
        ]
        write_table(
            ws_emp,
            "Доход по сотрудникам",
            ["User ID", "Full name", "Count", "Total"],
            emp_rows,
            number_format_map={4: '#,##0.00'}
        )

        # Applications by status
        ws_apps = wb.create_sheet("Applications by status")
        apps_rows = [[row["status"], row["count"]] for row in apps_status]
        write_table(
            ws_apps,
            "Заявки по статусам",
            ["Status", "Count"],
            apps_rows
        )

        # Appeals (details) + by status
        from apps.integration.models import Appeal  # поправь путь импорта модели, если требуется
        ws_appeals = wb.create_sheet("Appeals (details)")
        appeals_qs = Appeal.objects.select_related("payment_request").filter(
            created_at__date__gte=date_from, created_at__date__lte=date_to
        ).order_by("created_at")

        appeals_rows = []
        for a in appeals_qs:
            created = timezone.localtime(a.created_at).strftime("%Y-%m-%d %H:%M:%S") if a.created_at else ""
            appeals_rows.append([
                str(a.appeal_id),
                str(a.payment_request_id),
                a.status,
                a.reason or "",
                created,
            ])
        write_table(
            ws_appeals,
            "Апелляции (детально)",
            ["Appeal ID", "Payment ID", "Status", "Reason", "Created at"],
            appeals_rows
        )

        ws_appeals_status = wb.create_sheet("Appeals by status")
        appeals_status_rows = [[row["status"], row["count"]] for row in appeals_status]
        write_table(
            ws_appeals_status,
            "Апелляции по статусам",
            ["Status", "Count"],
            appeals_status_rows
        )

        # 4) Сохраняем в поток и отдаём
        buf = BytesIO()
        wb.save(buf)
        buf.seek(0)

        filename = f"analytics_{date_from}_{date_to}.xlsx"
        resp = HttpResponse(buf.getvalue(),
          content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        resp["Content-Disposition"] = f'attachment; filename="analytics_{date_from}_{date_to}.xlsx"'
        # resp["Content-Disposition"] = f'attachment; filename="{filename}"'
        return resp








class RevenueSeriesView(APIView):
    """
    GET /api/v1/admin/analytics/revenue/series?bucket=day&date_from=YYYY-MM-DD&date_to=YYYY-MM-DD
    """
    permission_classes = [IsAdminUser]

    def get(self, request):
        params = DateRangeParamsSerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        d = params.validated_data

        series = revenue_timeseries(
            date_from=d["date_from"], date_to=d["date_to"], bucket=d["bucket"]
        )
        total = revenue_total(date_from=d["date_from"], date_to=d["date_to"])
        return Response({
            "bucket": d["bucket"],
            "date_from": d["date_from"],
            "date_to": d["date_to"],
            "series": series,
            "total": total,
        })


class DashboardSummaryView(APIView):
    """
    GET /api/v1/admin/analytics/dashboard?date_from=YYYY-MM-DD&date_to=YYYY-MM-DD

    Возвращает:
    - total_revenue
    - total_applications
    - total_appeals
    - employees_income_total
    """
    permission_classes = [IsAdminUser]

    def get(self, request):
        params = DateRangeParamsSerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        d = params.validated_data

        return Response({
            "date_from": d["date_from"],
            "date_to": d["date_to"],
            "total_revenue": revenue_total(date_from=d["date_from"], date_to=d["date_to"]),
            "total_applications": applications_total(date_from=d["date_from"], date_to=d["date_to"]),
            "total_appeals": appeals_total(date_from=d["date_from"], date_to=d["date_to"]),
            "employees_income_total": employees_income_total(date_from=d["date_from"], date_to=d["date_to"]),
        })


class EmployeesIncomeView(APIView):
    """
    GET /api/v1/admin/analytics/employees/income?date_from=YYYY-MM-DD&date_to=YYYY-MM-DD&limit=20
    """
    permission_classes = [IsAdminUser]

    def get(self, request):
        params = DateRangeParamsSerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        d = params.validated_data

        items = employees_income(
            date_from=d["date_from"],
            date_to=d["date_to"],
            limit=d["limit"], 
        )
        total = employees_income_total(date_from=d["date_from"], date_to=d["date_to"])

        return Response({
            "date_from": d["date_from"],
            "date_to": d["date_to"],
            "total": total,
            "items": items
        })


class ApplicationsByStatusView(APIView):
    """
    GET /api/v1/admin/analytics/applications/statuses?date_from=YYYY-MM-DD&date_to=YYYY-MM-DD
    """
    permission_classes = [IsAdminUser]

    def get(self, request):
        params = DateRangeParamsSerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        d = params.validated_data

        return Response(applications_by_status(date_from=d["date_from"], date_to=d["date_to"]))


class AppealsByStatusView(APIView):
    """
    GET /api/v1/admin/analytics/appeals/statuses?date_from=YYYY-MM-DD&date_to=YYYY-MM-DD
    """
    permission_classes = [IsAdminUser]

    def get(self, request):
        params = DateRangeParamsSerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        d = params.validated_data

        return Response(appeals_by_status(date_from=d["date_from"], date_to=d["date_to"]))










def _resolve_employee_user_id(request, provided_user_id):
    """
    Если user_id не задан — берём request.user.
    Если задан — разрешаем только себе или staff.
    """
    if provided_user_id is None:
        if not request.user or not request.user.is_authenticated:
            raise PermissionDenied("Authentication required.")
        return request.user.id
    # задан user_id
    if (not request.user.is_staff) and (request.user.id != int(provided_user_id)):
        raise PermissionDenied("You cannot view other employees' analytics.")
    return int(provided_user_id)

class EmployeeAnalyticsSummaryView(APIView):
    """
    GET /api/v1/employee/analytics/summary?user_id=:id&date_from=YYYY-MM-DD&date_to=YYYY-MM-DD
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        params = EmployeeRangeParamsSerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        d = params.validated_data

        user_id = _resolve_employee_user_id(request, d.get("user_id"))
        date_from, date_to = d["date_from"], d["date_to"]

        turnover = employee_turnover_sum(user_id=user_id, date_from=date_from, date_to=date_to)
        income = employee_income_sum(user_id=user_id, date_from=date_from, date_to=date_to)
        last_deal = employee_last_deal_amount(user_id=user_id, date_from=date_from, date_to=date_to)
        req_count, req_amount, by_status = employee_requests_stats(user_id=user_id, date_from=date_from, date_to=date_to)

        return Response({
            "user_id": user_id,
            "date_from": date_from,
            "date_to": date_to,
            "turnover": turnover,
            "income": income,
            "balance": 0.00,  # TODO: подставить реальный баланс сотрудника, когда появится источник
            "deal": last_deal or 0,
            "requests": {
                "count": req_count,
                "amount": req_amount,
                "by_status": by_status,
            }
        })
class EmployeeIncomeSeriesView(APIView):
    """
    GET /api/v1/employee/analytics/income/series?user_id=:id&date_from=YYYY-MM-DD&date_to=YYYY-MM-DD&bucket=day|week|month

    Ответ:
    {
      "bucket": "day",
      "series": [{"period": "2025-08-01T00:00:00Z", "total": 123.45}, ...]
    }
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        params = EmployeeRangeParamsSerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        d = params.validated_data

        user_id = _resolve_employee_user_id(request, d.get("user_id"))
        series = employee_income_series(
            user_id=user_id,
            date_from=d["date_from"],
            date_to=d["date_to"],
            bucket=d["bucket"],
        )
        return Response({
            "user_id": user_id,
            "bucket": d["bucket"],
            "date_from": d["date_from"],
            "date_to": d["date_to"],
            "series": series
        })

class EmployeeRequestsStatsView(APIView):
    """
    GET /api/v1/employee/analytics/requests/stats?user_id=:id&date_from=YYYY-MM-DD&date_to=YYYY-MM-DD

    Ответ:
    {
      "user_id": 15,
      "date_from": "...",
      "date_to": "...",
      "total_count": 0,
      "total_amount": 0.00,
      "by_status": [{"status": "pending", "count": 10, "amount": 123.45}, ...]
    }
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        params = EmployeeRangeParamsSerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        d = params.validated_data

        user_id = _resolve_employee_user_id(request, d.get("user_id"))
        cnt, amt, by_status = employee_requests_stats(
            user_id=user_id, date_from=d["date_from"], date_to=d["date_to"]
        )
        return Response({
            "user_id": user_id,
            "date_from": d["date_from"],
            "date_to": d["date_to"],
            "total_count": cnt,
            "total_amount": amt,
            "by_status": by_status
        })