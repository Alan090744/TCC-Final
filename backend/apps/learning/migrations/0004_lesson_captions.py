from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("learning", "0003_lesson_created_by"),
    ]

    operations = [
        migrations.AddField(
            model_name="lesson",
            name="caption_pt_text",
            field=models.TextField(blank=True),
        ),
        migrations.AddField(
            model_name="lesson",
            name="caption_en_text",
            field=models.TextField(blank=True),
        ),
        migrations.AddField(
            model_name="lesson",
            name="caption_es_text",
            field=models.TextField(blank=True),
        ),
    ]
