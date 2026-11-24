
from django.contrib import admin
from .models import (
    TeacherProfile,
    Assignment,
    Test,
    TestMarks,
)


@admin.register(TeacherProfile)
class TeacherProfileAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "employee_id",
        "user",
        "qualification",
        "year_of_experience",
        "joining_date",
    )

    search_fields = (
        "employee_id",
        "user__username",
        "user__first_name",
        "user__last_name",
        "user__email",
    )

    list_filter = (
        "qualification",
        "joining_date",
    )


@admin.register(Assignment)
class AssignmentAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "teacher",
        "subject",
        "due_date",
        "created_at",
    )

    list_filter = (
        "subject",
        "due_date",
        "created_at",
    )

    search_fields = (
        "title",
        "description",
        "teacher__user__username",
        "teacher__user__first_name",
        "teacher__user__last_name",
        "subject__name",
        "subject__code",
    )


@admin.register(Test)
class TestAdmin(admin.ModelAdmin):
    list_display = (
        "name",
        "class_section",
        "subject",
        "total_marks",
        "test_date",
    )

    list_filter = (
        "class_section",
        "subject",
        "test_date",
    )

    search_fields = (
        "name",
        "class_section__standard",
        "class_section__section",
        "subject__name",
        "subject__code",
    )


@admin.register(TestMarks)
class TestMarksAdmin(admin.ModelAdmin):
    list_display = (
        "student",
        "test",
        "teacher",
        "marks_obtained",
        "remarks",
        "created_at",
    )

    list_filter = (
        "test",
        "teacher",
        "created_at",
    )

    search_fields = (
        "student__user__username",
        "student__user__first_name",
        "student__user__last_name",
        "test__name",
        "teacher__user__username",
    )