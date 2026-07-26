from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.learning.models import Category, Course, CourseEnrollment


class SupportTicketAPITests(APITestCase):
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
        category = Category.objects.create(name="Front-end", slug="front-end")
        self.course = Course.objects.create(
            category=category,
            instructor=self.teacher,
            title="HTML & CSS",
            slug="html-css",
            summary="Curso de HTML e CSS.",
            description="Conteúdo completo.",
            level=Course.Level.BEGINNER,
            duration_hours=10,
            published=True,
        )
        CourseEnrollment.objects.create(student=self.student, course=self.course)

    def test_teacher_can_take_and_reply_to_student_ticket(self):
        self.client.force_authenticate(self.student)
        created = self.client.post(
            "/api/v1/teaching/support-tickets/",
            {
                "course": self.course.id,
                "subject": "Dúvida sobre Flexbox",
                "content": "Como distribuir os itens?",
            },
            format="json",
        )

        self.client.force_authenticate(self.teacher)
        taken = self.client.post(f"/api/v1/teaching/support-tickets/{created.data['id']}/take/")
        reply = self.client.post(
            f"/api/v1/teaching/support-tickets/{created.data['id']}/reply/",
            {"content": "Use justify-content para o eixo principal."},
            format="json",
        )

        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        self.assertEqual(taken.status_code, status.HTTP_200_OK)
        self.assertEqual(reply.status_code, status.HTTP_201_CREATED)

    def test_teacher_cannot_read_unassigned_ticket_from_another_course(self):
        other_teacher = User.objects.create_user(
            email="other-teacher@example.com",
            password="StrongPass!2026",
            role=User.Role.TEACHER,
        )
        other_course = Course.objects.create(
            category=self.course.category,
            instructor=other_teacher,
            title="JavaScript",
            slug="javascript",
            summary="Curso de JavaScript.",
            description="Conteudo completo.",
            level=Course.Level.BEGINNER,
            duration_hours=10,
            published=True,
        )
        CourseEnrollment.objects.create(student=self.student, course=other_course)

        self.client.force_authenticate(self.student)
        created = self.client.post(
            "/api/v1/teaching/support-tickets/",
            {
                "course": other_course.id,
                "subject": "Duvida de outro curso",
                "content": "Professor errado nao deve ver isto.",
            },
            format="json",
        )

        self.client.force_authenticate(self.teacher)
        response = self.client.get("/api/v1/teaching/support-tickets/")

        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        subjects = [ticket["subject"] for ticket in response.data["results"]]
        self.assertNotIn("Duvida de outro curso", subjects)
