from rest_framework import serializers
from .models import (
    AttendanceSettings,
    AttendancePeriodConfig,
    TeacherAttendancePermission,
    AttendanceSession,
    AttendanceRecord,
    AttendanceAuditLog,
)
from Student.models import StudentProfile
from Management.models import ClassSection, Subject
from Users.models import User


class AttendanceSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = AttendanceSettings
        fields = "__all__"
        read_only_fields = ("id", "created_at", "updated_at")


class AttendancePeriodConfigSerializer(serializers.ModelSerializer):
    class Meta:
        model = AttendancePeriodConfig
        fields = "__all__"


class TeacherAttendancePermissionSerializer(serializers.ModelSerializer):
    teacher_id = serializers.IntegerField(source="teacher.id", read_only=True)
    teacher_name = serializers.SerializerMethodField()
    employee_id = serializers.CharField(source="teacher.employee_id", read_only=True)

    class Meta:
        model = TeacherAttendancePermission
        fields = (
            "id",
            "teacher_id",
            "teacher_name",
            "employee_id",
            "has_school_wide_read_access",
            "can_export_attendance",
            "created_at",
            "updated_at",
        )

    def get_teacher_name(self, obj):
        u = obj.teacher.user
        name = f"{u.first_name} {u.last_name}".strip()
        return name or u.username


class AttendanceRecordSerializer(serializers.ModelSerializer):
    student_name = serializers.SerializerMethodField()
    admission_number = serializers.CharField(source="student.admission_number", read_only=True)
    marked_by_name = serializers.SerializerMethodField()
    session_date = serializers.DateField(source="session.date", read_only=True)
    session_type = serializers.CharField(source="session.session_type", read_only=True)
    period = serializers.IntegerField(source="session.period", read_only=True)
    subject_name = serializers.SerializerMethodField()

    class Meta:
        model = AttendanceRecord
        fields = (
            "id",
            "session",
            "session_date",
            "session_type",
            "period",
            "subject_name",
            "student",
            "student_name",
            "admission_number",
            "status",
            "source",
            "marked_by",
            "marked_by_name",
            "recorded_at",
            "updated_at",
            "correction_reason",
        )
        read_only_fields = ("id", "recorded_at", "updated_at")

    def get_student_name(self, obj):
        u = obj.student.user
        return f"{u.first_name} {u.last_name}".strip() or u.username

    def get_marked_by_name(self, obj):
        if not obj.marked_by:
            return "System / Code"
        return f"{obj.marked_by.first_name} {obj.marked_by.last_name}".strip() or obj.marked_by.username

    def get_subject_name(self, obj):
        if obj.session.subject:
            return obj.session.subject.name
        return None


class AttendanceSessionListSerializer(serializers.ModelSerializer):
    class_section_name = serializers.SerializerMethodField()
    created_by_name = serializers.SerializerMethodField()
    subject_name = serializers.SerializerMethodField()
    is_code_active = serializers.BooleanField(read_only=True)
    total_enrolled = serializers.SerializerMethodField()
    present_count = serializers.SerializerMethodField()
    absent_count = serializers.SerializerMethodField()
    late_count = serializers.SerializerMethodField()
    excused_count = serializers.SerializerMethodField()
    unmarked_count = serializers.SerializerMethodField()

    class Meta:
        model = AttendanceSession
        fields = (
            "id",
            "class_section",
            "class_section_name",
            "date",
            "session_type",
            "period",
            "subject",
            "subject_name",
            "created_by",
            "created_by_name",
            "code",
            "code_expires_at",
            "status",
            "is_code_active",
            "created_at",
            "closed_at",
            "finalized_at",
            "reopened_at",
            "reopen_reason",
            "total_enrolled",
            "present_count",
            "absent_count",
            "late_count",
            "excused_count",
            "unmarked_count",
        )

    def get_class_section_name(self, obj):
        return str(obj.class_section)

    def get_created_by_name(self, obj):
        u = obj.created_by
        return f"{u.first_name} {u.last_name}".strip() or u.username

    def get_subject_name(self, obj):
        return obj.subject.name if obj.subject else None

    def get_total_enrolled(self, obj):
        return obj.class_section.students.filter(user__is_active=True).count()

    def get_present_count(self, obj):
        return obj.records.filter(status="PRESENT").count()

    def get_absent_count(self, obj):
        return obj.records.filter(status="ABSENT").count()

    def get_late_count(self, obj):
        return obj.records.filter(status="LATE").count()

    def get_excused_count(self, obj):
        return obj.records.filter(status="EXCUSED").count()

    def get_unmarked_count(self, obj):
        enrolled = self.get_total_enrolled(obj)
        marked = obj.records.count()
        return max(0, enrolled - marked)


class AttendanceAuditLogSerializer(serializers.ModelSerializer):
    actor_name = serializers.SerializerMethodField()
    student_name = serializers.SerializerMethodField()
    admission_number = serializers.CharField(source="student.admission_number", read_only=True)
    session_label = serializers.SerializerMethodField()

    class Meta:
        model = AttendanceAuditLog
        fields = (
            "id",
            "session",
            "session_label",
            "record",
            "student",
            "student_name",
            "admission_number",
            "action",
            "previous_status",
            "new_status",
            "actor",
            "actor_name",
            "reason",
            "ip_address",
            "timestamp",
        )

    def get_actor_name(self, obj):
        if not obj.actor:
            return "System"
        return f"{obj.actor.first_name} {obj.actor.last_name}".strip() or obj.actor.username

    def get_student_name(self, obj):
        if not obj.student:
            return ""
        u = obj.student.user
        return f"{u.first_name} {u.last_name}".strip() or u.username

    def get_session_label(self, obj):
        if not obj.session:
            return ""
        return str(obj.session)


class SubmitCodeSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=20, required=True)


class ManualRecordItemSerializer(serializers.Serializer):
    student_id = serializers.IntegerField(required=True)
    status = serializers.ChoiceField(
        choices=["PRESENT", "ABSENT", "LATE", "EXCUSED"],
        required=True
    )
    correction_reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class ManualAttendanceSubmitSerializer(serializers.Serializer):
    records = ManualRecordItemSerializer(many=True, required=True)
    finalize = serializers.BooleanField(required=False, default=False)


class AttendanceCorrectionSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=["PRESENT", "ABSENT", "LATE", "EXCUSED"])
    reason = serializers.CharField(required=True, min_length=3, help_text="Reason for correction is required for audit trail")


class SessionReopenSerializer(serializers.Serializer):
    reason = serializers.CharField(required=True, min_length=3, help_text="Reason for reopening session is required for audit trail")
