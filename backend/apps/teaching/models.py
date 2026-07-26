"""Models that connect student work to teaching workflows."""

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

from apps.learning.models import Course, TimeStampedModel


class Assessment(TimeStampedModel):
    course = models.ForeignKey(Course, related_name="assessments", on_delete=models.CASCADE)
    student = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        related_name="assessments_received",
        on_delete=models.CASCADE,
    )
    teacher = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        related_name="assessments_given",
        on_delete=models.PROTECT,
    )
    score = models.DecimalField(
        max_digits=4,
        decimal_places=1,
        validators=[MinValueValidator(0), MaxValueValidator(10)],
    )
    feedback = models.TextField(blank=True)

    class Meta:
        ordering = ("-updated_at",)
        constraints = [
            models.UniqueConstraint(
                fields=("student", "course"),
                name="unique_student_course_assessment",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.student} — {self.course}: {self.score}"


class SupportTicket(TimeStampedModel):
    class Status(models.TextChoices):
        OPEN = "open", "Aberto"
        IN_PROGRESS = "in_progress", "Em andamento"
        ANSWERED = "answered", "Respondido"
        RESOLVED = "resolved", "Resolvido"

    student = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        related_name="support_tickets",
        on_delete=models.CASCADE,
    )
    course = models.ForeignKey(
        Course,
        related_name="support_tickets",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
    )
    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        related_name="assigned_support_tickets",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
    )
    subject = models.CharField(max_length=180)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.OPEN)

    class Meta:
        ordering = ("-updated_at",)

    def __str__(self) -> str:
        return self.subject


class SupportMessage(TimeStampedModel):
    ticket = models.ForeignKey(SupportTicket, related_name="messages", on_delete=models.CASCADE)
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        related_name="support_messages",
        on_delete=models.CASCADE,
    )
    content = models.TextField()

    class Meta:
        ordering = ("created_at",)

    def __str__(self) -> str:
        return f"Mensagem em {self.ticket}"
