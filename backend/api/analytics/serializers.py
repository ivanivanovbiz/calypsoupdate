from rest_framework import serializers
from datetime import date, timedelta

class DateRangeParamsSerializer(serializers.Serializer):
    BUCKETS = (("day", "day"), ("week", "week"), ("month", "month"))

    date_from = serializers.DateField(required=False)
    date_to = serializers.DateField(required=False)
    bucket = serializers.ChoiceField(choices=BUCKETS, required=False, default="day")
    limit = serializers.IntegerField(required=False, min_value=1, max_value=500, default=20)

    def validate(self, attrs):
        today = date.today()
        df = attrs.get("date_from") or (today - timedelta(days=30))
        dt = attrs.get("date_to") or today
        if df > dt:
            raise serializers.ValidationError("date_from must be <= date_to")
        attrs["date_from"] = df
        attrs["date_to"] = dt
        return attrs

class EmployeeRangeParamsSerializer(DateRangeParamsSerializer):
    user_id = serializers.IntegerField(required=False, allow_null=True)
