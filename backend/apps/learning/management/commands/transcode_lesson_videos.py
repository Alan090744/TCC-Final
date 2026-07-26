from django.core.management.base import BaseCommand

from apps.learning.models import Lesson
from apps.learning.video_processing import transcode_lesson_video


class Command(BaseCommand):
    help = "Converte vídeos de aulas para MP4 H.264/AAC compatível com navegador."

    def add_arguments(self, parser):
        parser.add_argument(
            "--force",
            action="store_true",
            help="Converte todos os vídeos enviados, mesmo que pareçam compatíveis.",
        )

    def handle(self, *args, **options):
        converted = 0
        skipped = 0

        for lesson in Lesson.objects.exclude(video_file="").iterator():
            try:
                if transcode_lesson_video(lesson, force=options["force"]):
                    converted += 1
                    self.stdout.write(f"Convertido: {lesson.title}")
                else:
                    skipped += 1
            except Exception as error:
                self.stderr.write(f"Falha em {lesson.title}: {error}")

        self.stdout.write(
            self.style.SUCCESS(
                f"Conversão finalizada. Convertidos: {converted}. Ignorados: {skipped}.",
            ),
        )
