from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ("integration", "0022_paymentrequest_profit_fields"),
    ]

    operations = [
        migrations.AddField(
            model_name="merchant",
            name="assigned_partners",
            field=models.ManyToManyField(
                blank=True,
                help_text="Приоритетные партнеры для этого мерчанта.",
                related_name="preferred_by_merchants",
                to="integration.partner",
            ),
        ),
        migrations.AddField(
            model_name="merchant",
            name="assigned_workers",
            field=models.ManyToManyField(
                blank=True,
                help_text="Приоритетные сотрудники для этого мерчанта.",
                related_name="preferred_by_merchants",
                to=settings.AUTH_USER_MODEL,
            ),
        ),
        migrations.AddField(
            model_name="merchant",
            name="provider_routing_mode",
            field=models.CharField(
                choices=[
                    ("all", "Все, но сначала привязанные"),
                    ("assigned_only", "Только привязанные"),
                ],
                default="all",
                help_text="Режим маршрутизации провайдеров: только привязанные или все с приоритетом привязанных.",
                max_length=20,
            ),
        ),
    ]
