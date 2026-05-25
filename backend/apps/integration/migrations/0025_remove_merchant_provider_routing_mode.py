from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ("integration", "0024_merchant_requisite_ttl_minutes"),
    ]

    operations = [
        migrations.RemoveField(
            model_name="merchant",
            name="provider_routing_mode",
        ),
    ]
