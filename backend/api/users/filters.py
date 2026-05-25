import django_filters
from apps.users.models import Transaction

class TransactionFilter(django_filters.FilterSet):
    day = django_filters.DateFilter(field_name='created_at', lookup_expr='date')
    month = django_filters.IsoDateTimeFilter(method='filter_by_month')

    class Meta:
        model = Transaction
        fields = ['day', 'month']

    def filter_by_month(self, queryset, name, value):
        return queryset.filter(
            created_at__year=value.year,
            created_at__month=value.month
        )