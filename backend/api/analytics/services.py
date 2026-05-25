from django.db.models import Count, Q

from django.db.models.functions import TruncDay, TruncWeek, TruncMonth

from apps.integration.models import PaymentRequest, Appeal  # подкорректируй путь импорта
from apps.users.models import BankDetails            # подкорректируй путь импорта
from datetime import timedelta, datetime,time
from django.utils import timezone

from django.db.models import Sum, F, Value, DecimalField
from django.db.models.functions import Coalesce
def _dt_range(date_from, date_to):
    tz = timezone.get_current_timezone()
    start = timezone.make_aware(datetime.combine(date_from, time.min), tz)
    end   = timezone.make_aware(datetime.combine(date_to,   time.max), tz)
    return start, end

def _trunc(bucket: str):
    return {"day": TruncDay, "week": TruncWeek, "month": TruncMonth}.get(bucket, TruncDay)

def _align_period_start(d, bucket: str):
    """Приводим дату к началу бакета (день/неделя/месяц). Неделя — к понедельнику."""
    if bucket == "week":
        # weekday(): Mon=0..Sun=6 → откатываемся к понедельнику
        return d - timedelta(days=d.weekday())
    if bucket == "month":
        return d.replace(day=1)
    return d  # day

def _step_for(bucket: str) -> timedelta:
    return {"day": timedelta(days=1), "week": timedelta(weeks=1), "month": None}.get(bucket, timedelta(days=1))


# ---------- График доходов компании ----------


def revenue_timeseries(*, date_from, date_to, bucket: str):
    """
    Доход платформы = (amount × payin_fee_pct%) − (amount × worker_percent%).
    payin_fee_pct — комиссия, снятая с мерчанта; worker_percent — доля сотрудника.
    Возвращает полный ряд по бакетам, вкл. нулевые недели/дни/месяцы.
    """
    Trunc = _trunc(bucket)

    # 1. Формула для расчета чистого дохода платформы
    # payin_fee_pct — комиссия, которую платформа БЕРЁТ У МЕРЧАНТА
    # employee_percent — это доля, которая УХОДИТ сотруднику
    # Чистый доход платформы = собранная комиссия − доля сотрудника
    platform_fee_pct = Coalesce(F('merchant__method__payin_fee_pct'), Value(0), output_field=DecimalField())
    # Предпочитаем зафиксированный процент на момент подтверждения,
    # если NULL (старые записи) — берём текущий процент сотрудника
    employee_percent = Coalesce(
        F('worker_percent_at_confirm'),
        F('bank_details__user__percent'),
        Value(0),
        output_field=DecimalField()
    )

    platform_fee_amount = F('amount') * platform_fee_pct / 100.0
    employee_share_amount = F('amount') * employee_percent / 100.0

    platform_revenue_expression = platform_fee_amount - employee_share_amount

    # 2. Берём агрегаты из БД (только непустые корзины)
    qs = PaymentRequest.objects.filter(
        confirmed=True,
        confirmed_at__isnull=False,
        confirmed_at__date__gte=date_from,
        confirmed_at__date__lte=date_to,
    ).annotate(
        period=Trunc("confirmed_at")
    ).values("period").annotate(
        total=Sum(platform_revenue_expression, output_field=DecimalField())
    )

    db_points = {row["period"].date(): row["total"] or 0 for row in qs}

    # 3. Строим полный ряд периодов, чтобы включить нулевые значения
    start = _align_period_start(date_from, bucket)
    series = []
    
    if bucket == "month":
        cur = start.replace(day=1)
        end = date_to
        while cur <= end:
            key = cur
            total = db_points.get(key, 0)
            series.append({"period": datetime.combine(cur, datetime.min.time(), tzinfo=timezone.get_current_timezone()), "total": total})
            if cur.month == 12:
                cur = cur.replace(year=cur.year + 1, month=1, day=1)
            else:
                cur = cur.replace(month=cur.month + 1, day=1)
    else:
        step = _step_for(bucket)
        cur = start
        while cur <= date_to:
            key = cur
            total = db_points.get(key, 0)
            series.append({
                "period": datetime.combine(cur, datetime.min.time(), tzinfo=timezone.get_current_timezone()),
                "total": total
            })
            cur = cur + step

    return series


def revenue_total(*, date_from, date_to):
    """
    Считает общий чистый доход платформы за период.
    Чистый доход = собранная комиссия с мерчантов − доля сотрудников.
    """
    qs = PaymentRequest.objects.filter(
        confirmed=True,
        confirmed_at__isnull=False,
        confirmed_at__date__gte=date_from,
        confirmed_at__date__lte=date_to,
    )

    # payin_fee_pct — комиссия, снятая с мерчанта
    # employee_percent — доля, уходящая сотруднику
    # Чистый доход платформы = собранная комиссия − доля сотрудника
    platform_fee_pct = Coalesce(F('merchant__method__payin_fee_pct'), Value(0), output_field=DecimalField())
    employee_percent = Coalesce(
        F('worker_percent_at_confirm'),
        F('bank_details__user__percent'),
        Value(0),
        output_field=DecimalField()
    )

    platform_fee_amount = F('amount') * platform_fee_pct / 100.0
    employee_share_amount = F('amount') * employee_percent / 100.0

    platform_revenue_expression = platform_fee_amount - employee_share_amount
    
    result = qs.aggregate(
        total_revenue=Sum(platform_revenue_expression, output_field=DecimalField())
    )
    
    return result["total_revenue"] or 0







# ---------- Общее число заявок и разрез по статусам ----------
def applications_total(*, date_from, date_to):
    # считаем по дате создания заявки
    return PaymentRequest.objects.filter(
        created_at__date__gte=date_from,
        created_at__date__lte=date_to,
    ).count()


def applications_by_status(*, date_from, date_to):
    qs = (
        PaymentRequest.objects.filter(
            created_at__date__gte=date_from,
            created_at__date__lte=date_to,
        )
        .values("status")
        .annotate(count=Count("payment_id"))
        .order_by("status")
    )
    return [{"status": row["status"], "count": row["count"]} for row in qs]


# ---------- Апелляции ----------
def appeals_total(*, date_from, date_to):
    return Appeal.objects.filter(
        created_at__date__gte=date_from,
        created_at__date__lte=date_to,
    ).count()


def appeals_by_status(*, date_from, date_to):
    qs = (
        Appeal.objects.filter(
            created_at__date__gte=date_from,
            created_at__date__lte=date_to,
        )
        .values("status")
        .annotate(count=Count("appeal_id"))
        .order_by("status")
    )
    return [{"status": row["status"], "count": row["count"]} for row in qs]


# ---------- Аналитика/доход сотрудников ----------


def employees_income(*, date_from, date_to, limit: int = 20):
    """
    Сотрудник трактуется как владелец реквизита (BankDetails.user / full_name).
    Суммируем долю сотрудника от подтвержденных платежей, привязанных к bank_details.
    """
    # Выражение для расчета доли сотрудника (его % от суммы заявки)
    # Предпочитаем зафиксированный процент, fallback — текущий
    employee_percent = Coalesce(
        F('worker_percent_at_confirm'),
        F('bank_details__user__percent'),
        Value(0),
        output_field=DecimalField()
    )
    employee_share_amount = F('amount') * employee_percent / 100.0

    qs = (
        PaymentRequest.objects.filter(
            confirmed=True,
            confirmed_at__date__gte=date_from,
            confirmed_at__date__lte=date_to,
            bank_details__isnull=False,
        )
        .values(
            user_id=F("bank_details__user_id"),
            full_name=F("bank_details__full_name"),
        )
        .annotate(
            total=Sum(employee_share_amount, output_field=DecimalField()),
            # ИЗМЕНЕНО: Возвращаем Count по вашему реальному полю 'payment_id'
            count=Count("payment_id"),
        )
        .order_by("-total")[:limit]
    )
    

    return [
        {
            "user_id": row["user_id"],
            "full_name": row["full_name"],
            "total": row["total"] or 0,
            "count": row["count"],
        }
        for row in qs
    ]

# ==============================================================================

def employees_income_total(*, date_from, date_to):
    """
    Считает общую сумму ДОЛЕЙ сотрудников от всех подтвержденных выплат.
    """
    # Доля сотрудника = amount × employee_percent%
    # Предпочитаем зафиксированный процент, fallback — текущий
    employee_percent = Coalesce(
        F('worker_percent_at_confirm'),
        F('bank_details__user__percent'),
        Value(0),
        output_field=DecimalField()
    )
    employee_share_amount = F('amount') * employee_percent / 100.0

    qs = PaymentRequest.objects.filter(
        confirmed=True,
        confirmed_at__date__gte=date_from,
        confirmed_at__date__lte=date_to,
        bank_details__user__isnull=False,
    )

    result = qs.aggregate(
        total_income=Sum(employee_share_amount, output_field=DecimalField())
    )
    
    return result["total_income"] or 0

def _employee_base_q(user_id: int):
    """
    Что считаем 'сделками сотрудника':
    - заявки, привязанные к его реквизитам (bank_details.user_id = user_id)
    - ИЛИ заявки мерчанта, которым владеет сотрудник (merchant.user_id = user_id)
    Если вам нужен только один критерий — уберите лишнюю часть Q(...)
    """
    return Q(bank_details__user_id=user_id) | Q(merchant__user_id=user_id)










def employee_turnover_sum(*, user_id: int, date_from, date_to):
    """ИСПРАВЛЕНО: Считает оборот только по подтвержденным заявкам."""
    start, end = _dt_range(date_from, date_to)
    qs = PaymentRequest.objects.filter(
        _employee_base_q(user_id),
        # Добавлены фильтры по подтвержденным заявкам
        confirmed=True,
        confirmed_at__isnull=False,
        # Дата теперь считается по моменту подтверждения
        confirmed_at__gte=start,
        confirmed_at__lte=end,
    )
    return qs.aggregate(v=Sum("amount"))["v"] or 0


def employee_income_sum(*, user_id: int, date_from, date_to):
    """Считает ДОЛЮ сотрудника от подтвержденных заявок."""
    start, end = _dt_range(date_from, date_to)

    employee_percent = Coalesce(
        F('worker_percent_at_confirm'),
        F('bank_details__user__percent'),
        Value(0),
        output_field=DecimalField()
    )
    employee_share_amount = F('amount') * employee_percent / 100.0

    qs = PaymentRequest.objects.filter(
        _employee_base_q(user_id),
        confirmed=True,
        confirmed_at__isnull=False,
        confirmed_at__gte=start,
        confirmed_at__lte=end,
    )
    result = qs.aggregate(total_income=Sum(employee_share_amount, output_field=DecimalField()))
    return result["total_income"] or 0


def employee_last_deal_amount(*, user_id: int, date_from, date_to):
    """Возвращает полную сумму последней подтвержденной сделки."""
    start, end = _dt_range(date_from, date_to)
    pr = (
        PaymentRequest.objects.filter(
            _employee_base_q(user_id),
            confirmed=True,
            confirmed_at__isnull=False,
            confirmed_at__gte=start,
            confirmed_at__lte=end,
        )
        .order_by("-confirmed_at")
        .first()
    )
    return pr.amount if pr else 0


def employee_requests_stats(*, user_id: int, date_from, date_to):
    """Эта функция верна: статистика по всем заявкам (не только успешным) должна считать общие суммы по дате создания."""
    start, end = _dt_range(date_from, date_to)
    base = PaymentRequest.objects.filter(
        _employee_base_q(user_id),
        created_at__gte=start,
        created_at__lte=end,
    )
    total_count = base.count()
    total_amount = base.aggregate(v=Sum("amount"))["v"] or 0

    by_status_qs = (
        base.values("status")
            .annotate(count=Count("payment_id"), amount=Sum("amount"))
            .order_by("status")
    )
    by_status = [
        {"status": row["status"], "count": row["count"], "amount": row["amount"] or 0}
        for row in by_status_qs
    ]
    return total_count, total_amount, by_status


def employee_income_series(*, user_id: int, date_from, date_to, bucket: str):
    """Строит временной ряд по ДОХОДУ (доле) сотрудника."""
    start, end = _dt_range(date_from, date_to)
    Trunc = _trunc(bucket)
    
    employee_percent = Coalesce(
        F('worker_percent_at_confirm'),
        F('bank_details__user__percent'),
        Value(0),
        output_field=DecimalField()
    )
    employee_share_amount = F('amount') * employee_percent / 100.0
    
    qs = (
        PaymentRequest.objects.filter(
            _employee_base_q(user_id),
            confirmed=True,
            confirmed_at__isnull=False,
            confirmed_at__gte=start,
            confirmed_at__lte=end,
        )
        .annotate(period=Trunc("confirmed_at"))
        .values("period")
        .annotate(total=Sum(employee_share_amount, output_field=DecimalField()))
        .order_by("period")
    )
    
    return [{"period": row["period"], "total": row["total"] or 0} for row in qs]