from datetime import timedelta
from django.db.models import Q
from django.utils.timezone import now

def get_time_filter(request, field_name='created_at'):
    group_by = request.GET.get('group_by', 'month')  # day / week / month / year
    year = request.GET.get('year')
    month = request.GET.get('month')
    all_time = request.GET.get('all_time') == 'true'

    time_filter = Q()
    today = now()

    if not all_time:
        if group_by == 'day' and year and month:
            time_filter &= Q(**{
                f'{field_name}__year': year,
                f'{field_name}__month': month,
            })
        elif group_by == 'month' and year:
            time_filter &= Q(**{f'{field_name}__year': year})
        elif group_by == 'week':
            start_of_week = today - timedelta(days=today.weekday())
            end_of_week = start_of_week + timedelta(days=6)
            time_filter &= Q(**{f'{field_name}__date__range': (start_of_week.date(), end_of_week.date())})
        elif group_by == 'year':
            time_filter &= Q(**{f'{field_name}__year': today.year})

    return time_filter