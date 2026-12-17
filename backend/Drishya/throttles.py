from rest_framework.settings import api_settings
from rest_framework.throttling import UserRateThrottle


class RoleBasedUserRateThrottle(UserRateThrottle):
    """
    Role-aware hourly UserRateThrottle:
    - STUDENT: 50 requests/hour
    - TEACHER, LIBRARIAN: 100 requests/hour
    - MANAGEMENT, PRINCIPAL: 200 requests/hour
    """

    scope = "user"

    ROLE_SCOPES = {
        "STUDENT": "student",
        "TEACHER": "teacher",
        "LIBRARIAN": "librarian",
        "MANAGEMENT": "management",
        "PRINCIPAL": "principal",
    }

    DEFAULT_RATES = {
        "student": "50/hour",
        "teacher": "100/hour",
        "librarian": "100/hour",
        "management": "200/hour",
        "principal": "200/hour",
    }

    def get_rate_for_scope(self, scope):
        configured = getattr(api_settings, "DEFAULT_THROTTLE_RATES", None) or {}
        if scope in configured and configured[scope] is not None:
            return configured[scope]
        return self.DEFAULT_RATES.get(scope, self.DEFAULT_RATES["user"])

    def allow_request(self, request, view):
        user = getattr(request, "user", None)
        if user and user.is_authenticated:
            role = (getattr(user, "role", "") or "").upper()
            self.scope = self.ROLE_SCOPES.get(role, "user")
        else:
            self.scope = "user"

        self.rate = self.get_rate_for_scope(self.scope)
        self.num_requests, self.duration = self.parse_rate(self.rate)
        return super().allow_request(request, view)
