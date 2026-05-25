from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ("integration", "0035_merchant_fail_url_merchant_flow_url_and_more"),
    ]

    operations = [
        migrations.CreateModel(
            name="CascadeAttempt",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("method_name", models.CharField(blank=True, default="", max_length=128)),
                ("provider_name", models.CharField(blank=True, default="", max_length=128)),
                ("status", models.CharField(default="failed", max_length=32)),
                ("error", models.TextField(blank=True, default="")),
                ("http_status", models.IntegerField(blank=True, null=True)),
                ("duration_ms", models.IntegerField(blank=True, null=True)),
                ("external_payment_id", models.CharField(blank=True, default="", max_length=128)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "partner_method",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="cascade_attempts",
                        to="integration.partnermethod",
                    ),
                ),
                (
                    "payment_request",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="cascade_attempts",
                        to="integration.paymentrequest",
                    ),
                ),
            ],
            options={
                "ordering": ["created_at", "id"],
            },
        ),
    ]
