"""Core learning entities: catalog, enrollment and lesson progress."""

from django.conf import settings
from django.db import models


class TimeStampedModel(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class Category(TimeStampedModel):
    name = models.CharField(max_length=80, unique=True)
    slug = models.SlugField(unique=True)
    description = models.TextField(blank=True)

    class Meta:
        ordering = ("name",)
        verbose_name = "categoria"
        verbose_name_plural = "categorias"

    def __str__(self) -> str:
        return self.name


class Course(TimeStampedModel):
    class Level(models.TextChoices):
        BEGINNER = "beginner", "Iniciante"
        INTERMEDIATE = "intermediate", "Intermediário"
        ADVANCED = "advanced", "Avançado"

    category = models.ForeignKey(
        Category,
        related_name="courses",
        on_delete=models.PROTECT,
    )
    instructor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        related_name="courses_taught",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )
    title = models.CharField(max_length=180)
    slug = models.SlugField(unique=True)
    summary = models.CharField(max_length=240)
    description = models.TextField()
    level = models.CharField(max_length=16, choices=Level.choices)
    duration_hours = models.PositiveSmallIntegerField()
    cover_image_url = models.URLField(blank=True)
    published = models.BooleanField(default=False)

    class Meta:
        ordering = ("title",)
        indexes = [
            models.Index(
                fields=("published", "level"),
                name="learning_co_publish_2b12b9_idx",
            ),
        ]

    def __str__(self) -> str:
        return self.title


class CourseModule(TimeStampedModel):
    course = models.ForeignKey(Course, related_name="modules", on_delete=models.CASCADE)
    title = models.CharField(max_length=180)
    position = models.PositiveSmallIntegerField()

    class Meta:
        ordering = ("position",)
        constraints = [
            models.UniqueConstraint(
                fields=("course", "position"),
                name="unique_course_module_position",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.course}: {self.title}"


class Lesson(TimeStampedModel):
    module = models.ForeignKey(CourseModule, related_name="lessons", on_delete=models.CASCADE)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        related_name="lessons_created",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )
    title = models.CharField(max_length=180)
    description = models.TextField(blank=True)
    video_url = models.URLField(blank=True)
    video_file = models.FileField(upload_to="lessons/videos/", blank=True)
    caption_pt_text = models.TextField(blank=True)
    caption_en_text = models.TextField(blank=True)
    caption_es_text = models.TextField(blank=True)
    duration_seconds = models.PositiveIntegerField(default=0)
    position = models.PositiveSmallIntegerField()
    published = models.BooleanField(default=True)

    class Meta:
        ordering = ("module__position", "position")
        constraints = [
            models.UniqueConstraint(
                fields=("module", "position"),
                name="unique_module_lesson_position",
            ),
        ]

    def __str__(self) -> str:
        return self.title


class CourseEnrollment(TimeStampedModel):
    student = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        related_name="enrollments",
        on_delete=models.CASCADE,
    )
    course = models.ForeignKey(Course, related_name="enrollments", on_delete=models.CASCADE)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=("student", "course"),
                name="unique_student_course_enrollment",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.student} — {self.course}"


class LessonProgress(TimeStampedModel):
    enrollment = models.ForeignKey(
        CourseEnrollment,
        related_name="lesson_progress",
        on_delete=models.CASCADE,
    )
    lesson = models.ForeignKey(Lesson, related_name="progress_records", on_delete=models.CASCADE)
    watched_seconds = models.PositiveIntegerField(default=0)
    completed = models.BooleanField(default=False)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=("enrollment", "lesson"),
                name="unique_enrollment_lesson_progress",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.enrollment} — {self.lesson}"
