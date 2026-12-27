from rest_framework.permissions import BasePermission
from Management.models import ManagementProfile


class IsStudent(BasePermission):
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == "STUDENT"
        )


class IsTeacher(BasePermission):
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role in ["TEACHER", "MANAGEMENT", "PRINCIPAL"]
        )


class IsLibrarian(BasePermission):
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role in ["LIBRARIAN", "MANAGEMENT", "PRINCIPAL"]
        )


class IsManagement(BasePermission):
    """Allows access to Management and Principal (since Principal has full management access)."""
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role in ["MANAGEMENT", "PRINCIPAL"]
        )


class IsPrincipal(BasePermission):
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == "PRINCIPAL"
        )


class IsPrincipalOrHeadManagement(BasePermission):
    """Allows access to Principal or Head Management."""
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False

        if request.user.role == "PRINCIPAL":
            return True

        if request.user.role == "MANAGEMENT":
            try:
                return (
                    request.user.management_profile.management_level
                    == "HEAD"
                )
            except Exception:
                return False

        return False


class CanPublishNotice(BasePermission):
    """
    Principal, Head Management, Management Staff, and Management superusers
    can publish, update, and delete notices.
    """

    def has_permission(self, request, view):
        user = request.user

        if not user or not user.is_authenticated:
            return False

        role = (getattr(user, "role", "") or "").strip().upper()

        # Principal can publish notices
        if role == "PRINCIPAL":
            return True

        # Head Management, Management Staff, and Management superusers can publish
        if role == "MANAGEMENT":
            if getattr(user, "is_superuser", False):
                return True
            management_profile = getattr(
                user, "management_profile", None
            )

            return (
                management_profile is not None
                and (getattr(management_profile, "management_level", "") or "").strip().upper() in (
                    "HEAD",
                    "STAFF",
                )
            )

        return False


class CanRegisterStudent(BasePermission):
    """
    Only Management Staff and Management Head (and Principal) can register students.
    Teachers, Librarians, and Students have NO access to register students.
    """
    message = "Only Management Staff and Management Head are authorized to register students."

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False

        # Teachers explicitly prohibited from registering students
        if user.role == "TEACHER":
            return False

        if user.role == "PRINCIPAL":
            return True

        if user.role == "MANAGEMENT":
            if user.is_superuser:
                return True
            management_profile = getattr(
                user, "management_profile", None
            )
            return (
                management_profile is not None
                and (management_profile.management_level or "").strip().upper() in [
                    "HEAD",
                    "STAFF",
                ]
            )

        return False


def can_manage_user(editor, target):
    """
    Determines whether the editor can manage (edit profile, activate/deactivate) the target user based on hierarchy:
    - Nobody can manage their own profile / status through administrative endpoints.
    - Principal account cannot be managed by anyone else through this hierarchy.
    - Principal can activate / deactivate / manage ANY non-superuser user:
      Management Head, Management Staff, Teacher, Librarian, and Student.
    - Management Head and Management Staff both can activate and deactivate librarian, teacher, student as well.
    - Management Head can also activate/deactivate Management Staff.
    """
    if not editor or not editor.is_authenticated or not target:
        return False

    # Nobody can edit or deactivate their own profile through administrative endpoints.
    if editor.pk == target.pk:
        return False

    # Principal account and private superuser accounts cannot be managed through this hierarchy
    if target.role == "PRINCIPAL" or target.is_superuser:
        return False

    # Principal can activate/deactivate/manage any non-superuser user across all roles
    if editor.role == "PRINCIPAL":
        return target.role in ("MANAGEMENT", "TEACHER", "LIBRARIAN", "STUDENT")

    if editor.role == "MANAGEMENT":
        editor_profile = getattr(
            editor, "management_profile", None
        )
        if editor_profile is None:
            return False

        # Management Head can activate and deactivate librarian, teacher, student as well, plus staff
        if editor_profile.management_level == "HEAD":
            if target.role in ("TEACHER", "LIBRARIAN", "STUDENT"):
                return True

            target_profile = getattr(
                target, "management_profile", None
            )
            return (
                target.role == "MANAGEMENT"
                and target_profile is not None
                and target_profile.management_level == "STAFF"
            )

        # Management Staff can activate and deactivate librarian, teacher, student
        if editor_profile.management_level == "STAFF":
            return target.role in ("TEACHER", "LIBRARIAN", "STUDENT")

    return False


# Backward compatibility alias
can_edit_staff = can_manage_user

