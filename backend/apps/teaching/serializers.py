"""Serializers for grades, support tickets and replies."""

from rest_framework import serializers

from apps.accounts.models import User
from apps.accounts.serializers import UserSerializer
from apps.learning.models import Course
from apps.learning.serializers import CourseListSerializer

from .models import Assessment, SupportMessage, SupportTicket


class AssessmentSerializer(serializers.ModelSerializer):
    course = CourseListSerializer(read_only=True)
    student = UserSerializer(read_only=True)
    teacher = UserSerializer(read_only=True)

    class Meta:
        model = Assessment
        fields = ("id", "course", "student", "teacher", "score", "feedback", "created_at", "updated_at")


class AssessmentWriteSerializer(serializers.ModelSerializer):
    student = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(role=User.Role.STUDENT),
    )

    class Meta:
        model = Assessment
        fields = ("id", "course", "student", "score", "feedback")
        read_only_fields = ("id",)

class SupportMessageSerializer(serializers.ModelSerializer):
    author = UserSerializer(read_only=True)

    class Meta:
        model = SupportMessage
        fields = ("id", "author", "content", "created_at")


class SupportTicketSerializer(serializers.ModelSerializer):
    student = UserSerializer(read_only=True)
    assigned_to = UserSerializer(read_only=True)
    course = CourseListSerializer(read_only=True)
    messages = SupportMessageSerializer(many=True, read_only=True)

    class Meta:
        model = SupportTicket
        fields = (
            "id",
            "student",
            "course",
            "assigned_to",
            "subject",
            "status",
            "messages",
            "created_at",
            "updated_at",
        )


class SupportTicketWriteSerializer(serializers.ModelSerializer):
    course = serializers.PrimaryKeyRelatedField(
        queryset=Course.objects.filter(published=True),
        required=False,
        allow_null=True,
    )
    content = serializers.CharField(write_only=True, trim_whitespace=True, max_length=5000)

    class Meta:
        model = SupportTicket
        fields = ("course", "subject", "content")


class SupportMessageWriteSerializer(serializers.Serializer):
    content = serializers.CharField(trim_whitespace=True, max_length=5000)
