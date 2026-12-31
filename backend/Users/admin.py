from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from django.core.exceptions import PermissionDenied
from .models import User


@admin.register(User)
class CustomUserAdmin(UserAdmin):

    list_display = (
        "username",
        "email",
        "first_name",
        "last_name",
        "role",
        "is_active",
        "is_staff",
        "is_superuser",
    )

    search_fields = (
        "username",
        "email",
        "first_name",
        "last_name",
    )

    list_filter = (
        "role",
        "is_active",
        "is_staff",
        "is_superuser",
    )

    ordering = ("username",)

    fieldsets = UserAdmin.fieldsets + (
        ("Drishya Role", {"fields": ("role",)}),
    )

    add_fieldsets = UserAdmin.add_fieldsets + (
        ("Drishya Role", {"fields": ("role", "email", "first_name", "last_name")}),
    )

    def user_change_password(self, request, id, form_url=""):
        target = self.get_object(request, id)
        if target is not None and (target.role or "").upper() == "PRINCIPAL" and not request.user.is_superuser:
            raise PermissionDenied("Only a superuser can change the Principal account password.")
        return super().user_change_password(request, id, form_url=form_url)

    def get_readonly_fields(self, request, obj=None):
        readonly = list(super().get_readonly_fields(request, obj=obj))
        if obj is not None and (obj.role or "").upper() == "PRINCIPAL" and not request.user.is_superuser:
            if "password" not in readonly:
                readonly.append("password")
            if "role" not in readonly:
                readonly.append("role")
        return tuple(readonly)