# Generated locally for multi-method merchant routing.

from django.db import migrations, models


def copy_primary_method_to_methods(apps, schema_editor):
    Merchant = apps.get_model("integration", "Merchant")
    through = Merchant.methods.through

    rows = []
    for merchant in Merchant.objects.exclude(method_id__isnull=True):
        rows.append(through(merchant_id=merchant.merchant_id, merchantmethod_id=merchant.method_id))
    if rows:
        through.objects.bulk_create(rows, ignore_conflicts=True)


class Migration(migrations.Migration):

    dependencies = [
        ("integration", "0029_alter_methodtype_custom_types"),
    ]

    operations = [
        migrations.AddField(
            model_name="merchant",
            name="methods",
            field=models.ManyToManyField(
                blank=True,
                help_text="Методы шлюзов, доступные мерчанту. Каждый метод должен иметь один конкретный тип метода.",
                related_name="merchant_profiles",
                to="integration.merchantmethod",
            ),
        ),
        migrations.RunPython(copy_primary_method_to_methods, migrations.RunPython.noop),
    ]
