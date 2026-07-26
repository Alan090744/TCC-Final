"""Role-aware APIs for student assessments and support conversations."""

from django.db import transaction
from django.db.models import Q
from drf_spectacular.utils import extend_schema
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from apps.learning.models import CourseEnrollment
from apps.learning.permissions import IsStudent, IsTeacher

from .models import Assessment, SupportMessage, SupportTicket
from .serializers import (
    AssessmentSerializer,
    AssessmentWriteSerializer,
    SupportMessageSerializer,
    SupportMessageWriteSerializer,
    SupportTicketSerializer,
    SupportTicketWriteSerializer,
)


class AssessmentViewSet(viewsets.ModelViewSet):
    def get_queryset(self):
        queryset = Assessment.objects.select_related(
            "course__category",
            "course__instructor",
            "student",
            "teacher",
        )
        user = self.request.user
        if not user.is_authenticated:
            return queryset.none()
        if user.is_teacher:
            return queryset.filter(teacher=user)
        return queryset.filter(student=user)

    def get_serializer_class(self):
        if self.action in {"create", "update", "partial_update"}:
            return AssessmentWriteSerializer
        return AssessmentSerializer

    def get_permissions(self):
        if self.action in {"create", "update", "partial_update", "destroy"}:
            return (IsTeacher(),)
        return (permissions.IsAuthenticated(),)

    def _validate_course_owner(self, course) -> None:
        if course.instructor_id != self.request.user.id and not self.request.user.is_superuser:
            raise ValidationError("Você só pode avaliar alunos dos seus próprios cursos.")

    def perform_create(self, serializer):
        course = serializer.validated_data["course"]
        student = serializer.validated_data["student"]
        self._validate_course_owner(course)
        if not CourseEnrollment.objects.filter(course=course, student=student).exists():
            raise ValidationError("O aluno precisa estar matriculado no curso para receber uma avaliação.")
        serializer.save(teacher=self.request.user)

    def perform_update(self, serializer):
        course = serializer.validated_data.get("course", serializer.instance.course)
        student = serializer.validated_data.get("student", serializer.instance.student)
        self._validate_course_owner(course)
        if not CourseEnrollment.objects.filter(course=course, student=student).exists():
            raise ValidationError("O aluno precisa estar matriculado no curso para receber uma avaliação.")
        serializer.save()


class SupportTicketViewSet(viewsets.ModelViewSet):
    def get_queryset(self):
        queryset = SupportTicket.objects.select_related(
            "student",
            "assigned_to",
            "course__category",
            "course__instructor",
        ).prefetch_related("messages__author")
        user = self.request.user
        if not user.is_authenticated:
            return queryset.none()
        if user.is_superuser:
            return queryset
        if user.is_teacher:
            return queryset.filter(
                Q(assigned_to=user)
                | Q(assigned_to__isnull=True, course__instructor=user)
                | Q(assigned_to__isnull=True, course__isnull=True),
            )
        return queryset.filter(student=user)

    def get_serializer_class(self):
        if self.action == "create":
            return SupportTicketWriteSerializer
        return SupportTicketSerializer

    def get_permissions(self):
        if self.action == "create":
            return (IsStudent(),)
        if self.action == "take":
            return (IsTeacher(),)
        if self.action in {"update", "partial_update", "destroy"}:
            return (IsTeacher(),)
        return (permissions.IsAuthenticated(),)

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        content = serializer.validated_data.pop("content")
        course = serializer.validated_data.get("course")
        if course and not CourseEnrollment.objects.filter(
            course=course,
            student=request.user,
        ).exists():
            raise PermissionDenied("Matricule-se no curso antes de abrir um chamado sobre ele.")
        ticket = SupportTicket.objects.create(
            student=request.user,
            **serializer.validated_data,
        )
        SupportMessage.objects.create(ticket=ticket, author=request.user, content=content)
        output = SupportTicketSerializer(ticket, context={"request": request})
        return Response(output.data, status=status.HTTP_201_CREATED)

    @extend_schema(request=SupportMessageWriteSerializer, responses={201: SupportMessageSerializer})
    @action(detail=True, methods=["post"])
    @transaction.atomic
    def reply(self, request, pk=None):
        ticket = self.get_object()
        serializer = SupportMessageWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        if request.user.is_teacher:
            if ticket.assigned_to_id and ticket.assigned_to_id != request.user.id:
                raise PermissionDenied("Este chamado está atribuído a outro professor.")
            ticket.assigned_to = request.user
            ticket.status = SupportTicket.Status.ANSWERED
        else:
            ticket.status = SupportTicket.Status.OPEN

        ticket.save(update_fields=("assigned_to", "status", "updated_at"))
        message = SupportMessage.objects.create(
            ticket=ticket,
            author=request.user,
            content=serializer.validated_data["content"],
        )
        return Response(SupportMessageSerializer(message).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def take(self, request, pk=None):
        ticket = self.get_object()
        if ticket.assigned_to_id and ticket.assigned_to_id != request.user.id:
            raise PermissionDenied("Este chamado já está atribuído a outro professor.")

        ticket.assigned_to = request.user
        ticket.status = SupportTicket.Status.IN_PROGRESS
        ticket.save(update_fields=("assigned_to", "status", "updated_at"))
        return Response(SupportTicketSerializer(ticket, context={"request": request}).data)
