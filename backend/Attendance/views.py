from datetime import datetime, timedelta
from decimal import Decimal
from django.db import transaction
from django.db.models import Q, Count
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from Management.models import ClassSection, Subject, TeacherClassSubject
from Student.models import StudentProfile
from Teacher.models import TeacherProfile
from Users.models import User

from .models import (
    AttendanceSettings,
    AttendancePeriodConfig,
    TeacherAttendancePermission,
    AttendanceSession,
    AttendanceRecord,
    AttendanceAuditLog,
)
from .permissions import (
    IsPrincipalAttendanceViewer,
    IsManagementAttendanceViewer,
    IsTeacherAttendanceViewer,
    IsStudentAttendanceViewer,
    CanManageAttendanceSettings,
    CanExportAttendance,
)
from .serializers import (
    AttendanceSettingsSerializer,
    AttendancePeriodConfigSerializer,
    TeacherAttendancePermissionSerializer,
    AttendanceRecordSerializer,
    AttendanceSessionListSerializer,
    AttendanceAuditLogSerializer,
    SubmitCodeSerializer,
    ManualAttendanceSubmitSerializer,
    AttendanceCorrectionSerializer,
    SessionReopenSerializer,
)
from .services import (
    generate_attendance_code,
    get_client_ip,
    submit_student_code,
    calculate_student_stats,
    get_teacher_authorized_classes,
    teacher_has_school_wide_read,
    teacher_can_export,
    can_teacher_manage_session,
    log_audit,
    generate_attendance_csv,
)


# ==============================================================================
#                             1. MANAGEMENT VIEWS
# ==============================================================================

class ManagementAttendanceSettingsView(APIView):
    permission_classes = [IsAuthenticated, CanManageAttendanceSettings]

    def get(self, request):
        settings = AttendanceSettings.get_settings()
        serializer = AttendanceSettingsSerializer(settings)
        return Response(serializer.data)

    def patch(self, request):
        settings = AttendanceSettings.get_settings()
        serializer = AttendanceSettingsSerializer(settings, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            log_audit(
                action="SETTINGS_UPDATED",
                actor=request.user,
                reason="Management updated attendance settings",
                ip_address=get_client_ip(request)
            )
            return Response(serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class ManagementPeriodConfigView(APIView):
    permission_classes = [IsAuthenticated, CanManageAttendanceSettings]

    def get(self, request):
        periods = AttendancePeriodConfig.objects.all().order_by("period_number")
        serializer = AttendancePeriodConfigSerializer(periods, many=True)
        return Response(serializer.data)

    def post(self, request):
        serializer = AttendancePeriodConfigSerializer(data=request.data)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    def patch(self, request, pk=None):
        period = get_object_or_404(AttendancePeriodConfig, pk=pk)
        serializer = AttendancePeriodConfigSerializer(period, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class ManagementTeacherPermissionsView(APIView):
    permission_classes = [IsAuthenticated, CanManageAttendanceSettings]

    def get(self, request):
        teachers = TeacherProfile.objects.select_related("user").filter(user__is_active=True).order_by("employee_id")
        results = []
        for t in teachers:
            perm, _ = TeacherAttendancePermission.objects.get_or_create(teacher=t)
            results.append({
                "id": perm.id,
                "teacher_id": t.id,
                "teacher_name": f"{t.user.first_name} {t.user.last_name}".strip() or t.user.username,
                "employee_id": t.employee_id,
                "username": t.user.username,
                "has_school_wide_read_access": perm.has_school_wide_read_access,
                "can_export_attendance": perm.can_export_attendance,
            })
        return Response(results)

    def patch(self, request, teacher_id=None):
        teacher = get_object_or_404(TeacherProfile, pk=teacher_id)
        perm, _ = TeacherAttendancePermission.objects.get_or_create(teacher=teacher)
        has_read = request.data.get("has_school_wide_read_access")
        can_export = request.data.get("can_export_attendance")

        if has_read is not None:
            perm.has_school_wide_read_access = bool(has_read)
        if can_export is not None:
            perm.can_export_attendance = bool(can_export)
        perm.save()

        log_audit(
            action="TEACHER_PERMISSION_UPDATED",
            actor=request.user,
            reason=f"Permissions updated for teacher {teacher.user.username}",
            ip_address=get_client_ip(request)
        )
        return Response({
            "id": perm.id,
            "teacher_id": teacher.id,
            "has_school_wide_read_access": perm.has_school_wide_read_access,
            "can_export_attendance": perm.can_export_attendance,
        })


class ManagementAttendanceSummaryView(APIView):
    permission_classes = [IsAuthenticated, IsManagementAttendanceViewer]

    def get(self, request):
        date_str = request.query_params.get("date")
        if date_str:
            try:
                selected_date = datetime.strptime(date_str, "%Y-%m-%d").date()
            except ValueError:
                selected_date = timezone.now().date()
        else:
            selected_date = timezone.now().date()

        settings = AttendanceSettings.get_settings()
        total_students = StudentProfile.objects.filter(user__is_active=True).count()
        total_classes = ClassSection.objects.filter(is_active=True).count()

        # Sessions for selected date
        sessions = AttendanceSession.objects.filter(date=selected_date)
        completed_sessions = sessions.filter(status="FINALIZED").count()
        active_sessions = sessions.filter(status="OPEN").count()

        # Classes that completed attendance for selected date
        completed_class_ids = set(sessions.filter(status="FINALIZED").values_list("class_section_id", flat=True))
        all_class_ids = set(ClassSection.objects.filter(is_active=True).values_list("id", flat=True))
        pending_class_ids = all_class_ids - completed_class_ids
        pending_classes = ClassSection.objects.filter(id__in=pending_class_ids).values("id", "standard", "section")

        # Aggregate records for selected date
        records = AttendanceRecord.objects.filter(session__date=selected_date)
        status_counts = records.values("status").annotate(count=Count("id"))
        counts_map = {item["status"]: item["count"] for item in status_counts}

        present_count = counts_map.get("PRESENT", 0)
        absent_count = counts_map.get("ABSENT", 0)
        late_count = counts_map.get("LATE", 0)
        excused_count = counts_map.get("EXCUSED", 0)
        total_marked = present_count + absent_count + late_count + excused_count

        late_factor = float(settings.late_credit_percentage) / 100.0
        late_credit = late_count * late_factor
        excused_credit = excused_count if settings.excused_counts_as_present else 0.0
        present_eq = present_count + late_credit + excused_credit

        percentage = round((present_eq / total_marked * 100.0), 2) if total_marked > 0 else 0.0

        # Trends for past 7 days
        trends = []
        for i in range(6, -1, -1):
            d = selected_date - timedelta(days=i)
            day_records = AttendanceRecord.objects.filter(session__date=d)
            p = day_records.filter(status="PRESENT").count()
            a = day_records.filter(status="ABSENT").count()
            l = day_records.filter(status="LATE").count()
            tot = day_records.count()
            pct = round((p + (l * late_factor)) / tot * 100.0, 1) if tot > 0 else 0.0
            trends.append({
                "date": str(d),
                "day_name": d.strftime("%a"),
                "present": p,
                "absent": a,
                "late": l,
                "total": tot,
                "percentage": pct
            })

        # Low attendance students count
        all_active_students = StudentProfile.objects.filter(user__is_active=True).select_related("user", "class_section")
        low_attendance_count = 0
        for s in all_active_students:
            stats = calculate_student_stats(s)
            if stats["is_low_attendance"]:
                low_attendance_count += 1

        return Response({
            "selected_date": str(selected_date),
            "attendance_mode": settings.attendance_mode,
            "total_enrolled_students": total_students,
            "total_active_classes": total_classes,
            "present_count": present_count,
            "absent_count": absent_count,
            "late_count": late_count,
            "excused_count": excused_count,
            "total_marked": total_marked,
            "overall_percentage": percentage,
            "completed_sessions_count": completed_sessions,
            "open_sessions_count": active_sessions,
            "completed_classes_count": len(completed_class_ids),
            "pending_classes_count": len(pending_class_ids),
            "pending_classes": list(pending_classes),
            "low_attendance_count": low_attendance_count,
            "low_attendance_threshold": float(settings.low_attendance_threshold),
            "trends": trends,
        })


class ManagementStudentsAttendanceView(APIView):
    permission_classes = [IsAuthenticated, IsManagementAttendanceViewer]

    def get(self, request):
        search = (request.query_params.get("search") or "").strip()
        class_section_id = request.query_params.get("class_section")
        date_from = request.query_params.get("date_from")
        date_to = request.query_params.get("date_to")
        status_filter = request.query_params.get("status")
        low_attendance_only = request.query_params.get("low_attendance") in ("true", "1")
        include_inactive = request.query_params.get("include_inactive") in ("true", "1")

        students = StudentProfile.objects.select_related("user", "class_section").all()

        if not include_inactive:
            students = students.filter(user__is_active=True)

        if class_section_id:
            students = students.filter(class_section_id=class_section_id)

        if search:
            students = students.filter(
                Q(user__first_name__icontains=search)
                | Q(user__last_name__icontains=search)
                | Q(user__username__icontains=search)
                | Q(admission_number__icontains=search)
            )

        results = []
        for s in students.order_by("class_section__standard", "admission_number"):
            stats = calculate_student_stats(s, date_from=date_from, date_to=date_to)
            if low_attendance_only and not stats["is_low_attendance"]:
                continue
            if status_filter:
                # Filter students having at least 1 record with this status in period
                has_status = AttendanceRecord.objects.filter(student=s, status=status_filter)
                if date_from:
                    has_status = has_status.filter(session__date__gte=date_from)
                if date_to:
                    has_status = has_status.filter(session__date__lte=date_to)
                if not has_status.exists():
                    continue

            results.append({
                "student_id": s.id,
                "admission_number": s.admission_number,
                "student_name": f"{s.user.first_name} {s.user.last_name}".strip() or s.user.username,
                "username": s.user.username,
                "is_active": s.user.is_active,
                "class_section_id": s.class_section_id,
                "class_section_name": str(s.class_section) if s.class_section else "Unassigned",
                "total_applicable_sessions": stats["total_applicable_sessions"],
                "present_count": stats["present_count"],
                "absent_count": stats["absent_count"],
                "late_count": stats["late_count"],
                "excused_count": stats["excused_count"],
                "attendance_percentage": stats["attendance_percentage"],
                "is_low_attendance": stats["is_low_attendance"],
                "consecutive_absent_days": stats["consecutive_absent_days"],
            })

        return Response(results)


class ManagementStudentHistoryView(APIView):
    permission_classes = [IsAuthenticated, IsManagementAttendanceViewer]

    def get(self, request, student_id=None):
        student = get_object_or_404(StudentProfile.objects.select_related("user", "class_section"), pk=student_id)
        date_from = request.query_params.get("date_from")
        date_to = request.query_params.get("date_to")
        subject_id = request.query_params.get("subject")
        period = request.query_params.get("period")

        stats = calculate_student_stats(
            student,
            date_from=date_from,
            date_to=date_to,
            subject_id=subject_id,
            period=period
        )

        records_qs = AttendanceRecord.objects.filter(student=student).select_related(
            "session", "session__class_section", "session__subject", "marked_by"
        )
        if date_from:
            records_qs = records_qs.filter(session__date__gte=date_from)
        if date_to:
            records_qs = records_qs.filter(session__date__lte=date_to)
        if subject_id:
            records_qs = records_qs.filter(session__subject_id=subject_id)
        if period is not None:
            records_qs = records_qs.filter(session__period=period)

        history_items = []
        for r in records_qs.order_by("-session__date", "-session__period", "-recorded_at"):
            history_items.append({
                "record_id": r.id,
                "session_id": r.session.id,
                "date": str(r.session.date),
                "session_type": r.session.session_type,
                "period": r.session.period,
                "subject_name": r.session.subject.name if r.session.subject else "General",
                "class_section_name": str(r.session.class_section),
                "status": r.status,
                "source": r.source,
                "marked_by": f"{r.marked_by.first_name} {r.marked_by.last_name}".strip() if r.marked_by else "Code / System",
                "recorded_at": r.recorded_at.isoformat(),
                "updated_at": r.updated_at.isoformat(),
                "correction_reason": r.correction_reason,
            })

        # Audit logs related to this student
        audit_qs = AttendanceAuditLog.objects.filter(student=student).select_related("actor", "session")
        audit_items = []
        for a in audit_qs.order_by("-timestamp")[:50]:
            audit_items.append({
                "id": a.id,
                "action": a.action,
                "previous_status": a.previous_status,
                "new_status": a.new_status,
                "actor_name": f"{a.actor.first_name} {a.actor.last_name}".strip() if a.actor else "System",
                "reason": a.reason,
                "timestamp": a.timestamp.isoformat(),
            })

        return Response({
            "student": {
                "id": student.id,
                "admission_number": student.admission_number,
                "student_name": f"{student.user.first_name} {student.user.last_name}".strip() or student.user.username,
                "username": student.user.username,
                "class_section_id": student.class_section_id,
                "class_section_name": str(student.class_section) if student.class_section else "",
                "is_active": student.user.is_active,
            },
            "stats": stats,
            "history": history_items,
            "audit_logs": audit_items,
        })


class ManagementAttendanceReportsView(APIView):
    permission_classes = [IsAuthenticated, IsManagementAttendanceViewer]

    def get(self, request):
        date_from = request.query_params.get("date_from")
        date_to = request.query_params.get("date_to")
        class_section_id = request.query_params.get("class_section")

        classes = ClassSection.objects.filter(is_active=True).select_related("class_teacher", "class_teacher__user")
        if class_section_id:
            classes = classes.filter(id=class_section_id)

        settings = AttendanceSettings.get_settings()
        late_factor = float(settings.late_credit_percentage) / 100.0

        summaries = []
        for cs in classes:
            students = cs.students.filter(user__is_active=True)
            enrolled = students.count()

            sessions_qs = AttendanceSession.objects.filter(class_section=cs)
            if date_from:
                sessions_qs = sessions_qs.filter(date__gte=date_from)
            if date_to:
                sessions_qs = sessions_qs.filter(date__lte=date_to)

            total_sessions = sessions_qs.count()

            records_qs = AttendanceRecord.objects.filter(session__class_section=cs)
            if date_from:
                records_qs = records_qs.filter(session__date__gte=date_from)
            if date_to:
                records_qs = records_qs.filter(session__date__lte=date_to)

            counts = records_qs.values("status").annotate(count=Count("id"))
            cmap = {c["status"]: c["count"] for c in counts}
            p = cmap.get("PRESENT", 0)
            a = cmap.get("ABSENT", 0)
            l = cmap.get("LATE", 0)
            e = cmap.get("EXCUSED", 0)
            tot_rec = p + a + l + e

            pct = round(((p + (l * late_factor) + (e if settings.excused_counts_as_present else 0)) / tot_rec * 100.0), 2) if tot_rec > 0 else 0.0

            teacher_name = "Not Assigned"
            if cs.class_teacher and cs.class_teacher.user:
                u = cs.class_teacher.user
                teacher_name = f"{u.first_name} {u.last_name}".strip() or u.username

            summaries.append({
                "class_section_id": cs.id,
                "standard": cs.standard,
                "section": cs.section,
                "class_name": str(cs),
                "class_teacher_name": teacher_name,
                "total_enrolled": enrolled,
                "total_sessions_conducted": total_sessions,
                "present_count": p,
                "absent_count": a,
                "late_count": l,
                "excused_count": e,
                "attendance_percentage": pct,
            })

        return Response(summaries)


class ManagementSessionsView(APIView):
    permission_classes = [IsAuthenticated, IsManagementAttendanceViewer]

    def get(self, request):
        date_param = request.query_params.get("date")
        class_section_id = request.query_params.get("class_section")
        status_param = request.query_params.get("status")

        sessions = AttendanceSession.objects.select_related(
            "class_section", "subject", "created_by"
        ).all().order_by("-date", "-period", "-created_at")

        if date_param:
            sessions = sessions.filter(date=date_param)
        if class_section_id:
            sessions = sessions.filter(class_section_id=class_section_id)
        if status_param:
            sessions = sessions.filter(status=status_param)

        serializer = AttendanceSessionListSerializer(sessions[:100], many=True)
        return Response(serializer.data)


class ManagementSessionReopenView(APIView):
    permission_classes = [IsAuthenticated, CanManageAttendanceSettings]

    def post(self, request, session_id=None):
        session = get_object_or_404(AttendanceSession, pk=session_id)
        serializer = SessionReopenSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        reason = serializer.validated_data["reason"]
        old_status = session.status
        session.status = "OPEN"
        session.reopened_at = timezone.now()
        session.reopened_by = request.user
        session.reopen_reason = reason
        session.save()

        log_audit(
            session=session,
            action="SESSION_REOPENED",
            previous_status=old_status,
            new_status="OPEN",
            actor=request.user,
            reason=reason,
            ip_address=get_client_ip(request)
        )

        return Response({
            "message": "Session reopened successfully.",
            "session_id": session.id,
            "status": session.status,
            "reopen_reason": reason,
        })


class ManagementRecordCorrectionView(APIView):
    permission_classes = [IsAuthenticated, CanManageAttendanceSettings]

    def patch(self, request, record_id=None):
        record = get_object_or_404(AttendanceRecord.objects.select_related("session", "student", "student__user"), pk=record_id)
        serializer = AttendanceCorrectionSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        new_status = serializer.validated_data["status"]
        reason = serializer.validated_data["reason"]
        old_status = record.status

        with transaction.atomic():
            record.status = new_status
            record.correction_reason = reason
            record.marked_by = request.user
            record.save()

            log_audit(
                session=record.session,
                record=record,
                student=record.student,
                action="RECORD_CORRECTED",
                previous_status=old_status,
                new_status=new_status,
                actor=request.user,
                reason=reason,
                ip_address=get_client_ip(request)
            )

        return Response({
            "message": "Record corrected successfully.",
            "record_id": record.id,
            "student_id": record.student.id,
            "student_name": f"{record.student.user.first_name} {record.student.user.last_name}".strip() or record.student.user.username,
            "previous_status": old_status,
            "new_status": new_status,
            "correction_reason": reason,
        })


class ManagementAttendanceExportView(APIView):
    permission_classes = [IsAuthenticated, CanExportAttendance]

    def get(self, request):
        date_from = request.query_params.get("date_from")
        date_to = request.query_params.get("date_to")
        class_section_id = request.query_params.get("class_section")

        students = StudentProfile.objects.select_related("user", "class_section").filter(user__is_active=True)
        if class_section_id:
            students = students.filter(class_section_id=class_section_id)

        headers = [
            "Admission Number",
            "Student Name",
            "Class Section",
            "Total Sessions",
            "Present",
            "Absent",
            "Late",
            "Excused",
            "Attendance %",
            "Status",
        ]

        rows = []
        for s in students.order_by("class_section__standard", "admission_number"):
            stats = calculate_student_stats(s, date_from=date_from, date_to=date_to)
            status_text = "LOW ATTENDANCE" if stats["is_low_attendance"] else "Good"
            rows.append([
                s.admission_number,
                f"{s.user.first_name} {s.user.last_name}".strip() or s.user.username,
                str(s.class_section) if s.class_section else "N/A",
                stats["total_applicable_sessions"],
                stats["present_count"],
                stats["absent_count"],
                stats["late_count"],
                stats["excused_count"],
                f"{stats['attendance_percentage']}%",
                status_text,
            ])

        filename = f"attendance_report_{timezone.now().strftime('%Y%m%d')}"
        return generate_attendance_csv(filename, headers, rows)


# ==============================================================================
#                              2. PRINCIPAL VIEWS
# ==============================================================================

class PrincipalAttendanceSummaryView(ManagementAttendanceSummaryView):
    permission_classes = [IsAuthenticated, IsPrincipalAttendanceViewer]


class PrincipalStudentsAttendanceView(ManagementStudentsAttendanceView):
    permission_classes = [IsAuthenticated, IsPrincipalAttendanceViewer]


class PrincipalStudentHistoryView(ManagementStudentHistoryView):
    permission_classes = [IsAuthenticated, IsPrincipalAttendanceViewer]


class PrincipalAttendanceReportsView(ManagementAttendanceReportsView):
    permission_classes = [IsAuthenticated, IsPrincipalAttendanceViewer]


class PrincipalSessionsView(ManagementSessionsView):
    permission_classes = [IsAuthenticated, IsPrincipalAttendanceViewer]


class PrincipalSessionReopenView(ManagementSessionReopenView):
    permission_classes = [IsAuthenticated, IsPrincipalAttendanceViewer]


class PrincipalRecordCorrectionView(ManagementRecordCorrectionView):
    permission_classes = [IsAuthenticated, IsPrincipalAttendanceViewer]


class PrincipalAttendanceExportView(ManagementAttendanceExportView):
    permission_classes = [IsAuthenticated, IsPrincipalAttendanceViewer]


class PrincipalAuditLogsView(APIView):
    permission_classes = [IsAuthenticated, IsManagementAttendanceViewer]

    def get(self, request):
        action = request.query_params.get("action")
        student_id = request.query_params.get("student")
        session_id = request.query_params.get("session")

        logs = AttendanceAuditLog.objects.select_related("session", "record", "student", "student__user", "actor").all()

        if action:
            logs = logs.filter(action=action)
        if student_id:
            logs = logs.filter(student_id=student_id)
        if session_id:
            logs = logs.filter(session_id=session_id)

        serializer = AttendanceAuditLogSerializer(logs[:150], many=True)
        return Response(serializer.data)


# ==============================================================================
#                              3. TEACHER VIEWS
# ==============================================================================

class TeacherClassesView(APIView):
    """
    Returns classes the teacher is authorized to teach or take attendance for,
    along with indicators for class-teacher vs subject-teacher roles.
    """
    permission_classes = [IsAuthenticated, IsTeacherAttendanceViewer]

    def get(self, request):
        if not hasattr(request.user, "teacher_profile"):
            return Response({"error": "Teacher profile required."}, status=status.HTTP_403_FORBIDDEN)

        teacher = request.user.teacher_profile
        settings = AttendanceSettings.get_settings()
        authorized_classes = get_teacher_authorized_classes(teacher)

        # Check which class this teacher is the official class teacher of
        ct_classes = set()
        if hasattr(teacher, "class_section"):
            ct_classes = set(teacher.class_section.values_list("id", flat=True))

        results = []
        for c in authorized_classes.order_by("standard", "section"):
            is_class_teacher = c.id in ct_classes
            can_take_attendance = can_teacher_manage_session(teacher, c)

            # Subjects teacher teaches for this class
            subjects = Subject.objects.filter(
                teacher_assignments__teacher=teacher,
                teacher_assignments__class_section=c
            ).distinct().values("id", "name", "code")

            results.append({
                "id": c.id,
                "standard": c.standard,
                "section": c.section,
                "class_name": str(c),
                "is_class_teacher": is_class_teacher,
                "can_take_attendance": can_take_attendance,
                "subjects": list(subjects),
            })

        return Response({
            "attendance_mode": settings.attendance_mode,
            "classes": results
        })


class TeacherStudentsAttendanceView(APIView):
    """
    Returns student attendance list scoped to the teacher's authorized classes,
    or school-wide if school-wide read access has been granted.
    """
    permission_classes = [IsAuthenticated, IsTeacherAttendanceViewer]

    def get(self, request):
        if not hasattr(request.user, "teacher_profile"):
            return Response({"error": "Teacher profile required."}, status=status.HTTP_403_FORBIDDEN)

        teacher = request.user.teacher_profile
        has_school_wide = teacher_has_school_wide_read(teacher)

        search = (request.query_params.get("search") or "").strip()
        class_section_id = request.query_params.get("class_section")
        date_from = request.query_params.get("date_from")
        date_to = request.query_params.get("date_to")
        low_attendance_only = request.query_params.get("low_attendance") in ("true", "1")

        students = StudentProfile.objects.select_related("user", "class_section").filter(user__is_active=True)

        if not has_school_wide:
            auth_class_ids = get_teacher_authorized_classes(teacher).values_list("id", flat=True)
            students = students.filter(class_section_id__in=auth_class_ids)

        if class_section_id:
            if not has_school_wide:
                auth_ids = list(get_teacher_authorized_classes(teacher).values_list("id", flat=True))
                if int(class_section_id) not in auth_ids:
                    return Response({"error": "You do not have permission to view students of this class."}, status=status.HTTP_403_FORBIDDEN)
            students = students.filter(class_section_id=class_section_id)

        if search:
            students = students.filter(
                Q(user__first_name__icontains=search)
                | Q(user__last_name__icontains=search)
                | Q(user__username__icontains=search)
                | Q(admission_number__icontains=search)
            )

        results = []
        for s in students.order_by("class_section__standard", "admission_number"):
            stats = calculate_student_stats(s, date_from=date_from, date_to=date_to)
            if low_attendance_only and not stats["is_low_attendance"]:
                continue

            results.append({
                "student_id": s.id,
                "admission_number": s.admission_number,
                "student_name": f"{s.user.first_name} {s.user.last_name}".strip() or s.user.username,
                "username": s.user.username,
                "class_section_id": s.class_section_id,
                "class_section_name": str(s.class_section) if s.class_section else "N/A",
                "total_applicable_sessions": stats["total_applicable_sessions"],
                "present_count": stats["present_count"],
                "absent_count": stats["absent_count"],
                "late_count": stats["late_count"],
                "excused_count": stats["excused_count"],
                "attendance_percentage": stats["attendance_percentage"],
                "is_low_attendance": stats["is_low_attendance"],
                "consecutive_absent_days": stats["consecutive_absent_days"],
            })

        return Response({
            "has_school_wide_read": has_school_wide,
            "students": results
        })


class TeacherStudentHistoryView(APIView):
    """
    Returns student attendance history ensuring teacher is authorized for that student's class,
    or has school-wide read access.
    """
    permission_classes = [IsAuthenticated, IsTeacherAttendanceViewer]

    def get(self, request, student_id=None):
        if not hasattr(request.user, "teacher_profile"):
            return Response({"error": "Teacher profile required."}, status=status.HTTP_403_FORBIDDEN)

        teacher = request.user.teacher_profile
        student = get_object_or_404(StudentProfile.objects.select_related("user", "class_section"), pk=student_id)
        has_school_wide = teacher_has_school_wide_read(teacher)

        if not has_school_wide:
            auth_classes = get_teacher_authorized_classes(teacher).values_list("id", flat=True)
            if student.class_section_id not in auth_classes:
                return Response(
                    {"error": "You do not have authorization to view this student's attendance history."},
                    status=status.HTTP_403_FORBIDDEN
                )

        # Delegate to standard history service
        stats = calculate_student_stats(student)
        records_qs = AttendanceRecord.objects.filter(student=student).select_related(
            "session", "session__class_section", "session__subject", "marked_by"
        ).order_by("-session__date", "-session__period")

        history_items = []
        for r in records_qs:
            history_items.append({
                "record_id": r.id,
                "session_id": r.session.id,
                "date": str(r.session.date),
                "session_type": r.session.session_type,
                "period": r.session.period,
                "subject_name": r.session.subject.name if r.session.subject else "General",
                "status": r.status,
                "source": r.source,
                "marked_by": f"{r.marked_by.first_name} {r.marked_by.last_name}".strip() if r.marked_by else "Code / System",
                "recorded_at": r.recorded_at.isoformat(),
            })

        return Response({
            "student": {
                "id": student.id,
                "admission_number": student.admission_number,
                "student_name": f"{student.user.first_name} {student.user.last_name}".strip() or student.user.username,
                "class_section_name": str(student.class_section) if student.class_section else "",
            },
            "stats": stats,
            "history": history_items,
        })


class TeacherSessionsView(APIView):
    """
    List sessions for teacher's classes, or create a new session for an authorized class.
    """
    permission_classes = [IsAuthenticated, IsTeacherAttendanceViewer]

    def get(self, request):
        if not hasattr(request.user, "teacher_profile"):
            return Response({"error": "Teacher profile required."}, status=status.HTTP_403_FORBIDDEN)

        teacher = request.user.teacher_profile
        auth_classes = get_teacher_authorized_classes(teacher).values_list("id", flat=True)

        sessions = AttendanceSession.objects.filter(
            Q(created_by=request.user) | Q(class_section_id__in=auth_classes)
        ).select_related("class_section", "subject", "created_by").order_by("-date", "-period", "-created_at")

        date_param = request.query_params.get("date")
        if date_param:
            sessions = sessions.filter(date=date_param)

        serializer = AttendanceSessionListSerializer(sessions[:50], many=True)
        return Response(serializer.data)

    def post(self, request):
        if not hasattr(request.user, "teacher_profile"):
            return Response({"error": "Teacher profile required."}, status=status.HTTP_403_FORBIDDEN)

        teacher = request.user.teacher_profile
        settings = AttendanceSettings.get_settings()

        class_section_id = request.data.get("class_section")
        date_str = request.data.get("date")
        period = request.data.get("period")
        subject_id = request.data.get("subject")
        enable_code = request.data.get("enable_code", True)

        if not class_section_id:
            return Response({"error": "class_section is required."}, status=status.HTTP_400_BAD_REQUEST)

        class_section = get_object_or_404(ClassSection, pk=class_section_id)

        # Parse date
        if date_str:
            try:
                session_date = datetime.strptime(date_str, "%Y-%m-%d").date()
            except ValueError:
                return Response({"error": "Invalid date format. Use YYYY-MM-DD."}, status=status.HTTP_400_BAD_REQUEST)
        else:
            session_date = timezone.now().date()

        # Validate period if Every-Period mode
        period_val = None
        if settings.attendance_mode == "EVERY_PERIOD":
            if not period:
                return Response({"error": "Period number is required in Every-Period attendance mode."}, status=status.HTTP_400_BAD_REQUEST)
            try:
                period_val = int(period)
            except ValueError:
                return Response({"error": "Period must be an integer."}, status=status.HTTP_400_BAD_REQUEST)

        # Permission verification: Can this teacher take attendance for this class/period?
        if not can_teacher_manage_session(teacher, class_section, period=period_val):
            if settings.attendance_mode == "CLASS_TEACHER":
                return Response(
                    {"error": "In Class-Teacher mode, only the assigned class teacher can take attendance."},
                    status=status.HTTP_403_FORBIDDEN
                )
            return Response(
                {"error": "You are not authorized to conduct attendance for this class and period."},
                status=status.HTTP_403_FORBIDDEN
            )

        # Check existing session duplicate
        if settings.attendance_mode == "CLASS_TEACHER":
            existing = AttendanceSession.objects.filter(
                class_section=class_section,
                date=session_date,
                session_type="CLASS_TEACHER"
            ).first()
            if existing:
                return Response({
                    "error": "An attendance session already exists for this class and date.",
                    "existing_session_id": existing.id,
                    "status": existing.status,
                }, status=status.HTTP_409_CONFLICT)
        else:
            existing = AttendanceSession.objects.filter(
                class_section=class_section,
                date=session_date,
                period=period_val,
                session_type="EVERY_PERIOD"
            ).first()
            if existing:
                return Response({
                    "error": f"An attendance session already exists for this class on {session_date} for Period {period_val}.",
                    "existing_session_id": existing.id,
                    "status": existing.status,
                }, status=status.HTTP_409_CONFLICT)

        # Generate code if self check-in is enabled
        code = ""
        expires_at = None
        if enable_code and settings.allow_student_checkin:
            code = generate_attendance_code()
            expires_at = timezone.now() + timedelta(minutes=settings.code_validity_minutes)

        subject = None
        if subject_id:
            subject = Subject.objects.filter(pk=subject_id).first()

        session = AttendanceSession.objects.create(
            class_section=class_section,
            date=session_date,
            session_type=settings.attendance_mode,
            period=period_val,
            subject=subject,
            created_by=request.user,
            code=code,
            code_expires_at=expires_at,
            status="OPEN"
        )

        log_audit(
            session=session,
            action="SESSION_CREATED",
            new_status="OPEN",
            actor=request.user,
            reason=f"Session created by {request.user.username}",
            ip_address=get_client_ip(request)
        )

        serializer = AttendanceSessionListSerializer(session)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class TeacherSessionDetailView(APIView):
    """
    Returns full session details, active code, remaining time, and student roster with current marked status.
    """
    permission_classes = [IsAuthenticated, IsTeacherAttendanceViewer]

    def get(self, request, session_id=None):
        session = get_object_or_404(
            AttendanceSession.objects.select_related("class_section", "subject", "created_by"),
            pk=session_id
        )

        # Authorization: teacher can view if created by them, or authorized for that class, or school-wide read
        if hasattr(request.user, "teacher_profile"):
            teacher = request.user.teacher_profile
            if not teacher_has_school_wide_read(teacher):
                auth_classes = get_teacher_authorized_classes(teacher).values_list("id", flat=True)
                if session.class_section_id not in auth_classes and session.created_by_id != request.user.id:
                    return Response({"error": "Unauthorized access to this session."}, status=status.HTTP_403_FORBIDDEN)

        # Get all enrolled active students in class section
        students = session.class_section.students.filter(user__is_active=True).select_related("user").order_by("admission_number")

        # Map existing records
        records = {r.student_id: r for r in session.records.select_related("student", "marked_by")}

        roster = []
        for s in students:
            rec = records.get(s.id)
            roster.append({
                "student_id": s.id,
                "admission_number": s.admission_number,
                "student_name": f"{s.user.first_name} {s.user.last_name}".strip() or s.user.username,
                "username": s.user.username,
                "status": rec.status if rec else None,
                "source": rec.source if rec else None,
                "record_id": rec.id if rec else None,
                "marked_by": f"{rec.marked_by.first_name} {rec.marked_by.last_name}".strip() if rec and rec.marked_by else (rec.source if rec else None),
                "recorded_at": rec.recorded_at.isoformat() if rec else None,
            })

        now = timezone.now()
        seconds_remaining = 0
        if session.code_expires_at and session.code_expires_at > now and session.status == "OPEN":
            seconds_remaining = int((session.code_expires_at - now).total_seconds())

        return Response({
            "session": {
                "id": session.id,
                "class_section_id": session.class_section_id,
                "class_section_name": str(session.class_section),
                "date": str(session.date),
                "session_type": session.session_type,
                "period": session.period,
                "subject_name": session.subject.name if session.subject else "General",
                "status": session.status,
                "code": session.code,
                "code_expires_at": session.code_expires_at.isoformat() if session.code_expires_at else None,
                "is_code_active": session.is_code_active(),
                "seconds_remaining": seconds_remaining,
                "created_by": session.created_by.username,
                "finalized_at": session.finalized_at.isoformat() if session.finalized_at else None,
                "reopened_at": session.reopened_at.isoformat() if session.reopened_at else None,
                "reopen_reason": session.reopen_reason,
            },
            "roster": roster,
            "counts": {
                "total": len(roster),
                "present": sum(1 for r in roster if r["status"] == "PRESENT"),
                "absent": sum(1 for r in roster if r["status"] == "ABSENT"),
                "late": sum(1 for r in roster if r["status"] == "LATE"),
                "excused": sum(1 for r in roster if r["status"] == "EXCUSED"),
                "unmarked": sum(1 for r in roster if r["status"] is None),
            }
        })


class TeacherGenerateCodeView(APIView):
    """
    Generates a new code for the session, resetting expiration.
    """
    permission_classes = [IsAuthenticated, IsTeacherAttendanceViewer]

    def post(self, request, session_id=None):
        session = get_object_or_404(AttendanceSession, pk=session_id)
        if session.status != "OPEN":
            return Response({"error": "Cannot generate code for a closed or finalized session."}, status=status.HTTP_400_BAD_REQUEST)

        settings = AttendanceSettings.get_settings()
        if not settings.allow_student_checkin:
            return Response({"error": "Student self-check-in is disabled by school policy."}, status=status.HTTP_400_BAD_REQUEST)

        code = generate_attendance_code()
        expires_at = timezone.now() + timedelta(minutes=settings.code_validity_minutes)

        session.code = code
        session.code_expires_at = expires_at
        session.save()

        log_audit(
            session=session,
            action="CODE_GENERATED",
            actor=request.user,
            reason=f"Teacher generated new code ({code})",
            ip_address=get_client_ip(request)
        )

        return Response({
            "message": "New attendance code generated.",
            "code": code,
            "code_expires_at": expires_at.isoformat(),
            "validity_minutes": settings.code_validity_minutes,
        })


class TeacherCloseCodeView(APIView):
    """
    Closes the attendance code so students can no longer submit.
    """
    permission_classes = [IsAuthenticated, IsTeacherAttendanceViewer]

    def post(self, request, session_id=None):
        session = get_object_or_404(AttendanceSession, pk=session_id)
        session.code_expires_at = timezone.now()
        session.save()

        log_audit(
            session=session,
            action="CODE_CLOSED",
            actor=request.user,
            reason="Teacher closed attendance code entry",
            ip_address=get_client_ip(request)
        )

        return Response({"message": "Attendance code check-in has been closed."})


class TeacherManualRecordsView(APIView):
    """
    Save or update manual attendance records in bulk for students in the session.
    """
    permission_classes = [IsAuthenticated, IsTeacherAttendanceViewer]

    def post(self, request, session_id=None):
        session = get_object_or_404(AttendanceSession, pk=session_id)
        if session.status == "FINALIZED":
            return Response({"error": "Cannot modify records in a finalized session. Reopen first."}, status=status.HTTP_400_BAD_REQUEST)

        serializer = ManualAttendanceSubmitSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        records_data = serializer.validated_data["records"]
        should_finalize = serializer.validated_data.get("finalize", False)

        with transaction.atomic():
            for item in records_data:
                student_id = item["student_id"]
                new_status = item["status"]
                reason = item.get("correction_reason", "")

                rec = AttendanceRecord.objects.filter(session=session, student_id=student_id).first()
                if rec:
                    old_status = rec.status
                    rec.status = new_status
                    rec.source = "MANUAL"
                    rec.marked_by = request.user
                    if reason:
                        rec.correction_reason = reason
                    rec.save()

                    if old_status != new_status:
                        log_audit(
                            session=session,
                            record=rec,
                            student=rec.student,
                            action="RECORD_CORRECTED",
                            previous_status=old_status,
                            new_status=new_status,
                            actor=request.user,
                            reason=reason or "Manual update by teacher",
                            ip_address=get_client_ip(request)
                        )
                else:
                    rec = AttendanceRecord.objects.create(
                        session=session,
                        student_id=student_id,
                        status=new_status,
                        source="MANUAL",
                        marked_by=request.user,
                        correction_reason=reason
                    )
                    log_audit(
                        session=session,
                        record=rec,
                        student=rec.student,
                        action="MANUAL_RECORD_SAVED",
                        new_status=new_status,
                        actor=request.user,
                        reason="Initial manual mark by teacher",
                        ip_address=get_client_ip(request)
                    )

            if should_finalize:
                # Fill remaining unmarked students with default status
                settings = AttendanceSettings.get_settings()
                all_student_ids = set(session.class_section.students.filter(user__is_active=True).values_list("id", flat=True))
                marked_ids = set(session.records.values_list("student_id", flat=True))
                unmarked_ids = all_student_ids - marked_ids

                for uid in unmarked_ids:
                    rec = AttendanceRecord.objects.create(
                        session=session,
                        student_id=uid,
                        status=settings.default_unmarked_status,
                        source="MANUAL",
                        marked_by=request.user,
                        correction_reason="Default assigned upon finalization"
                    )

                session.status = "FINALIZED"
                session.finalized_at = timezone.now()
                session.finalized_by = request.user
                session.closed_at = session.closed_at or timezone.now()
                session.save()

                log_audit(
                    session=session,
                    action="SESSION_FINALIZED",
                    new_status="FINALIZED",
                    actor=request.user,
                    reason="Session finalized by teacher",
                    ip_address=get_client_ip(request)
                )

        return Response({
            "message": "Manual attendance saved successfully." + (" Session finalized." if should_finalize else ""),
            "session_id": session.id,
            "status": session.status,
            "updated_count": len(records_data),
        })


class TeacherFinalizeSessionView(APIView):
    """
    Explicitly finalizes attendance session.
    Unmarked students are set to school default unmarked status (ABSENT).
    """
    permission_classes = [IsAuthenticated, IsTeacherAttendanceViewer]

    def post(self, request, session_id=None):
        session = get_object_or_404(AttendanceSession, pk=session_id)
        if session.status == "FINALIZED":
            return Response({"error": "Session is already finalized."}, status=status.HTTP_400_BAD_REQUEST)

        settings = AttendanceSettings.get_settings()
        all_student_ids = set(session.class_section.students.filter(user__is_active=True).values_list("id", flat=True))
        marked_ids = set(session.records.values_list("student_id", flat=True))
        unmarked_ids = all_student_ids - marked_ids

        with transaction.atomic():
            for uid in unmarked_ids:
                AttendanceRecord.objects.create(
                    session=session,
                    student_id=uid,
                    status=settings.default_unmarked_status,
                    source="MANUAL",
                    marked_by=request.user,
                    correction_reason="Marked absent automatically upon finalization"
                )

            session.status = "FINALIZED"
            session.finalized_at = timezone.now()
            session.finalized_by = request.user
            session.closed_at = session.closed_at or timezone.now()
            session.save()

            log_audit(
                session=session,
                action="SESSION_FINALIZED",
                new_status="FINALIZED",
                actor=request.user,
                reason="Teacher finalized attendance",
                ip_address=get_client_ip(request)
            )

        return Response({
            "message": f"Session finalized successfully. {len(unmarked_ids)} unmarked student(s) set to {settings.default_unmarked_status}.",
            "session_id": session.id,
            "status": session.status,
            "finalized_at": session.finalized_at.isoformat(),
        })


class TeacherAttendanceReportsView(APIView):
    """
    Attendance reports for teacher's authorized classes.
    """
    permission_classes = [IsAuthenticated, IsTeacherAttendanceViewer]

    def get(self, request):
        if not hasattr(request.user, "teacher_profile"):
            return Response({"error": "Teacher profile required."}, status=status.HTTP_403_FORBIDDEN)

        teacher = request.user.teacher_profile
        has_school_wide = teacher_has_school_wide_read(teacher)

        auth_classes = get_teacher_authorized_classes(teacher)
        if has_school_wide:
            auth_classes = ClassSection.objects.filter(is_active=True)

        date_from = request.query_params.get("date_from")
        date_to = request.query_params.get("date_to")
        class_section_id = request.query_params.get("class_section")

        if class_section_id:
            auth_classes = auth_classes.filter(id=class_section_id)

        settings = AttendanceSettings.get_settings()
        late_factor = float(settings.late_credit_percentage) / 100.0

        summaries = []
        for cs in auth_classes:
            students = cs.students.filter(user__is_active=True)
            enrolled = students.count()

            sessions_qs = AttendanceSession.objects.filter(class_section=cs)
            if date_from:
                sessions_qs = sessions_qs.filter(date__gte=date_from)
            if date_to:
                sessions_qs = sessions_qs.filter(date__lte=date_to)

            records_qs = AttendanceRecord.objects.filter(session__class_section=cs)
            if date_from:
                records_qs = records_qs.filter(session__date__gte=date_from)
            if date_to:
                records_qs = records_qs.filter(session__date__lte=date_to)

            counts = records_qs.values("status").annotate(count=Count("id"))
            cmap = {c["status"]: c["count"] for c in counts}
            p = cmap.get("PRESENT", 0)
            a = cmap.get("ABSENT", 0)
            l = cmap.get("LATE", 0)
            e = cmap.get("EXCUSED", 0)
            tot_rec = p + a + l + e

            pct = round(((p + (l * late_factor) + (e if settings.excused_counts_as_present else 0)) / tot_rec * 100.0), 2) if tot_rec > 0 else 0.0

            summaries.append({
                "class_section_id": cs.id,
                "class_name": str(cs),
                "total_enrolled": enrolled,
                "total_sessions": sessions_qs.count(),
                "present_count": p,
                "absent_count": a,
                "late_count": l,
                "excused_count": e,
                "attendance_percentage": pct,
            })

        return Response({
            "can_export": teacher_can_export(teacher),
            "summaries": summaries
        })


class TeacherAttendanceExportView(APIView):
    """
    Teacher CSV export, guarded by explicit CanExportAttendance permission.
    """
    permission_classes = [IsAuthenticated, CanExportAttendance]

    def get(self, request):
        teacher = request.user.teacher_profile
        has_school_wide = teacher_has_school_wide_read(teacher)

        auth_classes = get_teacher_authorized_classes(teacher).values_list("id", flat=True)
        date_from = request.query_params.get("date_from")
        date_to = request.query_params.get("date_to")
        class_section_id = request.query_params.get("class_section")

        students = StudentProfile.objects.select_related("user", "class_section").filter(user__is_active=True)
        if not has_school_wide:
            students = students.filter(class_section_id__in=auth_classes)

        if class_section_id:
            if not has_school_wide and int(class_section_id) not in auth_classes:
                return Response({"error": "Unauthorized class."}, status=status.HTTP_403_FORBIDDEN)
            students = students.filter(class_section_id=class_section_id)

        headers = [
            "Admission Number",
            "Student Name",
            "Class Section",
            "Total Sessions",
            "Present",
            "Absent",
            "Late",
            "Excused",
            "Attendance %",
        ]
        rows = []
        for s in students.order_by("class_section__standard", "admission_number"):
            stats = calculate_student_stats(s, date_from=date_from, date_to=date_to)
            rows.append([
                s.admission_number,
                f"{s.user.first_name} {s.user.last_name}".strip() or s.user.username,
                str(s.class_section) if s.class_section else "N/A",
                stats["total_applicable_sessions"],
                stats["present_count"],
                stats["absent_count"],
                stats["late_count"],
                stats["excused_count"],
                f"{stats['attendance_percentage']}%",
            ])

        filename = f"teacher_attendance_report_{timezone.now().strftime('%Y%m%d')}"
        return generate_attendance_csv(filename, headers, rows)


# ==============================================================================
#                              4. STUDENT VIEWS
# ==============================================================================

class StudentAttendanceSummaryView(APIView):
    """
    Returns student's own attendance statistics, percentage, counts, and alert status.
    Derived strictly from request.user.student_profile.
    """
    permission_classes = [IsAuthenticated, IsStudentAttendanceViewer]

    def get(self, request):
        student = request.user.student_profile
        stats = calculate_student_stats(student)
        settings = AttendanceSettings.get_settings()

        return Response({
            "student_name": f"{request.user.first_name} {request.user.last_name}".strip() or request.user.username,
            "admission_number": student.admission_number,
            "class_section_name": str(student.class_section) if student.class_section else "",
            "attendance_mode": settings.attendance_mode,
            "stats": stats,
        })


class StudentAttendanceHistoryView(APIView):
    """
    Returns student's own daily or period-wise history.
    """
    permission_classes = [IsAuthenticated, IsStudentAttendanceViewer]

    def get(self, request):
        student = request.user.student_profile
        date_from = request.query_params.get("date_from")
        date_to = request.query_params.get("date_to")
        subject_id = request.query_params.get("subject")

        records_qs = AttendanceRecord.objects.filter(student=student).select_related(
            "session", "session__class_section", "session__subject"
        ).order_by("-session__date", "-session__period")

        if date_from:
            records_qs = records_qs.filter(session__date__gte=date_from)
        if date_to:
            records_qs = records_qs.filter(session__date__lte=date_to)
        if subject_id:
            records_qs = records_qs.filter(session__subject_id=subject_id)

        history_items = []
        for r in records_qs:
            history_items.append({
                "record_id": r.id,
                "date": str(r.session.date),
                "session_type": r.session.session_type,
                "period": r.session.period,
                "subject_name": r.session.subject.name if r.session.subject else "General",
                "status": r.status,
                "source": r.source,
                "recorded_at": r.recorded_at.isoformat(),
            })

        return Response({
            "student_admission": student.admission_number,
            "history": history_items
        })


class StudentSubmitCodeView(APIView):
    """
    Student submits attendance code for active session matching their class.
    """
    permission_classes = [IsAuthenticated, IsStudentAttendanceViewer]

    def post(self, request):
        serializer = SubmitCodeSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        code = serializer.validated_data["code"]
        student = request.user.student_profile

        success, message, record_data = submit_student_code(student, code, request)
        if not success:
            return Response({"error": message}, status=status.HTTP_400_BAD_REQUEST)

        return Response({
            "message": message,
            "record": record_data
        }, status=status.HTTP_200_OK)
