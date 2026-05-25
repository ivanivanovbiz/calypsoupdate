from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("notifications", "0003_botsettings"),
    ]

    operations = [
        migrations.AddField(
            model_name="botsettings",
            name="finance_bot_token",
            field=models.CharField(blank=True, default="", max_length=128),
        ),
        migrations.AddField(
            model_name="botsettings",
            name="finance_chat_id",
            field=models.CharField(blank=True, default="", max_length=64),
        ),
    ]
