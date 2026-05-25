from rest_framework import status, views, permissions, viewsets
from django.db.models import Count, Sum, Q, F, DecimalField, ExpressionWrapper
from django.db.models.functions import TruncDay, TruncMonth, TruncYear, TruncWeek
from rest_framework.response import Response
from django.http import HttpResponse
import csv
import io
import datetime
import openpyxl

from django.utils.timezone import now

from api.reports.time_filters import get_time_filter
from apps.users.models import Transaction, User, BankDetails
from apps.wallet.models import CryptoTransaction, UsdtTransactionsRequest, WithdrawalRequest
from apps.users.permissions import IsAdminRole
from apps.users.models import UserActionLog
from apps.reports.models import Appeal
from .serializers import AppealSerializer, UserActionLogSerializer

from drf_yasg.utils import swagger_auto_schema
from drf_yasg import openapi


class AnalyticsView(views.APIView):
    # permission_classes = [IsAdminRole]

    def get(self, request, id):
        if not id:
            return Response({'error': 'user_id is required'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            user = User.objects.get(id=id)
        except User.DoesNotExist:
            return Response({'error': 'User not found'}, status=status.HTTP_404_NOT_FOUND)

        # --- UsdtTransactionsRequest ---
        total_requests = UsdtTransactionsRequest.objects.filter(request_user=user).count()

        confirmed_requests = UsdtTransactionsRequest.objects.filter(
            request_user=user, status='confirmed'
        ).count()

        appeals_count = UsdtTransactionsRequest.objects.filter(
            request_user=user, status='refused'
        ).count()

        worker_income = None
        if user.role == 'worker' and user.percent:
            worker_income = UsdtTransactionsRequest.objects.filter(
                request_user=user, status='confirmed'
            ).aggregate(
                income=Sum(
                    ExpressionWrapper(
                        F('amount') * (F('request_user__percent') / 100),
                        output_field=DecimalField(max_digits=18, decimal_places=6)
                    )
                )
            )['income'] or 0

        weekly_stats = UsdtTransactionsRequest.objects.filter(request_user=user).annotate(
            week=TruncWeek('created_at')
        ).values('week').annotate(
            count=Count('id'),
            amount=Sum('amount')
        ).order_by('week')

        monthly_stats = UsdtTransactionsRequest.objects.filter(request_user=user).annotate(
            month=TruncMonth('created_at')
        ).values('month').annotate(
            count=Count('id'),
            amount=Sum('amount')
        ).order_by('month')

        # --- CryptoTransaction (только confirmed) ---
        # sent_crypto = CryptoTransaction.objects.filter(sender=user, status='confirmed')
        # received_crypto = CryptoTransaction.objects.filter(recipient=user, status='confirmed')

        # total_sent_crypto = sent_crypto.aggregate(total=Sum('amount'))['total'] or 0
        # total_received_crypto = received_crypto.aggregate(total=Sum('amount'))['total'] or 0

        # sent_crypto_count = sent_crypto.count()
        # received_crypto_count = received_crypto.count()

        # --- WithdrawalRequest (только confirmed) ---
        withdrawals = WithdrawalRequest.objects.filter(user=user, status='confirmed')
        withdrawals_count = withdrawals.count()
        withdrawals_total = withdrawals.aggregate(total=Sum('amount'))['total'] or 0

        user_bank_details = BankDetails.objects.filter(user=user)

        bank_sent_transactions = Transaction.objects.filter(sender__in=user_bank_details, status='confirmed')
        bank_received_transactions = Transaction.objects.filter(receiver__in=user_bank_details, status='confirmed')

        bank_sent_total = bank_sent_transactions.aggregate(total=Sum('amount'))['total'] or 0
        bank_received_total = bank_received_transactions.aggregate(total=Sum('amount'))['total'] or 0
        bank_profit_total = bank_sent_transactions.aggregate(total=Sum('profit'))['total'] or 0

        return Response({
            'user': user.full_name,
            'role': user.role,

            # USDT
            'total_requests': total_requests,
            'confirmed_requests': confirmed_requests,
            'appeals': appeals_count,
            'worker_income': worker_income,
            'weekly_stats': list(weekly_stats),
            'monthly_stats': list(monthly_stats),

            # Crypto
            # 'crypto_sent_count': sent_crypto_count,
            # 'crypto_received_count': received_crypto_count,
            # 'crypto_sent_total': total_sent_crypto,
            # 'crypto_received_total': total_received_crypto,

            # Withdrawals
            'withdrawals_count': withdrawals_count,
            'withdrawals_total': withdrawals_total,

            # Bank Transactions
            'bank_sent_total': bank_sent_total,
            'bank_received_total': bank_received_total,
            'bank_profit_total': bank_profit_total,
        })


class ReportExportView(views.APIView):
    permission_classes = [IsAdminRole]
    
    @swagger_auto_schema(
        operation_summary="Экспорт отчётов и фильтрация заявок",
        operation_description="Позволяет фильтровать заявки по дате, сотруднику, статусу, доходу, имени сотрудника, и экспортировать их в JSON, CSV или Excel",
        manual_parameters=[
            openapi.Parameter('start_date', openapi.IN_QUERY, description="Дата начала (YYYY-MM-DD)", type=openapi.TYPE_STRING),
            openapi.Parameter('end_date', openapi.IN_QUERY, description="Дата окончания (YYYY-MM-DD)", type=openapi.TYPE_STRING),
            openapi.Parameter('user_id', openapi.IN_QUERY, description="ID пользователя", type=openapi.TYPE_INTEGER),
            openapi.Parameter('status', openapi.IN_QUERY, description="Статус заявки", type=openapi.TYPE_STRING),
            openapi.Parameter('min_income', openapi.IN_QUERY, description="Минимальный доход", type=openapi.TYPE_STRING),
            openapi.Parameter('max_income', openapi.IN_QUERY, description="Максимальный доход", type=openapi.TYPE_STRING),
            openapi.Parameter('search', openapi.IN_QUERY, description="Поиск по имени сотрудника", type=openapi.TYPE_STRING),
            openapi.Parameter('export_format', openapi.IN_QUERY, description="Формат экспорта: json | csv | excel", type=openapi.TYPE_STRING),
        ]
    )
    def get(self, request):
        # Параметры
        start_date = request.query_params.get('start_date')
        end_date = request.query_params.get('end_date')
        user_id = request.query_params.get('user_id')
        status_filter = request.query_params.get('status')
        min_income = request.query_params.get('min_income')
        max_income = request.query_params.get('max_income')
        search = request.query_params.get('search')
        export_format = request.query_params.get('export_format')

        queryset = UsdtTransactionsRequest.objects.select_related('request_user')

        # Фильтрация по дате
        if start_date:
            queryset = queryset.filter(created_at__gte=start_date)
        if end_date:
            queryset = queryset.filter(created_at__lte=end_date)

        # Фильтрация по пользователю
        if user_id:
            queryset = queryset.filter(request_user__id=user_id)

        # Фильтрация по статусу
        if status_filter:
            queryset = queryset.filter(status=status_filter)

        # Фильтрация по имени
        if search:
            queryset = queryset.filter(request_user__full_name__icontains=search)

        # Аннотация дохода
        queryset = queryset.annotate(
            worker_income=ExpressionWrapper(
                F('amount') * (F('request_user__percent') / 100),
                output_field=DecimalField(max_digits=18, decimal_places=6)
            )
        )

        # Фильтрация по доходу
        if min_income:
            queryset = queryset.filter(worker_income__gte=min_income)
        if max_income:
            queryset = queryset.filter(worker_income__lte=max_income)

        # Общая сумма дохода
        total_income = queryset.aggregate(total=Sum('worker_income'))['total'] or 0

        # Экспорт в CSV
        if export_format == 'csv':
            return self.export_csv(queryset)

        # Экспорт в Excel
        if export_format == 'excel':
            return self.export_excel(queryset)

        # Вывод в JSON
        data = [{
            'id': obj.id,
            'user': obj.request_user.full_name,
            'email': obj.request_user.email,
            'amount': float(obj.amount),
            'status': obj.status,
            'destination_address': obj.destination_address,
            'created_at': obj.created_at.strftime('%Y-%m-%d %H:%M'),
            'percent': float(obj.request_user.percent or 0),
            'worker_income': round(float(obj.worker_income or 0), 6)
        } for obj in queryset]

        return Response({
            'total_income': round(total_income, 6),
            'results': data
        })

    def export_csv(self, queryset):
        buffer = io.StringIO()
        writer = csv.writer(buffer)
        writer.writerow(['ID', 'User', 'Email', 'Amount', 'Status', 'Address', 'Created', 'Percent', 'Worker Income'])

        for obj in queryset:
            writer.writerow([
                obj.id, obj.request_user.full_name, obj.request_user.email,
                float(obj.amount), obj.status, obj.destination_address,
                obj.created_at.strftime('%Y-%m-%d %H:%M'),
                float(obj.request_user.percent or 0),
                round(float(obj.worker_income or 0), 6)
            ])

        response = HttpResponse(buffer.getvalue(), content_type='text/csv')
        response['Content-Disposition'] = 'attachment; filename="report.csv"'
        return response

    def export_excel(self, queryset):
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.append(['ID', 'User', 'Email', 'Amount', 'Status', 'Address', 'Created', 'Percent', 'Worker Income'])

        for obj in queryset:
            ws.append([
                obj.id, obj.request_user.full_name, obj.request_user.email,
                float(obj.amount), obj.status, obj.destination_address,
                obj.created_at.strftime('%Y-%m-%d %H:%M'),
                float(obj.request_user.percent or 0),
                round(float(obj.worker_income or 0), 6)
            ])

        buffer = io.BytesIO()
        wb.save(buffer)
        buffer.seek(0)
        response = HttpResponse(buffer.read(), content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        response['Content-Disposition'] = 'attachment; filename="report.xlsx"'
        return response
    
class UserActionLogViewSet(viewsets.ModelViewSet):
    queryset = UserActionLog.objects.all()
    serializer_class = UserActionLogSerializer
    permission_classes = [ permissions.IsAdminUser,permissions.IsAuthenticated,IsAdminRole,]

    def get_queryset(self):
        if self.request.user.is_authenticated and self.request.user.role == "admin" or self.request.user.role == 'superadmin':
            return UserActionLog.objects.all().order_by('-timestamp')
        elif self.request.user.is_authenticated:
            return UserActionLog.objects.filter(user=self.request.user).order_by('-timestamp')
        
        
class AppealViewSet(viewsets.ModelViewSet):
    queryset = Appeal.objects.all()
    serializer_class = AppealSerializer
    permission_classes = [permissions.IsAuthenticated]
    
    def get_queryset(self):
        user = self.request.user
        if user.is_authenticated and user.role=='admin':
            return Appeal.objects.all()
        return Appeal.objects.filter(employee=user)

    def perform_create(self, serializer):
        serializer.save()

    def list(self, request, *args, **kwargs):
        # можно фильтрацию по сотруднику
        return super().list(request, *args, **kwargs)
    
class AdminAnalatiticView(views.APIView):
    def get(self, request):
        # Предыдущая логика — остаётся

        # --- ДОХОД КОМПАНИИ ПО ДАТАМ ---
        group_by = request.GET.get('group_by', 'month')  # day / week / month / year
        year = request.GET.get('year')
        month = request.GET.get('month')
        all_time = request.GET.get('all_time') == 'true'

        from django.db.models import Func, Value

        # Вспомогательная функция
        def get_trunc(field):
            if group_by == 'day':
                return TruncDay(field)
            elif group_by == 'week':
                return TruncWeek(field)
            elif group_by == 'month':
                return TruncMonth(field)
            elif group_by == 'year':
                return TruncYear(field)
            return TruncMonth(field)

        # Получаем фильтры по времени
        time_filter = Q()
        today = now()

        if not all_time:
            if group_by == 'day' and year and month:
                time_filter &= Q(created_at__year=year, created_at__month=month)
            elif group_by == 'month' and year:
                time_filter &= Q(created_at__year=year)
            elif group_by == 'week':
                start_of_week = today - datetime.timedelta(days=today.weekday())
                end_of_week = start_of_week + datetime.timedelta(days=6)
                time_filter &= Q(created_at__date__range=(start_of_week.date(), end_of_week.date()))
            elif group_by == 'year':
                pass  # ничего не фильтруем, возьмём за всё время по годам

        def calc_queryset_income(queryset, user_field='user'):
            print(queryset)
            return queryset.objects.filter(status='confirmed').filter(time_filter).annotate(
                date=get_trunc('created_at'),
                percent=F(f'{user_field}__percent')
            ).annotate(
                profit=ExpressionWrapper(
                    F('amount') * (F('percent') / 100),
                    output_field=DecimalField(max_digits=18, decimal_places=6)
                )
            ).values('date').annotate(
                total_profit=Sum('profit')
            )

        user_bank_details = BankDetails.objects.all()

        # Данные по каждой модели
        usdt_income = calc_queryset_income(UsdtTransactionsRequest, 'request_user')
        crypto_income = calc_queryset_income(CryptoTransaction, 'sender')
        withdraw_income = calc_queryset_income(WithdrawalRequest, 'user')
        bank_income = Transaction.objects.filter(status='confirmed').filter(
            sender__user__isnull=False
        ).filter(time_filter).annotate(
            date=get_trunc('created_at')
        ).values('date').annotate(
            total_profit=Sum('profit')
        )

        # Объединяем по дате
        from collections import defaultdict
        from datetime import datetime

        income_by_date = defaultdict(lambda: 0)

        for qs in [usdt_income, crypto_income, withdraw_income, bank_income]:
            for item in qs:
                key = item['date'].date() if isinstance(item['date'], datetime) else item['date']
                income_by_date[key] += float(item['total_profit'])

        # Сортируем по дате
        result_income = sorted([
            {'date': str(k), 'income': round(v, 6)}
            for k, v in income_by_date.items()
        ], key=lambda x: x['date'])

        return Response({
            # … все предыдущие поля
            'company_income': result_income
        })
        
class TotalUSDTTransactionsView(views.APIView):
    def get(self, request):
        time_filter = get_time_filter(request)
        total = UsdtTransactionsRequest.objects.filter(time_filter).count()
        return Response({'total_usdt_requests': total}, status=status.HTTP_200_OK)
    
class ConfirmedUSDTTransactionsView(views.APIView):
    def get(self, request):
        time_filter = get_time_filter(request)
        total = UsdtTransactionsRequest.objects.filter(status='confirmed').filter(time_filter).count()
        return Response({'confirmed_usdt_requests': total}, status=status.HTTP_200_OK)
    
class TotalAppealsView(views.APIView):
    def get(self, request):
        time_filter = get_time_filter(request)
        total = Appeal.objects.filter(time_filter).count()
        return Response({'total_appeals': total}, status=status.HTTP_200_OK)