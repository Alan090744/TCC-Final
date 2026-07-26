"""Representations and input validation for the learning domain."""

from pathlib import Path

from django.conf import settings
from django.db.models import Max, QuerySet
from rest_framework import serializers

from apps.accounts.serializers import PublicUserSerializer

from .models import Category, Course, CourseEnrollment, CourseModule, Lesson, LessonProgress
from .video_processing import transcode_lesson_video


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ("id", "name", "slug", "description")


class LessonSerializer(serializers.ModelSerializer):
    course_slug = serializers.CharField(source="module.course.slug", read_only=True)
    course_title = serializers.CharField(source="module.course.title", read_only=True)
    topic = serializers.CharField(source="module.title", read_only=True)
    created_by = PublicUserSerializer(read_only=True)
    video_file = serializers.FileField(read_only=True)
    video_source_url = serializers.SerializerMethodField()

    class Meta:
        model = Lesson
        fields = (
            "id",
            "title",
            "description",
            "created_by",
            "video_url",
            "video_file",
            "video_source_url",
            "caption_pt_text",
            "caption_en_text",
            "caption_es_text",
            "course_slug",
            "course_title",
            "topic",
            "duration_seconds",
            "position",
            "published",
            "created_at",
            "updated_at",
        )

    def get_video_source_url(self, lesson: Lesson) -> str:
        if lesson.video_file:
            request = self.context.get("request")
            url = lesson.video_file.url
            return request.build_absolute_uri(url) if request else url

        return lesson.video_url


class LessonWriteSerializer(serializers.ModelSerializer):
    course = serializers.PrimaryKeyRelatedField(queryset=Course.objects.filter(published=True))
    topic = serializers.CharField(max_length=180, write_only=True, trim_whitespace=True)
    video_file = serializers.FileField(required=False, allow_empty_file=False)
    video_url = serializers.URLField(required=False, allow_blank=True)

    class Meta:
        model = Lesson
        fields = (
            "id",
            "course",
            "topic",
            "title",
            "description",
            "video_url",
            "video_file",
            "caption_pt_text",
            "caption_en_text",
            "caption_es_text",
            "duration_seconds",
            "published",
        )
    read_only_fields = ("id",)

    def _has_valid_video_signature(self, value, extension: str) -> bool:
        position = value.tell() if hasattr(value, "tell") else None
        header = value.read(64)

        if position is not None and hasattr(value, "seek"):
            value.seek(position)

        if extension in {".mp4", ".m4v", ".mov"}:
            return b"ftyp" in header[:32]

        if extension == ".webm":
            return header.startswith(b"\x1a\x45\xdf\xa3")

        return False

    def validate_video_file(self, value):
        extension = Path(value.name or "").suffix.lower()
        allowed_extensions = {
            item.lower() for item in getattr(settings, "ALLOWED_VIDEO_UPLOAD_EXTENSIONS", [])
        }
        allowed_content_types = {
            item.lower() for item in getattr(settings, "ALLOWED_VIDEO_UPLOAD_CONTENT_TYPES", [])
        }
        content_type = (getattr(value, "content_type", "") or "").lower()
        max_bytes = getattr(settings, "MAX_VIDEO_UPLOAD_BYTES", 500 * 1024 * 1024)

        if extension not in allowed_extensions:
            raise serializers.ValidationError(
                "Envie um video em MP4, M4V, MOV ou WEBM.",
            )

        if content_type and content_type not in allowed_content_types:
            raise serializers.ValidationError("Tipo de arquivo de video nao permitido.")

        if value.size and value.size > max_bytes:
            max_mb = round(max_bytes / (1024 * 1024))
            raise serializers.ValidationError(f"O video deve ter no maximo {max_mb} MB.")

        if not self._has_valid_video_signature(value, extension):
            raise serializers.ValidationError("O arquivo enviado nao parece ser um video valido.")

        return value

    def validate(self, attrs: dict) -> dict:
        if not attrs.get("video_url") and not attrs.get("video_file"):
            raise serializers.ValidationError("Informe uma URL ou envie um arquivo de v\u00eddeo.")

        course = attrs["course"]
        request = self.context.get("request")
        user = request.user if request else None

        if user and not user.is_superuser and course.instructor_id != user.id:
            raise serializers.ValidationError("Voc\u00ea s\u00f3 pode publicar aulas nos seus pr\u00f3prios cursos.")

        return attrs

    def create(self, validated_data: dict) -> Lesson:
        course = validated_data.pop("course")
        topic = validated_data.pop("topic")
        module = CourseModule.objects.filter(course=course, title__iexact=topic).first()

        if not module:
            next_module_position = (
                CourseModule.objects.filter(course=course).aggregate(Max("position"))["position__max"]
                or 0
            ) + 1
            module = CourseModule.objects.create(
                course=course,
                title=topic,
                position=next_module_position,
            )

        next_lesson_position = (
            Lesson.objects.filter(module=module).aggregate(Max("position"))["position__max"] or 0
        ) + 1

        lesson = Lesson.objects.create(
            module=module,
            position=next_lesson_position,
            **validated_data,
        )

        if lesson.video_file:
            transcode_lesson_video(lesson)

        return lesson


class CourseModuleSerializer(serializers.ModelSerializer):
    lessons = serializers.SerializerMethodField()

    class Meta:
        model = CourseModule
        fields = ("id", "title", "position", "lessons")

    def get_lessons(self, module: CourseModule) -> list[dict]:
        lessons = module.lessons.filter(published=True).exclude(
            video_file="",
            video_url="",
        )
        return LessonSerializer(
            lessons,
            many=True,
            context=self.context,
        ).data


class CourseListSerializer(serializers.ModelSerializer):
    category = CategorySerializer(read_only=True)
    instructor = PublicUserSerializer(read_only=True)
    enrollment_progress = serializers.SerializerMethodField()

    class Meta:
        model = Course
        fields = (
            "id",
            "title",
            "slug",
            "summary",
            "level",
            "duration_hours",
            "cover_image_url",
            "category",
            "instructor",
            "enrollment_progress",
        )

    def get_enrollment_progress(self, course: Course) -> int | None:
        user = self.context["request"].user
        if not user.is_authenticated or not user.is_student:
            return None

        try:
            enrollment = course.enrollments.get(student=user)
        except CourseEnrollment.DoesNotExist:
            return None

        return calculate_progress_percentage(enrollment)


class CourseDetailSerializer(CourseListSerializer):
    modules = CourseModuleSerializer(many=True, read_only=True)

    class Meta(CourseListSerializer.Meta):
        fields = CourseListSerializer.Meta.fields + ("description", "modules")


class CourseWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Course
        fields = (
            "id",
            "category",
            "title",
            "slug",
            "summary",
            "description",
            "level",
            "duration_hours",
            "cover_image_url",
            "published",
        )
        read_only_fields = ("id",)


class LessonProgressSerializer(serializers.ModelSerializer):
    lesson = LessonSerializer(read_only=True)

    class Meta:
        model = LessonProgress
        fields = ("lesson", "watched_seconds", "completed", "completed_at", "updated_at")


class ProgressUpdateSerializer(serializers.Serializer):
    watched_seconds = serializers.IntegerField(min_value=0, required=False)
    completed = serializers.BooleanField(required=False)

    def validate(self, attrs: dict) -> dict:
        if not attrs:
            raise serializers.ValidationError("Informe o tempo assistido ou o estado de conclusão.")
        return attrs


class EnrollmentSerializer(serializers.ModelSerializer):
    course = CourseListSerializer(read_only=True)
    progress_percentage = serializers.SerializerMethodField()
    lesson_progress = LessonProgressSerializer(many=True, read_only=True)

    class Meta:
        model = CourseEnrollment
        fields = ("id", "course", "created_at", "progress_percentage", "lesson_progress")

    def get_progress_percentage(self, enrollment: CourseEnrollment) -> int:
        return calculate_progress_percentage(enrollment)


def calculate_progress_percentage(enrollment: CourseEnrollment) -> int:
    """Calculate progress from published lessons without float drift."""
    lessons: QuerySet[Lesson] = Lesson.objects.filter(
        module__course=enrollment.course,
        published=True,
    ).exclude(video_file="", video_url="")
    lesson_count = lessons.count()
    if lesson_count == 0:
        return 0

    completed_count = enrollment.lesson_progress.filter(
        lesson__in=lessons,
        completed=True,
    ).count()
    return round(completed_count * 100 / lesson_count)
