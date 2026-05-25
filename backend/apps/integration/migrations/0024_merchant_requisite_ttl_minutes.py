import django.core.validators
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("integration", "0023_merchant_provider_bindings"),
    ]

    operations = [
        migrations.AddField(
            model_name="merchant",
            name="requisite_ttl_minutes",
            field=models.PositiveSmallIntegerField(
                default=15,
                help_text="How many minutes issued requisites/payment details stay valid for this merchant.",
                validators=[
                    django.core.validators.MinValueValidator(1),
                    django.core.validators.MaxValueValidator(1440),
                ],
            ),
        ),
    ]
