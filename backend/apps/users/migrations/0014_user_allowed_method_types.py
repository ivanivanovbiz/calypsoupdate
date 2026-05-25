from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("integration", "0023_merchant_provider_bindings"),
        ("users", "0013_alter_user_role"),
    ]

    operations = [
        migrations.AddField(
            model_name="user",
            name="allowed_method_types",
            field=models.ManyToManyField(
                blank=True,
                help_text="Какие методы доступны сотруднику: c2c, sbp или оба.",
                related_name="allowed_workers",
                to="integration.methodtype",
            ),
        ),
    ]
