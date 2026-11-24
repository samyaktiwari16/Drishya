from django.contrib import admin
from .models import (
    AttendanceSettings,
    AttendancePeriodConfig,
    TeacherAttendancePermission,
    AttendanceSession,
    AttendanceRecord,
    AttendanceAuditLog,
    StudentCodeAttempt,
)


@admin.register(AttendanceSettings)
class AttendanceSettingsAdmin(admin.ModelAdmin):
    list_display = ("attendance_mode", "total_periods", "code_validity_minutes", "low_attendance_threshold", "updated_at")


@admin.register(AttendancePeriodConfig)
class AttendancePeriodConfigAdmin(admin.ModelAdmin):
    list_display = ("period_number", "name", "start_time", "end_time", "is_active", "requires_attendance")


@admin.register(TeacherAttendancePermission)
class TeacherAttendancePermissionAdmin(admin.ModelAdmin):
    list_display = ("teacher", "has_school_wide_read_access", "can_export_attendance", "updated_at")


@admin.register(AttendanceSession)
class AttendanceSessionAdmin(admin.ModelAdmin):
    list_display = ("id", "class_section", "date", "session_type", "period", "status", "created_by", "created_at")
    list_filter = ("status", "session_type", "date")
    search_fields = ("class_section__standard", "class_section__section", "code")


@admin.register(AttendanceRecord)
class AttendanceRecordAdmin(admin.ModelAdmin):
    list_display = ("id", "session", "student", "status", "source", "marked_by", "updated_at")
    list_filter = ("status", "source")
    search_fields = ("student__user__username", "student__admission_number")


@admin.register(AttendanceAuditLog)
class AttendanceAuditLogAdmin(admin.ModelAdmin):
    list_display = ("timestamp", "action", "session", "student", "previous_status", "new_status", "actor")
    list_filter = ("action", "timestamp")
    search_fields = ("student__admission_number", "actor__username", "reason")


@admin.register(StudentCodeAttempt)
class StudentCodeAttemptAdmin(admin.ModelAdmin):
    list_display = ("timestamp", "student", "attempted_code", "successful", "ip_address")
    list_filter = ("successful", "timestamp")
