from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("integration", "0026_partnertransaction_uuid_id"),
    ]

    operations = [
        migrations.AlterField(
            model_name="paymentrequest",
            name="created_at",
            field=models.DateTimeField(auto_now_add=True, db_index=True),
        ),
        migrations.AddIndex(
            model_name="paymentrequest",
            index=models.Index(fields=["-created_at", "-payment_id"], name="pr_feed_order"),
        ),
    ]
