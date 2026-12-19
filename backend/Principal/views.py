from django.contrib.auth import get_user_model
from django.db.models import Count, Q, Sum
from django.shortcuts import get_object_or_404

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from Attendance.models import AttendanceRecord, AttendanceSession
from Drishya.cache_utils import bump_cache_version
from Examinations.models import Test, TestAttempt
from Library.models import Book, BookIssue, LibrarianProfile
from Management.models import (
    ClassSection,
    ManagementProfile,
    Notice,
    Subject,
    TeacherClassSubject,
    Timetable,
)
from Student.models import StudentProfile
from Teacher.models import Assignment, TeacherProfile

from .models import PrincipalProfile
from .permissions import IsPrincipal
from .serializers import PrincipalProfileSerializer

User = get_user_model()


def _parse_bool(val):
    if isinstance(val, bool):
        return val
    if isinstance(val, str):
        return val.strip().lower() in ("true", "1", "yes", "t")
    return bool(val)


def _resolve_profile(user):
    role = (user.role or "").upper()
    if role == "MANAGEMENT":
        return getattr(user, "management_profile", None)
    if role == "TEACHER":
        return getattr(user, "teacher_profile", None)
    if role == "LIBRARIAN":
        return getattr(user, "librarian_profile", None)
    if role == "STUDENT":
        return getattr(user, "student_profile", None)
    if role == "PRINCIPAL":
        return getattr(user, "principal_profile", None) or getattr(user, "management_profile", None)
    return None


def _serialize_user_detail(user, request=None):
    role = (user.role or "").upper()
    profile = _resolve_profile(user)
    full_name = (user.get_full_name() or "").strip() or user.username

    data = {
        "id": user.id,
        "user_id": user.id,
        "username": user.username,
        "email": user.email or "",
        "first_name": user.first_name or "",
        "last_name": user.last_name or "",
        "full_name": full_name,
        "role": role,
        "role_label": role.title(),
        "is_active": bool(user.is_active),
        "is_staff": bool(user.is_staff),
        "is_superuser": bool(user.is_superuser),
        "date_joined": user.date_joined,
        "last_login": user.last_login,
        "can_toggle_active": (
            role in ("MANAGEMENT", "TEACHER", "LIBRARIAN", "STUDENT")
            and not user.is_superuser
        ),
    }

    if profile is None:
        return data

    pic_url = None
    if getattr(profile, "profile_picture", None):
        try:
            pic_url = (
                request.build_absolute_uri(profile.profile_picture.url)
                if request is not None
                else profile.profile_picture.url
            )
        except Exception:
            pic_url = None

    data.update({
        "profile_id": profile.id,
        "profile_is_active": bool(getattr(profile, "is_active", user.is_active)),
        "contact_number": getattr(profile, "contact_number", "") or "",
        "blood_group": getattr(profile, "blood_group", "") or "",
        "gender": getattr(profile, "gender", "") or "",
        "dob": str(profile.dob) if getattr(profile, "dob", None) else None,
        "father_name": getattr(profile, "father_name", "") or "",
        "mother_name": getattr(profile, "mother_name", "") or "",
        "address": getattr(profile, "address", "") or "",
        "profile_picture": pic_url,
    })

    if role == "MANAGEMENT":
        level = (getattr(profile, "management_level", "STAFF") or "STAFF").upper()
        data.update({
            "employee_id": getattr(profile, "employee_id", "") or "",
            "management_level": level,
            "role_label": f"Management ({'Head' if level == 'HEAD' else 'Staff'})",
            "qualification": getattr(profile, "qualification", "") or "",
            "year_of_experience": getattr(profile, "year_of_experience", 0),
            "joining_date": str(profile.joining_date) if getattr(profile, "joining_date", None) else None,
        })
    elif role == "TEACHER":
        data.update({
            "employee_id": getattr(profile, "employee_id", "") or "",
            "qualification": getattr(profile, "qualification", "") or "",
            "year_of_experience": getattr(profile, "year_of_experience", 0),
            "joining_date": str(profile.joining_date) if getattr(profile, "joining_date", None) else None,
            "assigned_subjects": list(profile.assigned_subjects.values_list("name", flat=True)),
            "assigned_classes": [str(cs) for cs in profile.assigned_classes.all()],
        })
    elif role == "LIBRARIAN":
        data.update({
            "employee_id": getattr(profile, "employee_id", "") or "",
            "qualification": getattr(profile, "qualification", "") or "",
            "year_of_experience": getattr(profile, "year_of_experience", 0),
            "joining_date": str(profile.joining_date) if getattr(profile, "joining_date", None) else None,
        })
    elif role == "STUDENT":
        cs = getattr(profile, "class_section", None)
        ct_name = "Unassigned"
        if cs and getattr(cs, "class_teacher", None) and cs.class_teacher.user:
            ct_name = (cs.class_teacher.user.get_full_name() or "").strip() or cs.class_teacher.user.username
        data.update({
            "admission_number": getattr(profile, "admission_number", "") or "",
            "admission_date": str(profile.admission_date) if getattr(profile, "admission_date", None) else None,
            "emergency_contact_number": getattr(profile, "emergency_contact_number", "") or "",
            "class_section_id": cs.id if cs else None,
            "class_section_name": str(cs) if cs else "Unassigned",
            "class_teacher_name": ct_name,
        })

    return data


def _filtered_users_qs(request, fixed_role=None, fixed_level=None):
    qs = (
        User.objects.filter(
            role__in=("MANAGEMENT", "TEACHER", "LIBRARIAN", "STUDENT"),
            is_superuser=False,
        )
        .select_related(
            "management_profile",
            "teacher_profile",
            "librarian_profile",
            "student_profile",
            "student_profile__class_section",
            "student_profile__class_section__class_teacher__user",
        )
        .prefetch_related(
            "teacher_profile__assigned_subjects",
            "teacher_profile__assigned_classes",
        )
        .order_by("role", "username")
    )

    role_filter = (fixed_role or request.query_params.get("role") or "").strip().upper()
    if role_filter in ("MANAGEMENT", "TEACHER", "LIBRARIAN", "STUDENT"):
        qs = qs.filter(role=role_filter)

    level_filter = (fixed_level or request.query_params.get("management_level") or "").strip().upper()
    if level_filter in ("HEAD", "STAFF"):
        qs = qs.filter(role="MANAGEMENT", management_profile__management_level=level_filter)

    is_active_param = request.query_params.get("is_active")
    if is_active_param is not None and is_active_param != "":
        if is_active_param.lower() in ("true", "1"):
            qs = qs.filter(is_active=True)
        elif is_active_param.lower() in ("false", "0"):
            qs = qs.filter(is_active=False)

    search = (request.query_params.get("search") or "").strip()
    if search:
        qs = qs.filter(
            Q(username__icontains=search)
            | Q(first_name__icontains=search)
            | Q(last_name__icontains=search)
            | Q(email__icontains=search)
            | Q(management_profile__employee_id__icontains=search)
            | Q(teacher_profile__employee_id__icontains=search)
            | Q(librarian_profile__employee_id__icontains=search)
            | Q(student_profile__admission_number__icontains=search)
        )

    return qs


class PrincipalProfileView(APIView):
    """GET /principal/profile/ -> Returns the Principal's own institutional profile."""

    permission_classes = [IsAuthenticated, IsPrincipal]

    def get(self, request):
        user = request.user
        profile = PrincipalProfile.objects.filter(user=user).first()
        if profile:
            return Response(PrincipalProfileSerializer(profile, context={"request": request}).data)

        return Response({
            "user_id": user.id,
            "username": user.username,
            "email": user.email,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "full_name": (user.get_full_name() or "").strip() or user.username,
            "role": user.role,
            "employee_id": "PRIN-001",
            "qualification": "Ph.D. Educational Leadership",
            "year_of_experience": 0,
            "is_active": user.is_active,
        })


class PrincipalDashboardView(APIView):
    """GET /principal/dashboard/ -> School-wide KPI summary across every role and module."""

    permission_classes = [IsAuthenticated, IsPrincipal]

    def get(self, request):
        managed_users = User.objects.filter(
            role__in=("MANAGEMENT", "TEACHER", "LIBRARIAN", "STUDENT"),
            is_superuser=False,
        )

        mgmt_head_total = ManagementProfile.objects.filter(management_level="HEAD", user__is_superuser=False).count()
        mgmt_staff_total = ManagementProfile.objects.filter(management_level="STAFF", user__is_superuser=False).count()
        mgmt_head_active = ManagementProfile.objects.filter(
            management_level="HEAD", user__is_superuser=False, user__is_active=True
        ).count()
        mgmt_staff_active = ManagementProfile.objects.filter(
            management_level="STAFF", user__is_superuser=False, user__is_active=True
        ).count()

        lib_agg = Book.objects.aggregate(
            total_titles=Count("id"),
            total_copies=Sum("total_copies"),
            available_copies=Sum("available_copies"),
        )
        total_copies = lib_agg["total_copies"] or 0
        available_copies = lib_agg["available_copies"] or 0

        total_records = AttendanceRecord.objects.count()
        present_records = AttendanceRecord.objects.filter(status="PRESENT").count()
        attendance_pct = round((present_records / total_records) * 100, 1) if total_records > 0 else None

        return Response({
            "users": {
                "total": managed_users.count(),
                "active": managed_users.filter(is_active=True).count(),
                "inactive": managed_users.filter(is_active=False).count(),
                "management_head": {"total": mgmt_head_total, "active": mgmt_head_active},
                "management_staff": {"total": mgmt_staff_total, "active": mgmt_staff_active},
                "teachers": {
                    "total": TeacherProfile.objects.count(),
                    "active": TeacherProfile.objects.filter(user__is_active=True).count(),
                },
                "librarians": {
                    "total": LibrarianProfile.objects.count(),
                    "active": LibrarianProfile.objects.filter(user__is_active=True).count(),
                },
                "students": {
                    "total": StudentProfile.objects.count(),
                    "active": StudentProfile.objects.filter(user__is_active=True).count(),
                },
            },
            "academics": {
                "total_classes": ClassSection.objects.count(),
                "active_classes": ClassSection.objects.filter(is_active=True).count(),
                "total_subjects": Subject.objects.count(),
                "total_allocations": TeacherClassSubject.objects.count(),
                "total_timetable_slots": Timetable.objects.count(),
                "total_assignments": Assignment.objects.count(),
                "total_tests": Test.objects.count(),
                "total_test_attempts": TestAttempt.objects.count(),
                "total_notices": Notice.objects.count(),
                "active_notices": Notice.objects.filter(is_active=True).count(),
            },
            "library": {
                "total_titles": lib_agg["total_titles"] or 0,
                "total_copies": total_copies,
                "available_copies": available_copies,
                "issued_copies": max(0, total_copies - available_copies),
                "active_issues": BookIssue.objects.filter(status="ISSUED").count(),
            },
            "attendance": {
                "total_sessions": AttendanceSession.objects.count(),
                "total_records": total_records,
                "present_records": present_records,
                "attendance_percentage": attendance_pct,
            },
        })


class PrincipalAllUsersView(APIView):
    """GET /principal/users/ -> Full directory of Management Head/Staff, Teachers, Librarians & Students."""

    permission_classes = [IsAuthenticated, IsPrincipal]

    def get(self, request):
        users = _filtered_users_qs(request)
        serialized = [_serialize_user_detail(u, request) for u in users]
        return Response({
            "count": len(serialized),
            "results": serialized,
        })


class PrincipalManagementListView(APIView):
    permission_classes = [IsAuthenticated, IsPrincipal]

    def get(self, request):
        users = _filtered_users_qs(request, fixed_role="MANAGEMENT")
        return Response([_serialize_user_detail(u, request) for u in users])


class PrincipalTeachersListView(APIView):
    permission_classes = [IsAuthenticated, IsPrincipal]

    def get(self, request):
        users = _filtered_users_qs(request, fixed_role="TEACHER")
        return Response([_serialize_user_detail(u, request) for u in users])


class PrincipalLibrariansListView(APIView):
    permission_classes = [IsAuthenticated, IsPrincipal]

    def get(self, request):
        users = _filtered_users_qs(request, fixed_role="LIBRARIAN")
        return Response([_serialize_user_detail(u, request) for u in users])


class PrincipalStudentsListView(APIView):
    permission_classes = [IsAuthenticated, IsPrincipal]

    def get(self, request):
        users = _filtered_users_qs(request, fixed_role="STUDENT")
        return Response([_serialize_user_detail(u, request) for u in users])


class PrincipalUserDetailView(APIView):
    """GET /principal/users/<user_id>/ -> Complete profile & institutional details for any user."""

    permission_classes = [IsAuthenticated, IsPrincipal]

    def get(self, request, user_id):
        target = get_object_or_404(User, pk=user_id)
        if target.is_superuser and target.id != request.user.id:
            return Response(
                {"detail": "Private administrator accounts are not visible here."},
                status=status.HTTP_403_FORBIDDEN,
            )
        return Response(_serialize_user_detail(target, request))


class PrincipalToggleUserActiveView(APIView):
    """
    POST/PATCH /principal/users/<user_id>/toggle-active/
    Principal can activate or deactivate ANY user:
    Management Head, Management Staff, Teacher, Librarian, and Student.
    """

    permission_classes = [IsAuthenticated, IsPrincipal]

    def _toggle(self, request, user_id):
        target = get_object_or_404(User, pk=user_id)

        if target.pk == request.user.pk:
            return Response(
                {"detail": "You cannot deactivate your own Principal account."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if target.is_superuser or (target.role or "").upper() == "PRINCIPAL":
            return Response(
                {"detail": "Cannot modify Principal or private administrator accounts."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if "is_active" in request.data:
            new_status = _parse_bool(request.data["is_active"])
        else:
            new_status = not target.is_active

        target.is_active = new_status
        target.save(update_fields=["is_active"])

        profile = _resolve_profile(target)
        if profile is not None and hasattr(profile, "is_active"):
            profile.is_active = new_status
            profile.save(update_fields=["is_active"])

        bump_cache_version("mgmt_stats")

        action_label = "activated" if new_status else "deactivated"
        return Response(
            {
                "detail": f"User '{target.username}' has been {action_label}.",
                "user": _serialize_user_detail(target, request),
                "is_active": target.is_active,
            },
            status=status.HTTP_200_OK,
        )

    def post(self, request, user_id):
        return self._toggle(request, user_id)

    def patch(self, request, user_id):
        return self._toggle(request, user_id)


class PrincipalOverviewView(APIView):
    """
    GET /principal/overview/
    Returns full school-wide snapshot: classes, subjects, notices, library books, and exams.
    """

    permission_classes = [IsAuthenticated, IsPrincipal]

    def get(self, request):
        classes = (
            ClassSection.objects.select_related("class_teacher__user")
            .annotate(student_count=Count("students"))
            .order_by("standard", "section")
        )
        subjects = Subject.objects.order_by("name")
        notices = Notice.objects.select_related("created_by__user").order_by("-created_at")[:25]
        books = Book.objects.order_by("title")[:50]
        tests = Test.objects.select_related("class_section", "subject", "teacher__user").order_by("-test_date")[:30]

        return Response({
            "classes": [
                {
                    "id": c.id,
                    "standard": c.standard,
                    "section": c.section,
                    "name": str(c),
                    "is_active": c.is_active,
                    "student_count": c.student_count,
                    "class_teacher_name": (
                        (c.class_teacher.user.get_full_name() or "").strip() or c.class_teacher.user.username
                        if c.class_teacher and c.class_teacher.user
                        else "Unassigned"
                    ),
                }
                for c in classes
            ],
            "subjects": [
                {"id": s.id, "name": s.name, "code": getattr(s, "code", "")}
                for s in subjects
            ],
            "notices": [
                {
                    "id": n.id,
                    "title": n.title,
                    "description": n.description,
                    "is_active": n.is_active,
                    "created_at": n.created_at,
                    "created_by_name": (
                        (n.created_by.user.get_full_name() or "").strip() or n.created_by.user.username
                        if n.created_by and n.created_by.user
                        else "Administration"
                    ),
                }
                for n in notices
            ],
            "library_books": [
                {
                    "id": b.id,
                    "title": b.title,
                    "author": b.author,
                    "isbn": b.isbn,
                    "category": b.category,
                    "shelf_number": b.shelf_number,
                    "total_copies": b.total_copies,
                    "available_copies": b.available_copies,
                    "issued_copies": max(0, b.total_copies - b.available_copies),
                }
                for b in books
            ],
            "examinations": [
                {
                    "id": t.id,
                    "title": t.title,
                    "class_section": str(t.class_section),
                    "subject": t.subject.name,
                    "teacher_name": (
                        (t.teacher.user.get_full_name() or "").strip() or t.teacher.user.username
                        if t.teacher and t.teacher.user
                        else "Faculty"
                    ),
                    "test_date": str(t.test_date),
                    "total_marks": str(t.total_marks),
                    "status": t.status,
                }
                for t in tests
            ],
        })
