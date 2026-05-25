from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("integration", "0040_merchantpayout_wallet_address"),
    ]

    operations = [
        migrations.AddField(
            model_name="merchant",
            name="dispute_telegram_chat_id",
            field=models.CharField(
                blank=True,
                default="",
                help_text="ID Telegram-чата мерчанта для диспутов",
                max_length=64,
            ),
        ),
        migrations.AddField(
            model_name="partner",
            name="dispute_telegram_chat_id",
            field=models.CharField(
                blank=True,
                default="",
                help_text="ID чата Telegram для диспутов",
                max_length=64,
            ),
        ),
        migrations.AddField(
            model_name="partner",
            name="provider_bot_business_chat_id",
            field=models.CharField(
                blank=True,
                default="",
                help_text='ID чата ProviderBot "Бизнес чат"',
                max_length=64,
            ),
        ),
        migrations.AddField(
            model_name="partner",
            name="review_telegram_chat_id",
            field=models.CharField(
                blank=True,
                default="",
                help_text='ID Telegram для статуса "На проверке"',
                max_length=64,
            ),
        ),
    ]
