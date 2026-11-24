from django.contrib import admin
from .models import StudentProfile


@admin.register(StudentProfile)
class StudentAdmin(admin.ModelAdmin):

    list_display = (
        "username",
        "first_name",
        "last_name",
        "email",
        "admission_number",
        "admission_date",
        "class_section"
    )

    search_fields = (
        "user__username",
        "user__first_name",
        "user__last_name",
        "user__email",
        "enrollment_number",
    )

    ordering = ("-admission_date",)

    def username(self, obj):
        return obj.user.username

    def first_name(self, obj):
        return obj.user.first_name

    def last_name(self, obj):
        return obj.user.last_name

    def email(self, obj):
        return obj.user.email

    username.short_description = "Username"
    first_name.short_description = "First Name"
    last_name.short_description = "Last Name"
    email.short_description = "Email"