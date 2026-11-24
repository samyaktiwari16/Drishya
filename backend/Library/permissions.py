from rest_framework.permissions import BasePermission


class IsLibrarian(BasePermission):
    """Only authenticated LIBRARIAN users."""

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.role == "LIBRARIAN"
        )

class IsTeacher(BasePermission):
    """Only authenticated TEACHER users."""

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.role == "TEACHER"
        )


class IsLibrarianOrReadOnlyStaff(BasePermission):
    """
    Librarians can do anything.
    Management/Principal can read.
    Students/Teachers can read catalog.
    """

    STAFF_ROLES = {"MANAGEMENT", "PRINCIPAL"}

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False

        role = request.user.role

        if role == "LIBRARIAN":
            return True

        # Read-only for all other authenticated roles
        if request.method in ("GET", "HEAD", "OPTIONS"):
            return True

        return False


class IsLibrarianOrStaffReadOnly(BasePermission):
    """Librarian full access; Management/Principal read-only; deny others."""

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False

        role = request.user.role

        if role == "LIBRARIAN":
            return True

        if role in ("MANAGEMENT", "PRINCIPAL") and request.method in (
            "GET",
            "HEAD",
            "OPTIONS",
        ):
            return True

        return False


class IsLibrarianOrManagementOrPrincipal(BasePermission):
    """Librarian, Management, or Principal."""

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        return request.user.role in ("LIBRARIAN", "MANAGEMENT", "PRINCIPAL")
