from rest_framework.permissions import BasePermission


class IsPrincipal(BasePermission):
    """Restricts endpoint access exclusively to the Principal account."""

    message = "Only the Principal is authorized to access this resource."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and (request.user.role or "").upper() == "PRINCIPAL"
        )
