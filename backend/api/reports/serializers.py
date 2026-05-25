from weakref import ref
from rest_framework import serializers

from apps.users.models import UserActionLog
from apps.reports.models import Appeal
from datetime import datetime

class UserActionLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserActionLog
        fields = ('id', 'user', 'action', 'timestamp')
        read_only_fields = ('id', 'timestamp')

    def create(self, validated_data):
        validated_data['timestamp'] = datetime.now()
        return super().create(validated_data)


class AppealSerializer(serializers.ModelSerializer):
    class Meta:
        model = Appeal
        fields = '__all__'
        read_only_fields = ['original_amount', 'created_at', 'active_until']
        ref_name = "ReportsAppeal"