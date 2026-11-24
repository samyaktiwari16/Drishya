from django.db import models
from django.db.models import Q
from django.utils import timezone


class AttendanceSettings(models.Model):
    """
    Singleton model to hold school-wide attendance configuration.
    Management can switch between CLASS_TEACHER (daily) and EVERY_PERIOD modes.
    """
    MODE_CHOICES = (
        ("CLASS_TEACHER", "Class-Teacher Daily"),
        ("EVERY_PERIOD", "Every-Period"),
    )

    attendance_mode = models.CharField(
        max_length=20,
        choices=MODE_CHOICES,
        default="CLASS_TEACHER",
        help_text="Active school-wide attendance mode"
    )
    total_periods = models.PositiveIntegerField(
        default=8,
        help_text="Total number of periods per day if Every-Period mode is active"
    )
    code_validity_minutes = models.PositiveIntegerField(
        default=10,
        help_text="Duration in minutes that an attendance code remains active"
    )
    allow_student_checkin = models.BooleanField(
        default=True,
        help_text="Allow students to submit self-check-in attendance codes"
    )
    low_attendance_threshold = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=75.00,
        help_text="Percentage below which low-attendance alerts trigger"
    )
    late_credit_percentage = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=100.00,
        help_text="Weight percentage given to Late arrivals (e.g. 100% = 1 present, 50% = 0.5 present)"
    )
    excused_counts_as_present = models.BooleanField(
        default=True,
        help_text="Whether excused absences count as attended in percentage calculations"
    )
    default_unmarked_status = models.CharField(
        max_length=10,
        choices=(("ABSENT", "Absent"), ("EXCUSED", "Excused")),
        default="ABSENT",
        help_text="Status assigned to unmarked students upon session finalization"
    )
    allow_teachers_school_wide_read = models.BooleanField(
        default=False,
        help_text="Global setting: allow all teachers read-only access to school-wide attendance"
    )
    allow_teachers_export = models.BooleanField(
        default=False,
        help_text="Global setting: allow teachers to export attendance reports to CSV"
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Attendance Settings"
        verbose_name_plural = "Attendance Settings"

    def __str__(self):
        return f"Attendance Settings ({self.attendance_mode})"

    @classmethod
    def get_settings(cls):
        """Returns the single settings object, creating defaults if not present."""
        settings = cls.objects.first()
        if not settings:
            settings = cls.objects.create()
        return settings


class AttendancePeriodConfig(models.Model):
    """
    Configuration for period labels and times when Every-Period mode is used.
    """
    period_number = models.PositiveIntegerField(unique=True)
    name = models.CharField(max_length=60)
    start_time = models.TimeField(null=True, blank=True)
    end_time = models.TimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    requires_attendance = models.BooleanField(
        default=True,
        help_text="Whether this period requires mandatory attendance taking"
    )

    class Meta:
        ordering = ["period_number"]
        verbose_name = "Period Configuration"
        verbose_name_plural = "Period Configurations"

    def __str__(self):
        return f"Period {self.period_number}: {self.name}"


class TeacherAttendancePermission(models.Model):
    """
    Granular permission overrides for individual teachers configured by Principal/Management.
    """
    teacher = models.OneToOneField(
        "Teacher.TeacherProfile",
        on_delete=models.CASCADE,
        related_name="attendance_permission"
    )
    has_school_wide_read_access = models.BooleanField(
        default=False,
        help_text="Can search any student and view attendance across all school classes"
    )
    can_export_attendance = models.BooleanField(
        default=False,
        help_text="Explicit permission to export attendance reports to CSV"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Attendance Permission for {self.teacher.user.username}"


class AttendanceSession(models.Model):
    """
    An attendance session conducted for a class section on a given date (and period if Every-Period mode).
    """
    SESSION_TYPE_CHOICES = (
        ("CLASS_TEACHER", "Class-Teacher Daily"),
        ("EVERY_PERIOD", "Every-Period"),
    )
    STATUS_CHOICES = (
        ("OPEN", "Open"),
        ("CLOSED", "Closed"),
        ("FINALIZED", "Finalized"),
    )

    class_section = models.ForeignKey(
        "Management.ClassSection",
        on_delete=models.PROTECT,
        related_name="attendance_sessions"
    )
    date = models.DateField(default=timezone.now)
    session_type = models.CharField(
        max_length=20,
        choices=SESSION_TYPE_CHOICES
    )
    period = models.PositiveIntegerField(
        null=True,
        blank=True,
        help_text="Period number (only applicable in Every-Period mode)"
    )
    subject = models.ForeignKey(
        "Management.Subject",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="attendance_sessions"
    )
    created_by = models.ForeignKey(
        "Users.User",
        on_delete=models.PROTECT,
        related_name="created_attendance_sessions"
    )

    code = models.CharField(max_length=16, blank=True, default="")
    code_expires_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default="OPEN"
    )

    created_at = models.DateTimeField(auto_now_add=True)
    closed_at = models.DateTimeField(null=True, blank=True)
    finalized_at = models.DateTimeField(null=True, blank=True)
    finalized_by = models.ForeignKey(
        "Users.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="finalized_attendance_sessions"
    )

    reopened_at = models.DateTimeField(null=True, blank=True)
    reopened_by = models.ForeignKey(
        "Users.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reopened_attendance_sessions"
    )
    reopen_reason = models.TextField(blank=True, default="")

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["class_section", "date", "session_type"],
                condition=Q(session_type="CLASS_TEACHER"),
                name="unique_class_teacher_daily_session"
            ),
            models.UniqueConstraint(
                fields=["class_section", "date", "period", "session_type"],
                condition=Q(session_type="EVERY_PERIOD"),
                name="unique_every_period_session"
            ),
        ]
        ordering = ["-date", "-period", "-created_at"]

    def is_code_active(self):
        """Checks if student code check-in is currently allowed."""
        if self.status != "OPEN" or not self.code or not self.code_expires_at:
            return False
        return timezone.now() <= self.code_expires_at

    def __str__(self):
        if self.session_type == "EVERY_PERIOD":
            return f"{self.class_section} - {self.date} - Period {self.period} ({self.status})"
        return f"{self.class_section} - {self.date} - Daily ({self.status})"


class AttendanceRecord(models.Model):
    """
    Individual attendance record for a student in an AttendanceSession.
    """
    STATUS_CHOICES = (
        ("PRESENT", "Present"),
        ("ABSENT", "Absent"),
        ("LATE", "Late"),
        ("EXCUSED", "Excused"),
    )
    SOURCE_CHOICES = (
        ("MANUAL", "Manual Entry"),
        ("STUDENT_CODE", "Student Code Self-Check-In"),
    )

    session = models.ForeignKey(
        AttendanceSession,
        on_delete=models.CASCADE,
        related_name="records"
    )
    student = models.ForeignKey(
        "Student.StudentProfile",
        on_delete=models.PROTECT,
        related_name="attendance_records"
    )
    status = models.CharField(
        max_length=10,
        choices=STATUS_CHOICES,
        default="ABSENT"
    )
    source = models.CharField(
        max_length=20,
        choices=SOURCE_CHOICES,
        default="MANUAL"
    )
    marked_by = models.ForeignKey(
        "Users.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="marked_attendance_records"
    )
    recorded_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    correction_reason = models.TextField(blank=True, default="")

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["session", "student"],
                name="unique_session_student_attendance"
            )
        ]
        ordering = ["student__admission_number"]

    def __str__(self):
        return f"{self.student.user.username} - {self.session} - {self.status}"


class AttendanceAuditLog(models.Model):
    """
    Complete audit trail of all attendance session events, record modifications,
    corrections, and reopenings.
    """
    ACTION_CHOICES = (
        ("SESSION_CREATED", "Session Created"),
        ("CODE_GENERATED", "Code Generated"),
        ("CODE_CLOSED", "Code Closed"),
        ("CODE_SUBMITTED", "Code Submitted by Student"),
        ("MANUAL_RECORD_SAVED", "Manual Record Saved"),
        ("RECORD_CORRECTED", "Record Corrected"),
        ("SESSION_FINALIZED", "Session Finalized"),
        ("SESSION_REOPENED", "Session Reopened"),
    )

    session = models.ForeignKey(
        AttendanceSession,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="audit_logs"
    )
    record = models.ForeignKey(
        AttendanceRecord,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="audit_logs"
    )
    student = models.ForeignKey(
        "Student.StudentProfile",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="attendance_audit_logs"
    )
    action = models.CharField(max_length=50, choices=ACTION_CHOICES)
    previous_status = models.CharField(max_length=20, blank=True, default="")
    new_status = models.CharField(max_length=20, blank=True, default="")
    actor = models.ForeignKey(
        "Users.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="attendance_audit_logs"
    )
    reason = models.TextField(blank=True, default="")
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    timestamp = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-timestamp"]

    def __str__(self):
        actor_name = self.actor.username if self.actor else "System"
        return f"[{self.timestamp.strftime('%Y-%m-%d %H:%M')}] {self.action} by {actor_name}"


class StudentCodeAttempt(models.Model):
    """
    Logs student code submission attempts for rate-limiting and security brute-force protection.
    """
    student = models.ForeignKey(
        "Student.StudentProfile",
        on_delete=models.CASCADE,
        related_name="code_attempts"
    )
    session = models.ForeignKey(
        AttendanceSession,
        on_delete=models.SET_NULL,
        null=True,
        blank=True
    )
    attempted_code = models.CharField(max_length=20)
    successful = models.BooleanField(default=False)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    timestamp = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-timestamp"]

    def __str__(self):
        return f"{self.student.user.username} attempt at {self.timestamp} (Success: {self.successful})"
