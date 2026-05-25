from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("integration", "0021_partnermethod_adapter_config_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="paymentrequest",
            name="merchant_fee_pct_snapshot",
            field=models.DecimalField(
                blank=True,
                decimal_places=2,
                help_text="Снимок комиссии мерчанта на момент создания заявки.",
                max_digits=5,
                null=True,
            ),
        ),
        migrations.AddField(
            model_name="paymentrequest",
            name="partner_fee_pct_snapshot",
            field=models.DecimalField(
                blank=True,
                decimal_places=2,
                help_text="Снимок комиссии провайдера на момент создания заявки.",
                max_digits=5,
                null=True,
            ),
        ),
        migrations.AddField(
            model_name="paymentrequest",
            name="profit_usdt",
            field=models.DecimalField(
                decimal_places=6,
                default=0,
                help_text="Внутренняя прибыль платформы по заявке в USDT. Не передается наружу.",
                max_digits=18,
            ),
        ),
    ]
