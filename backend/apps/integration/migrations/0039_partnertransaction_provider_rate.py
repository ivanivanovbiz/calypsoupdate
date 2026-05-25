# Generated locally for storing provider response rate per transaction.

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('integration', '0038_alter_merchantmethod_rate_provider'),
    ]

    operations = [
        migrations.AddField(
            model_name='partnertransaction',
            name='provider_rate',
            field=models.DecimalField(
                blank=True,
                decimal_places=8,
                help_text='Курс, который провайдер вернул по этой заявке',
                max_digits=18,
                null=True,
            ),
        ),
    ]
