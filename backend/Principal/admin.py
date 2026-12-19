from django.contrib import admin
from .models import PrincipalProfile


@admin.register(PrincipalProfile)
class PrincipalProfileAdmin(admin.ModelAdmin):
    list_display = (
        "employee_id",
        "user",
        "qualification",
        "year_of_experience",
        "joining_date",
        "is_active",
    )
    search_fields = (
        "employee_id",
        "user__username",
        "user__first_name",
        "user__last_name",
        "user__email",
    )
    list_filter = ("is_active",)
