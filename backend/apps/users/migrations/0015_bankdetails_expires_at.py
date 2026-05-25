from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("users", "0014_user_allowed_method_types"),
    ]

    operations = [
        migrations.AddField(
            model_name="bankdetails",
            name="expires_at",
            field=models.DateTimeField(
                blank=True,
                db_index=True,
                help_text="When set, the requisite is not eligible for new payments after this time.",
                null=True,
            ),
        ),
    ]
