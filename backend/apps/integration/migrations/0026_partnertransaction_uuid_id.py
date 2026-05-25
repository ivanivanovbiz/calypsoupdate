import uuid
from django.db import migrations, models


def fill_partner_transaction_uuid(apps, schema_editor):
    PartnerTransaction = apps.get_model("integration", "PartnerTransaction")
    for transaction in PartnerTransaction.objects.all().only("pk", "uuid_id"):
        transaction.uuid_id = uuid.uuid4()
        transaction.save(update_fields=["uuid_id"])


class Migration(migrations.Migration):

    dependencies = [
        ("integration", "0025_remove_merchant_provider_routing_mode"),
    ]

    operations = [
        migrations.AddField(
            model_name="partnertransaction",
            name="uuid_id",
            field=models.UUIDField(default=uuid.uuid4, editable=False, null=True),
        ),
        migrations.RunPython(fill_partner_transaction_uuid, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="partnertransaction",
            name="uuid_id",
            field=models.UUIDField(default=uuid.uuid4, editable=False, unique=True),
        ),
        migrations.RemoveField(
            model_name="partnertransaction",
            name="id",
        ),
        migrations.RenameField(
            model_name="partnertransaction",
            old_name="uuid_id",
            new_name="id",
        ),
        migrations.AlterField(
            model_name="partnertransaction",
            name="id",
            field=models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False),
        ),
    ]
