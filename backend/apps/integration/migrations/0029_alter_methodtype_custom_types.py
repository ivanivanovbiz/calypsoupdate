from django.db import migrations, models


def seed_default_method_types(apps, schema_editor):
    MethodType = apps.get_model("integration", "MethodType")
    defaults = {
        "c2c": "C2C",
        "sbp": "SBP",
    }
    for slug, name in defaults.items():
        MethodType.objects.get_or_create(slug=slug, defaults={"name": name})


class Migration(migrations.Migration):

    dependencies = [
        ("integration", "0028_alter_paymentrequest_status_choices"),
    ]

    operations = [
        migrations.AlterField(
            model_name="methodtype",
            name="slug",
            field=models.SlugField(max_length=32, primary_key=True, serialize=False, unique=True),
        ),
        migrations.AlterField(
            model_name="methodtype",
            name="name",
            field=models.CharField(max_length=64),
        ),
        migrations.RunPython(seed_default_method_types, migrations.RunPython.noop),
    ]
