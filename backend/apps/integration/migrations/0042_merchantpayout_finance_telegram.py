from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("integration", "0041_telegram_dispute_chat_ids"),
    ]

    operations = [
        migrations.AddField(
            model_name="merchantpayout",
            name="finance_tg_chat_id",
            field=models.CharField(blank=True, default="", max_length=64),
        ),
        migrations.AddField(
            model_name="merchantpayout",
            name="finance_tg_message_id",
            field=models.PositiveBigIntegerField(blank=True, null=True),
        ),
    ]
