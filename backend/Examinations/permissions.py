from rest_framework.permissions import BasePermission
from Management.models import TeacherClassSubject


class IsTeacherUser(BasePermission):
    """Allows access only to authenticated teachers."""
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == "TEACHER"
            and hasattr(request.user, "teacher_profile")
        )


class IsStudentUser(BasePermission):
    """Allows access only to authenticated students."""
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == "STUDENT"
            and hasattr(request.user, "student_profile")
        )


class IsManagementOrPrincipalUser(BasePermission):
    """Allows access to Management and Principal (read-only analytics)."""
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role in ["MANAGEMENT", "PRINCIPAL"]
        )


class IsTeacherOrManagementUser(BasePermission):
    """Allows access to authenticated teachers (with profile), Management, and Principal."""
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.user.role in ["MANAGEMENT", "PRINCIPAL", "ADMIN"]:
            return True
        return bool(request.user.role == "TEACHER" and hasattr(request.user, "teacher_profile"))


def is_teacher_authorized_for_class_subject(teacher, class_section, subject):
    """
    Validates whether the teacher is authorized to teach the specified class_section and subject.
    Checks:
    1. TeacherClassSubject allocation record
    2. Direct ManyToMany assignments (assigned_classes and assigned_subjects)
    """
    if not teacher or not class_section or not subject:
        return False

    class_id = getattr(class_section, "id", class_section)
    subject_id = getattr(subject, "id", subject)

    # Check 1: TeacherClassSubject allocation
    has_allocation = TeacherClassSubject.objects.filter(
        teacher=teacher,
        class_section_id=class_id,
        subject_id=subject_id
    ).exists()

    if has_allocation:
        return True

    # Check 2: Direct ManyToMany assignments
    has_class = teacher.assigned_classes.filter(id=class_id).exists()
    has_subject = teacher.assigned_subjects.filter(id=subject_id).exists()

    return has_class and has_subject
