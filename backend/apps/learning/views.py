"""REST endpoints for the public catalog and student progression."""

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from .auto_captions import AutoCaptionError, generate_lesson_caption
from .models import Category, Course, CourseEnrollment, Lesson, LessonProgress
from .permissions import IsStudent, IsTeacher
from .serializers import (
    CategorySerializer,
    CourseDetailSerializer,
    CourseListSerializer,
    CourseWriteSerializer,
    EnrollmentSerializer,
    LessonWriteSerializer,
    LessonProgressSerializer,
    LessonSerializer,
    ProgressUpdateSerializer,
)


class CategoryViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    permission_classes = (permissions.AllowAny,)
    lookup_field = "slug"


class CourseViewSet(viewsets.ModelViewSet):
    lookup_field = "slug"

    def get_queryset(self):
        queryset = Course.objects.select_related("category", "instructor").prefetch_related(
            "modules__lessons",
        )
        user = self.request.user

        if self.action in {"list", "retrieve", "enroll"}:
            if user.is_authenticated and user.is_teacher:
                return queryset.filter(Q(published=True) | Q(instructor=user)).distinct()
            return queryset.filter(published=True)

        if user.is_authenticated and user.is_teacher:
            return queryset.filter(instructor=user)
        return queryset.none()

    def get_serializer_class(self):
        if self.action in {"create", "update", "partial_update"}:
            return CourseWriteSerializer
        if self.action == "retrieve":
            return CourseDetailSerializer
        return CourseListSerializer

    def get_permissions(self):
        if self.action in {"list", "retrieve"}:
            return (permissions.AllowAny(),)
        if self.action == "enroll":
            return (IsStudent(),)
        return (IsTeacher(),)

    def perform_create(self, serializer):
        serializer.save(instructor=self.request.user)

    @extend_schema(responses={201: EnrollmentSerializer})
    @action(detail=True, methods=["post"])
    @transaction.atomic
    def enroll(self, request, slug=None):
        course = self.get_object()
        enrollment, created = CourseEnrollment.objects.get_or_create(
            course=course,
            student=request.user,
        )
        response_status = status.HTTP_201_CREATED if created else status.HTTP_200_OK
        return Response(EnrollmentSerializer(enrollment, context={"request": request}).data, response_status)


class EnrollmentViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    serializer_class = EnrollmentSerializer
    permission_classes = (IsStudent,)

    def get_queryset(self):
        return (
            CourseEnrollment.objects.filter(student=self.request.user)
            .select_related("course__category", "course__instructor")
            .prefetch_related("lesson_progress__lesson")
            .order_by("-created_at")
        )

    def list(self, request, *args, **kwargs):
        enrollments = list(self.get_queryset())
        enrollments.sort(
            key=lambda enrollment: (
                self.get_serializer(enrollment).data["progress_percentage"],
                enrollment.course.title.lower(),
            ),
        )
        page = self.paginate_queryset(enrollments)
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            return self.get_paginated_response(serializer.data)

        serializer = self.get_serializer(enrollments, many=True)
        return Response(serializer.data)


class LessonViewSet(viewsets.ModelViewSet):
    serializer_class = LessonSerializer

    def get_queryset(self):
        queryset = Lesson.objects.select_related(
            "created_by",
            "module__course",
            "module__course__instructor",
        ).filter(
            published=True,
            module__course__published=True,
        ).exclude(video_file="", video_url="")
        user = self.request.user

        if self.action == "list" and self.request.query_params.get("mine") in {"1", "true"}:
            if user.is_authenticated and user.is_teacher:
                return queryset.filter(created_by=user)
            return queryset.none()

        if self.action in {"update", "partial_update", "destroy"}:
            if user.is_authenticated and user.is_superuser:
                return queryset
            if user.is_authenticated and user.is_teacher:
                return queryset.filter(module__course__instructor=user, created_by=user)
            return queryset.none()

        return queryset

    def get_serializer_class(self):
        if self.action == "create":
            return LessonWriteSerializer
        return LessonSerializer

    def get_permissions(self):
        if self.action == "create":
            return (IsTeacher(),)
        if self.action == "captions":
            return (permissions.IsAuthenticated(),)
        if self.action == "progress":
            return (IsStudent(),)
        if self.action in {"update", "partial_update", "destroy"}:
            return (IsTeacher(),)
        return (permissions.AllowAny(),)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        lesson = serializer.save(created_by=request.user)
        output = LessonSerializer(lesson, context={"request": request})
        return Response(output.data, status=status.HTTP_201_CREATED)

    def perform_destroy(self, instance):
        video_file = instance.video_file
        instance.delete()

        if video_file:
            video_file.delete(save=False)

    @action(detail=True, methods=["post"])
    def captions(self, request, pk=None):
        lesson = self.get_object()
        language = str(request.data.get("language", "pt")).lower().strip()

        try:
            caption_text = generate_lesson_caption(lesson, language)
        except AutoCaptionError as error:
            return Response(
                {"detail": str(error)},
                status=getattr(error, "status_code", status.HTTP_400_BAD_REQUEST),
            )

        return Response(
            {
                "language": language,
                "caption_text": caption_text,
                "lesson": LessonSerializer(lesson, context={"request": request}).data,
            },
        )

    @extend_schema(request=ProgressUpdateSerializer, responses={200: LessonProgressSerializer})
    @action(detail=True, methods=["put", "patch"])
    @transaction.atomic
    def progress(self, request, pk=None):
        lesson = self.get_object()
        serializer = ProgressUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            enrollment = CourseEnrollment.objects.get(
                student=request.user,
                course=lesson.module.course,
            )
        except CourseEnrollment.DoesNotExist as error:
            raise PermissionDenied("Matricule-se no curso antes de registrar progresso.") from error

        progress, _ = LessonProgress.objects.get_or_create(
            enrollment=enrollment,
            lesson=lesson,
        )
        values = serializer.validated_data
        if "watched_seconds" in values:
            progress.watched_seconds = max(progress.watched_seconds, values["watched_seconds"])
        if "completed" in values:
            progress.completed = values["completed"]
            progress.completed_at = timezone.now() if values["completed"] else None
        progress.save()
        return Response(LessonProgressSerializer(progress).data)
