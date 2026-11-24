from rest_framework.permissions import BasePermission
from .services import teacher_has_school_wide_read, teacher_can_export


class IsPrincipalAttendanceViewer(BasePermission):
    """Allows access exclusively to Principal users."""
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == "PRINCIPAL"
        )


class IsManagementAttendanceViewer(BasePermission):
    """Allows access to Management or Principal users."""
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role in ["MANAGEMENT", "PRINCIPAL"]
        )


class IsTeacherAttendanceViewer(BasePermission):
    """
    Allows access to Teacher (and staff like Management/Principal).
    Teachers will be scoped to their assigned classes unless school-wide read is enabled.
    """
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role in ["TEACHER", "MANAGEMENT", "PRINCIPAL"]
        )


class IsStudentAttendanceViewer(BasePermission):
    """Allows access to Student users for self-service endpoints."""
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == "STUDENT"
            and hasattr(request.user, "student_profile")
        )


class CanManageAttendanceSettings(BasePermission):
    """Allows configuring attendance mode and rules (Management and Principal)."""
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role in ["MANAGEMENT", "PRINCIPAL"]
        )


class CanExportAttendance(BasePermission):
    """
    Enforces export permissions:
    - Principal and Management always allowed.
    - Teachers allowed only when explicit export permission or global setting is enabled.
    - Students / others denied.
    """
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False

        if request.user.role in ["MANAGEMENT", "PRINCIPAL"]:
            return True

        if request.user.role == "TEACHER" and hasattr(request.user, "teacher_profile"):
            return teacher_can_export(request.user.teacher_profile)

        return False
