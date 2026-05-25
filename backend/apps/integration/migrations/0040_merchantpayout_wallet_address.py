from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("integration", "0039_partnertransaction_provider_rate"),
    ]

    operations = [
        migrations.AddField(
            model_name="merchantpayout",
            name="wallet_address",
            field=models.CharField(blank=True, max_length=255, null=True),
        ),
    ]
