import csv
import secrets
from datetime import timedelta
from decimal import Decimal
from django.db import transaction
from django.http import HttpResponse
from django.utils import timezone
from django.db.models import Q, Count

from .models import (
    AttendanceSettings,
    AttendancePeriodConfig,
    AttendanceSession,
    AttendanceRecord,
    AttendanceAuditLog,
    StudentCodeAttempt,
    TeacherAttendancePermission,
)
from Student.models import StudentProfile
from Management.models import ClassSection, TeacherClassSubject, Timetable


def generate_attendance_code(length=6):
    """
    Generates a cryptographically secure, human-readable attendance code.
    Excludes ambiguous characters (0, O, 1, I).
    """
    alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
    return "".join(secrets.choice(alphabet) for _ in range(length))


def get_client_ip(request):
    """Extracts client IP address safely from request headers."""
    if not request:
        return None
    x_forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
    if x_forwarded_for:
        ip = x_forwarded_for.split(",")[0].strip()
    else:
        ip = request.META.get("REMOTE_ADDR")
    return ip


def check_rate_limit(student_profile, ip_address, max_attempts=5, window_minutes=10):
    """
    Prevents brute-force guessing of attendance codes.
    Returns True if allowed, False if limit exceeded.
    """
    since = timezone.now() - timedelta(minutes=window_minutes)
    
    # Check failed attempts by student
    student_fails = StudentCodeAttempt.objects.filter(
        student=student_profile,
        successful=False,
        timestamp__gte=since
    ).count()
    if student_fails >= max_attempts:
        return False

    # Check failed attempts by IP
    if ip_address:
        ip_fails = StudentCodeAttempt.objects.filter(
            ip_address=ip_address,
            successful=False,
            timestamp__gte=since
        ).count()
        if ip_fails >= (max_attempts * 2):
            return False

    return True


def submit_student_code(student_profile, code_input, request):
    """
    Validates and processes student self-check-in code.
    Returns (success: bool, message: str, record_data: dict or None).
    """
    ip_address = get_client_ip(request)
    code = (code_input or "").strip().upper()

    # Rate limiting
    if not check_rate_limit(student_profile, ip_address):
        return False, "Too many failed attempts. Please wait 10 minutes or ask your teacher to mark you manually.", None

    if not code:
        return False, "Please provide a valid attendance code.", None

    settings = AttendanceSettings.get_settings()
    if not settings.allow_student_checkin:
        return False, "Student self-check-in is currently disabled by school policy.", None

    now = timezone.now()
    # Search for an open session with this code
    session = AttendanceSession.objects.filter(
        code=code,
        status="OPEN",
        code_expires_at__gte=now
    ).first()

    if not session:
        # Record failed attempt
        StudentCodeAttempt.objects.create(
            student=student_profile,
            session=None,
            attempted_code=code,
            successful=False,
            ip_address=ip_address
        )
        return False, "Invalid or expired attendance code.", None

    # Check if session matches current active school mode
    if session.session_type != settings.attendance_mode:
        StudentCodeAttempt.objects.create(
            student=student_profile,
            session=session,
            attempted_code=code,
            successful=False,
            ip_address=ip_address
        )
        return False, "Invalid or expired attendance code.", None

    # Verify student belongs to this class section
    if student_profile.class_section_id != session.class_section_id:
        StudentCodeAttempt.objects.create(
            student=student_profile,
            session=session,
            attempted_code=code,
            successful=False,
            ip_address=ip_address
        )
        return False, "Invalid or expired attendance code.", None

    with transaction.atomic():
        record = AttendanceRecord.objects.filter(
            session=session,
            student=student_profile
        ).first()

        if record and record.status == "PRESENT":
            return False, "You have already been marked Present for this session.", None

        previous_status = record.status if record else ""

        if record:
            record.status = "PRESENT"
            record.source = "STUDENT_CODE"
            record.marked_by = request.user
            record.save()
        else:
            record = AttendanceRecord.objects.create(
                session=session,
                student=student_profile,
                status="PRESENT",
                source="STUDENT_CODE",
                marked_by=request.user
            )

        # Log successful attempt
        StudentCodeAttempt.objects.create(
            student=student_profile,
            session=session,
            attempted_code=code,
            successful=True,
            ip_address=ip_address
        )

        # Audit log
        AttendanceAuditLog.objects.create(
            session=session,
            record=record,
            student=student_profile,
            action="CODE_SUBMITTED",
            previous_status=previous_status,
            new_status="PRESENT",
            actor=request.user,
            reason="Student self-check-in code entered",
            ip_address=ip_address
        )

    return True, "Your attendance has been recorded successfully!", {
        "record_id": record.id,
        "session_id": session.id,
        "date": str(session.date),
        "period": session.period,
        "status": "PRESENT"
    }


def calculate_student_stats(student_profile, date_from=None, date_to=None, subject_id=None, period=None):
    """
    Computes attendance statistics and percentage for a student.
    Formula:
    Attendance Percentage = (Present + Late * (late_credit / 100) + Excused (if enabled)) / Total Applicable * 100
    """
    settings = AttendanceSettings.get_settings()
    records_qs = AttendanceRecord.objects.filter(student=student_profile)

    if date_from:
        records_qs = records_qs.filter(session__date__gte=date_from)
    if date_to:
        records_qs = records_qs.filter(session__date__lte=date_to)
    if subject_id:
        records_qs = records_qs.filter(session__subject_id=subject_id)
    if period is not None:
        records_qs = records_qs.filter(session__period=period)

    status_counts = records_qs.values("status").annotate(count=Count("id"))
    counts_map = {item["status"]: item["count"] for item in status_counts}

    present_count = counts_map.get("PRESENT", 0)
    absent_count = counts_map.get("ABSENT", 0)
    late_count = counts_map.get("LATE", 0)
    excused_count = counts_map.get("EXCUSED", 0)

    total_applicable = present_count + absent_count + late_count + excused_count

    late_factor = float(settings.late_credit_percentage) / 100.0
    late_credit = late_count * late_factor
    excused_credit = excused_count if settings.excused_counts_as_present else 0.0

    present_equivalent = present_count + late_credit + excused_credit

    if total_applicable > 0:
        percentage = round((present_equivalent / total_applicable) * 100.0, 2)
    else:
        percentage = 100.00

    threshold = float(settings.low_attendance_threshold)
    is_low_attendance = total_applicable > 0 and percentage < threshold

    # Calculate consecutive absent days
    # Get distinct dates where student was absent and had no present/late record
    recent_records = AttendanceRecord.objects.filter(
        student=student_profile
    ).select_related("session").order_by("-session__date", "-session__period")

    # Group by date
    daily_status = {}
    for r in recent_records:
        d = r.session.date
        if d not in daily_status:
            daily_status[d] = []
        daily_status[d].append(r.status)

    consecutive_absent_days = 0
    sorted_dates = sorted(daily_status.keys(), reverse=True)
    for d in sorted_dates:
        statuses = daily_status[d]
        if all(s == "ABSENT" for s in statuses):
            consecutive_absent_days += 1
        elif any(s in ("PRESENT", "LATE") for s in statuses):
            break

    return {
        "student_id": student_profile.id,
        "admission_number": student_profile.admission_number,
        "student_name": f"{student_profile.user.first_name} {student_profile.user.last_name}".strip() or student_profile.user.username,
        "username": student_profile.user.username,
        "class_section_id": student_profile.class_section_id,
        "class_section_name": str(student_profile.class_section) if student_profile.class_section else "",
        "total_applicable_sessions": total_applicable,
        "present_count": present_count,
        "absent_count": absent_count,
        "late_count": late_count,
        "excused_count": excused_count,
        "present_equivalent": round(present_equivalent, 2),
        "attendance_percentage": percentage,
        "low_attendance_threshold": threshold,
        "is_low_attendance": is_low_attendance,
        "consecutive_absent_days": consecutive_absent_days,
    }


def get_teacher_authorized_classes(teacher_profile):
    """
    Returns ClassSections the teacher is authorized to teach or view.
    Checks: class_teacher, assigned_classes, TeacherClassSubject, Timetable.
    """
    class_ids = set()

    # 1. Class teacher of this class
    if hasattr(teacher_profile, "class_section"):
        class_ids.update(teacher_profile.class_section.values_list("id", flat=True))

    # 2. Assigned classes M2M
    if hasattr(teacher_profile, "assigned_classes"):
        class_ids.update(teacher_profile.assigned_classes.values_list("id", flat=True))

    # 3. Subject allocations
    class_ids.update(
        TeacherClassSubject.objects.filter(teacher=teacher_profile).values_list("class_section_id", flat=True)
    )

    # 4. Timetable entries
    class_ids.update(
        Timetable.objects.filter(teacher=teacher_profile).values_list("class_section_id", flat=True)
    )

    return ClassSection.objects.filter(id__in=class_ids, is_active=True)


def teacher_has_school_wide_read(teacher_profile):
    """Checks if teacher has been granted school-wide read access."""
    settings = AttendanceSettings.get_settings()
    if settings.allow_teachers_school_wide_read:
        return True
    try:
        perm = teacher_profile.attendance_permission
        return perm.has_school_wide_read_access
    except TeacherAttendancePermission.DoesNotExist:
        return False


def teacher_can_export(teacher_profile):
    """Checks if teacher has permission to export reports to CSV."""
    settings = AttendanceSettings.get_settings()
    if settings.allow_teachers_export:
        return True
    try:
        perm = teacher_profile.attendance_permission
        return perm.can_export_attendance
    except TeacherAttendancePermission.DoesNotExist:
        return False


def can_teacher_manage_session(teacher_profile, class_section, period=None):
    """
    Validates if a teacher is authorized to conduct attendance for a class (and period).
    """
    settings = AttendanceSettings.get_settings()
    
    # In Class-Teacher mode, normally ONLY the class teacher can conduct daily attendance
    if settings.attendance_mode == "CLASS_TEACHER":
        return class_section.class_teacher_id == teacher_profile.id

    # In Every-Period mode: class teacher OR subject teacher allocated to that class
    if class_section.class_teacher_id == teacher_profile.id:
        return True

    # Check TeacherClassSubject
    if TeacherClassSubject.objects.filter(teacher=teacher_profile, class_section=class_section).exists():
        return True

    # Check Timetable
    if period is not None:
        if Timetable.objects.filter(teacher=teacher_profile, class_section=class_section, period=period).exists():
            return True
    else:
        if Timetable.objects.filter(teacher=teacher_profile, class_section=class_section).exists():
            return True

    # Check assigned_classes
    if teacher_profile.assigned_classes.filter(id=class_section.id).exists():
        return True

    return False


def log_audit(session=None, record=None, student=None, student_id=None, action="", previous_status="", new_status="", actor=None, reason="", ip_address=None):
    """Helper to record audit log entry."""
    student_obj = student
    if not student_obj and student_id:
        student_obj = StudentProfile.objects.filter(pk=student_id).first()
    elif not student_obj and record:
        student_obj = record.student

    return AttendanceAuditLog.objects.create(
        session=session,
        record=record,
        student=student_obj,
        action=action,
        previous_status=previous_status or "",
        new_status=new_status or "",
        actor=actor,
        reason=reason or "",
        ip_address=ip_address
    )


def generate_attendance_csv(title, headers, rows):
    """
    Builds a downloadable CSV response with standard UTF-8 headers.
    """
    response = HttpResponse(content_type="text/csv; charset=utf-8")
    response["Content-Disposition"] = f'attachment; filename="{title}.csv"'
    writer = csv.writer(response)
    writer.writerow(headers)
    for row in rows:
        writer.writerow(row)
    return response
