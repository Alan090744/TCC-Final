import tempfile
from unittest.mock import patch

from django.core.files.base import ContentFile
from rest_framework import status
from rest_framework.test import APITestCase
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings

from apps.accounts.models import User

from .models import Category, Course, CourseEnrollment, CourseModule, Lesson, LessonProgress


class LearningAPITests(APITestCase):
    def setUp(self):
        self.teacher = User.objects.create_user(
            email="teacher@example.com",
            password="StrongPass!2026",
            role=User.Role.TEACHER,
        )
        self.student = User.objects.create_user(
            email="student@example.com",
            password="StrongPass!2026",
            role=User.Role.STUDENT,
        )
        self.category = Category.objects.create(name="Front-end", slug="front-end")
        self.course = Course.objects.create(
            category=self.category,
            instructor=self.teacher,
            title="HTML & CSS",
            slug="html-css",
            summary="Curso de HTML e CSS.",
            description="Conteúdo completo.",
            level=Course.Level.BEGINNER,
            duration_hours=10,
            published=True,
        )
        self.module = CourseModule.objects.create(course=self.course, title="Base", position=1)
        self.lesson = Lesson.objects.create(
            module=self.module,
            created_by=self.teacher,
            title="Introdução",
            video_url="https://www.youtube.com/watch?v=lesson001",
            position=1,
        )
        self.second_lesson = Lesson.objects.create(
            module=self.module,
            created_by=self.teacher,
            title="Pratica",
            video_url="https://www.youtube.com/watch?v=lesson002",
            position=2,
        )

    def test_student_can_enroll_and_complete_lesson(self):
        self.client.force_authenticate(self.student)

        enroll = self.client.post(f"/api/v1/learning/courses/{self.course.slug}/enroll/")
        progress = self.client.put(
            f"/api/v1/learning/lessons/{self.lesson.id}/progress/",
            {"watched_seconds": 300, "completed": True},
            format="json",
        )
        enrollments = self.client.get("/api/v1/learning/enrollments/")

        self.assertEqual(enroll.status_code, status.HTTP_201_CREATED)
        self.assertEqual(progress.status_code, status.HTTP_200_OK)
        self.assertTrue(progress.data["completed"])
        self.assertEqual(enrollments.data["results"][0]["progress_percentage"], 50)
        self.assertEqual(len(enrollments.data["results"][0]["lesson_progress"]), 1)

        second_progress = self.client.put(
            f"/api/v1/learning/lessons/{self.second_lesson.id}/progress/",
            {"watched_seconds": 300, "completed": True},
            format="json",
        )
        enrollments = self.client.get("/api/v1/learning/enrollments/")

        self.assertEqual(second_progress.status_code, status.HTTP_200_OK)
        self.assertEqual(enrollments.data["results"][0]["progress_percentage"], 100)

    def test_enrollments_are_ordered_by_progress_ascending(self):
        self.client.force_authenticate(self.student)
        second_course = Course.objects.create(
            category=self.category,
            instructor=self.teacher,
            title="JavaScript",
            slug="javascript",
            summary="Curso de JavaScript.",
            description="Conteudo completo.",
            level=Course.Level.BEGINNER,
            duration_hours=10,
            published=True,
        )
        second_module = CourseModule.objects.create(course=second_course, title="Base", position=1)
        Lesson.objects.create(
            module=second_module,
            created_by=self.teacher,
            title="Introducao ao JS",
            video_url="https://www.youtube.com/watch?v=lesson003",
            position=1,
        )
        finished_enrollment = CourseEnrollment.objects.create(
            student=self.student,
            course=self.course,
        )
        CourseEnrollment.objects.create(student=self.student, course=second_course)
        LessonProgress.objects.create(
            enrollment=finished_enrollment,
            lesson=self.lesson,
            completed=True,
        )
        LessonProgress.objects.create(
            enrollment=finished_enrollment,
            lesson=self.second_lesson,
            completed=True,
        )

        response = self.client.get("/api/v1/learning/enrollments/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [item["course"]["slug"] for item in response.data["results"]],
            [second_course.slug, self.course.slug],
        )
        self.assertEqual(
            [item["progress_percentage"] for item in response.data["results"]],
            [0, 100],
        )

    def test_student_cannot_create_a_course(self):
        self.client.force_authenticate(self.student)

        response = self.client.post(
            "/api/v1/learning/courses/",
            {
                "category": self.category.id,
                "title": "Não autorizado",
                "slug": "nao-autorizado",
                "summary": "Teste",
                "description": "Teste",
                "level": Course.Level.BEGINNER,
                "duration_hours": 1,
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_teacher_can_publish_a_lesson_for_own_course(self):
        self.client.force_authenticate(self.teacher)

        response = self.client.post(
            "/api/v1/learning/lessons/",
            {
                "course": self.course.id,
                "topic": "Flexbox",
                "title": "Alinhamento com Flexbox",
                "video_url": "https://www.youtube.com/watch?v=abc123",
                "published": True,
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["title"], "Alinhamento com Flexbox")
        self.assertEqual(response.data["course_title"], self.course.title)
        self.assertEqual(response.data["topic"], "Flexbox")
        self.assertEqual(response.data["created_by"]["id"], self.teacher.id)
        self.assertNotIn("email", response.data["created_by"])

    def test_public_course_detail_does_not_expose_instructor_email(self):
        response = self.client.get(f"/api/v1/learning/courses/{self.course.slug}/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("instructor", response.data)
        self.assertNotIn("email", response.data["instructor"])

    def test_teacher_upload_rejects_non_video_file(self):
        self.client.force_authenticate(self.teacher)
        fake_file = SimpleUploadedFile(
            "payload.txt",
            b"not a video",
            content_type="text/plain",
        )

        response = self.client.post(
            "/api/v1/learning/lessons/",
            {
                "course": self.course.id,
                "topic": "Flexbox",
                "title": "Arquivo invalido",
                "video_file": fake_file,
                "published": True,
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(Lesson.objects.filter(title="Arquivo invalido").exists())

    def test_teacher_upload_rejects_fake_mp4_file(self):
        self.client.force_authenticate(self.teacher)
        fake_file = SimpleUploadedFile(
            "payload.mp4",
            b"not a real mp4 payload",
            content_type="video/mp4",
        )

        response = self.client.post(
            "/api/v1/learning/lessons/",
            {
                "course": self.course.id,
                "topic": "Flexbox",
                "title": "MP4 falso",
                "video_file": fake_file,
                "published": True,
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(Lesson.objects.filter(title="MP4 falso").exists())

    def test_teacher_lesson_list_only_shows_lessons_created_by_teacher(self):
        Lesson.objects.create(
            module=self.module,
            title="Aula de demonstração do catálogo",
            video_url="https://www.youtube.com/watch?v=demo123",
            position=3,
        )
        self.client.force_authenticate(self.teacher)

        response = self.client.get("/api/v1/learning/lessons/?mine=1")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        titles = [lesson["title"] for lesson in response.data["results"]]
        self.assertIn(self.lesson.title, titles)
        self.assertNotIn("Aula de demonstração do catálogo", titles)

    def test_published_teacher_lesson_appears_in_student_course_detail(self):
        self.client.force_authenticate(self.teacher)
        publish = self.client.post(
            "/api/v1/learning/lessons/",
            {
                "course": self.course.id,
                "topic": "Flexbox",
                "title": "Aula visível para o aluno",
                "video_url": "https://www.youtube.com/watch?v=abc123",
                "published": True,
            },
            format="json",
        )
        self.client.force_authenticate(self.student)

        detail = self.client.get(f"/api/v1/learning/courses/{self.course.slug}/")

        self.assertEqual(publish.status_code, status.HTTP_201_CREATED)
        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        lesson_titles = [
            lesson["title"]
            for module in detail.data["modules"]
            for lesson in module["lessons"]
        ]
        self.assertIn("Aula visível para o aluno", lesson_titles)

    def test_teacher_can_delete_own_lesson(self):
        self.client.force_authenticate(self.teacher)

        response = self.client.delete(f"/api/v1/learning/lessons/{self.lesson.id}/")

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Lesson.objects.filter(id=self.lesson.id).exists())

    def test_deleted_lesson_is_removed_from_student_course_views(self):
        self.client.force_authenticate(self.teacher)
        self.client.delete(f"/api/v1/learning/lessons/{self.lesson.id}/")
        self.client.force_authenticate(None)

        lesson_list = self.client.get("/api/v1/learning/lessons/")
        course_detail = self.client.get(f"/api/v1/learning/courses/{self.course.slug}/")

        lesson_ids = [lesson["id"] for lesson in lesson_list.data["results"]]
        course_lesson_ids = [
            lesson["id"]
            for module in course_detail.data["modules"]
            for lesson in module["lessons"]
        ]

        self.assertNotIn(self.lesson.id, lesson_ids)
        self.assertNotIn(self.lesson.id, course_lesson_ids)

    def test_caption_generation_requires_login(self):
        response = self.client.post(
            f"/api/v1/learning/lessons/{self.lesson.id}/captions/",
            {"language": "en"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    @override_settings(OPENAI_API_KEY="")
    def test_existing_caption_is_returned_without_ai_configuration(self):
        self.lesson.caption_en_text = "WEBVTT\n\n00:00.000 --> 00:02.000\nEnglish caption.\n"
        self.lesson.save(update_fields=("caption_en_text",))
        self.client.force_authenticate(self.student)

        response = self.client.post(
            f"/api/v1/learning/lessons/{self.lesson.id}/captions/",
            {"language": "en"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["caption_text"], self.lesson.caption_en_text)

    @override_settings(OPENAI_API_KEY="")
    def test_missing_caption_reports_ai_not_configured(self):
        self.client.force_authenticate(self.student)

        response = self.client.post(
            f"/api/v1/learning/lessons/{self.lesson.id}/captions/",
            {"language": "en"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)

    def test_generated_caption_is_saved_on_lesson(self):
        self.client.force_authenticate(self.student)
        generated = "WEBVTT\n\n00:00.000 --> 00:02.000\nGenerated English caption.\n"

        with tempfile.TemporaryDirectory() as media_root:
            with override_settings(
                MEDIA_ROOT=media_root,
                OPENAI_API_KEY="sk-test",
                AUTO_CAPTION_MAX_VIDEO_BYTES=1024 * 1024,
            ):
                lesson = Lesson.objects.create(
                    module=self.module,
                    created_by=self.teacher,
                    title="Upload com fala",
                    position=3,
                )
                lesson.video_file.save("caption-source.mp4", ContentFile(b"\x00\x00\x00\x18ftypmp42"), save=True)

                with patch(
                    "apps.learning.auto_captions._translate_audio_to_english_vtt",
                    return_value=generated,
                ):
                    response = self.client.post(
                        f"/api/v1/learning/lessons/{lesson.id}/captions/",
                        {"language": "en"},
                        format="json",
                    )

                lesson.refresh_from_db()

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["caption_text"], generated)
        self.assertEqual(lesson.caption_en_text, generated)
