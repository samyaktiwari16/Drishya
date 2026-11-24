
from django.contrib import admin
from .models import (
    ManagementProfile,
    ClassSection,
    Subject,
    TeacherClassSubject,
    Timetable,
    Notice,
)

@admin.register(ManagementProfile)
class ManagementProfileAdmin(admin.ModelAdmin):

    list_display = (
        "id",
        "employee_id",
        "username",
        "first_name",
        "last_name",
        "year_of_experience",
        "qualification",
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

    ordering = ("-joining_date",)

    def username(self, obj):
        return obj.user.username

    def first_name(self, obj):
        return obj.user.first_name

    def last_name(self, obj):
        return obj.user.last_name

    username.short_description = "Username"
    first_name.short_description = "First Name"
    last_name.short_description = "Last Name"


@admin.register(ClassSection)
class ClassSectionAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "standard",
        "section",
        "class_teacher",
    )
    list_filter = (
        "standard",
        "section",
    )
    search_fields = (
        "standard",
        "section",
        "class_teacher__user__username",
    )


@admin.register(Subject)
class SubjectAdmin(admin.ModelAdmin):
    list_display = (
        "code",
        "name",
    )
    search_fields = (
        "name",
        "code",
    )


@admin.register(TeacherClassSubject)
class TeacherClassSubjectAdmin(admin.ModelAdmin):
    list_display = (
        "teacher",
        "class_section",
        "subject",
        "created_at",
    )
    list_filter = (
        "class_section",
        "subject",
    )
    search_fields = (
        "teacher__user__username",
        "teacher__user__first_name",
        "teacher__user__last_name",
        "subject__name",
        "subject__code",
    )


@admin.register(Timetable)
class TimetableAdmin(admin.ModelAdmin):
    list_display = (
        "class_section",
        "day",
        "period",
        "subject",
        "teacher",
    )
    list_filter = (
        "day",
        "class_section",
        "subject",
    )
    search_fields = (
        "class_section__standard",
        "class_section__section",
        "subject__name",
        "subject__code",
        "teacher__user__username",
    )


@admin.register(Notice)
class NoticeAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "created_by",
        "created_at",
        "is_active",
    )
    list_filter = (
        "is_active",
        "created_at",
    )
    search_fields = (
        "title",
        "description",
        "created_by__user__username",
    )