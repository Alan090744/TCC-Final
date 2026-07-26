"""Role-aware permissions shared by learning endpoints."""

from rest_framework.permissions import BasePermission


class IsStudent(BasePermission):
    message = "Esta operação é exclusiva para alunos."

    def has_permission(self, request, view) -> bool:
        return bool(request.user and request.user.is_authenticated and request.user.is_student)


class IsTeacher(BasePermission):
    message = "Esta operação é exclusiva para professores."

    def has_permission(self, request, view) -> bool:
        return bool(request.user and request.user.is_authenticated and request.user.is_teacher)
