# Generated manually

from django.db import migrations, models
from django.db.models import Q, F


class Migration(migrations.Migration):

    dependencies = [
        ('users', '0009_alter_user_worker_share'),
    ]

    operations = [
        # Удаляем старый constraint, который не позволяет превышать max_limit
        migrations.RemoveConstraint(
            model_name='bankdetails',
            name='bankdetails_limit_fill_le_max_if_max_pos',
        ),
    ]
