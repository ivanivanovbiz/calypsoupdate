from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("integration", "0042_merchantpayout_finance_telegram"),
    ]

    operations = [
        migrations.AddField(
            model_name="paymentrequest",
            name="receipt",
            field=models.FileField(
                blank=True,
                help_text="Чек, прикрепленный клиентом в платежном окне.",
                null=True,
                upload_to="payment_receipts/%Y/%m/%d/",
            ),
        ),
        migrations.AlterField(
            model_name="paymentrequest",
            name="status",
            field=models.CharField(
                choices=[
                    ("pending", "Заявка в ожидании"),
                    ("checking", "На проверке"),
                    ("approved", "Заявка одобрена"),
                    ("rejected", "Заявка отклонена"),
                    ("expired", "Срок заявки истек"),
                    ("paid", "Оплата произведена"),
                    ("dispute", "Спор"),
                ],
                default="pending",
                max_length=16,
            ),
        ),
    ]
