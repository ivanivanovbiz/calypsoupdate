from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("integration", "0027_paymentrequest_feed_indexes"),
    ]

    operations = [
        migrations.AlterField(
            model_name="paymentrequest",
            name="status",
            field=models.CharField(
                choices=[
                    ("pending", "Заявка в ожидании"),
                    ("approved", "Заявка одобрена"),
                    ("rejected", "Заявка отклонена"),
                    ("expired", "Срок заявки истек"),
                    ("paid", "Оплата произведена"),
                ],
                default="pending",
                max_length=16,
            ),
        ),
    ]
