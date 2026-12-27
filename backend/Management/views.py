
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated

from Users.permission import IsManagement, CanPublishNotice, CanRegisterStudent
from django.shortcuts import get_object_or_404

from Student.serializers import StudentRegisterSerializer
        
from Library.serializers import LibrarianProfileSerializer
from .serializers import (
    StaffRegisterSerializer,
    ClassSectionSerializer, 
    SubjectSerializer,
    TeacherClassSubjectSerializer,
    TimetableSerializer,
    NoticeSerializer,
    TeacherSummarySerializer,
    TeacherAssignSubjectsSerializer,
    TeacherAssignClassesSerializer,
    StudentSummarySerializer,
    ManagementProfileSerializer,
)

from .models import (
    ManagementProfile,
    ClassSection,
    Subject, 
    TeacherClassSubject,
    Timetable,
    Notice,
)
from Library.models import LibrarianProfile
from Teacher.models import TeacherProfile
from Student.models import StudentProfile
from django.db import transaction
from Drishya.cache_utils import cache_get_or_set, bump_cache_version
from .timetable_agent import (
    build_school_roster,
    parse_timetable_prompt,
    validate_timetable_spec,
    narrate_timetable_solution,
    apply_natural_language_edit,
)
from .timetable_solver import _HAS_ORTOOLS, solve_timetable
from .timetable_hyperheuristic import (
    evaluate_timetable_solution,
    select_heuristic_strategy,
)


class StudentRegisterView(APIView):
    permission_classes = [IsAuthenticated, CanRegisterStudent]

    def post(self, request):
        if not request.user or not request.user.is_authenticated:
            return Response(
                {"detail": "Authentication credentials were not provided."},
                status=status.HTTP_401_UNAUTHORIZED
            )

        if request.user.role == "TEACHER":
            return Response(
                {"detail": "Teachers are not authorized to register students. Only Management Staff and Management Head can register students."},
                status=status.HTTP_403_FORBIDDEN
            )

        serializer = StudentRegisterSerializer(
            data=request.data,
            context={"request": request}
        )

        if serializer.is_valid():
            student = serializer.save()
            bump_cache_version("mgmt_stats")

            return Response(
                {
                    "message": "Student registered successfully",
                    "student_id": student.id,
                    "username": student.user.username,
                    "admission_number": student.admission_number,
                    "role": student.user.role,
                },
                status=status.HTTP_201_CREATED
            )
        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )


class StaffRegisterView(APIView):
    """
    Unified registration endpoint for:
    - Teacher (registered by Management Head or Management Staff)
    - Librarian (registered by Management Head or Management Staff)
    - Management Staff (registered by Head Management)
    - Head Management (registered exclusively by Principal)
    """
    permission_classes = [IsAuthenticated, IsManagement]

    def post(self, request):
        serializer = StaffRegisterSerializer(
            data=request.data,
            context={"request": request}
        )

        if serializer.is_valid():
            result = serializer.save()
            bump_cache_version("mgmt_stats")
            return Response(
                {
                    "message": f"{result['role'].replace('_', ' ').title()} registered successfully",
                    "username": result["user"].username,
                    "employee_id": result["employee_id"],
                    "role": result["user"].role,
                },
                status=status.HTTP_201_CREATED
            )

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )


class ClassSectionListCreateView(APIView):

    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticated()]
        return [IsAuthenticated(), IsManagement()]

    def get(self, request):
        class_sections = ClassSection.objects.select_related(
            "class_teacher__user"
        ).all()

        serializer = ClassSectionSerializer(
            class_sections,
            many=True
        )

        return Response(serializer.data)


    def post(self, request):
        serializer = ClassSectionSerializer(
            data=request.data
        )

        if serializer.is_valid():
            serializer.save()
            bump_cache_version("mgmt_stats")

            return Response(
                serializer.data,
                status=status.HTTP_201_CREATED
            )

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )


class ClassSectionDetailView(APIView):

    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticated()]
        return [IsAuthenticated(), IsManagement()]

    def get_object(self, pk):   # Helper method to retrieve the class section object by primary key
        try:
            return ClassSection.objects.select_related(
                "class_teacher__user"
            ).get(pk=pk)

        except ClassSection.DoesNotExist:
            return None

    def get(self, request, pk):
        class_section = self.get_object(pk)

        if class_section is None:
            return Response(
                {"detail": "Class section not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = ClassSectionSerializer(class_section)

        return Response(serializer.data)

    def put(self, request, pk):
        class_section = self.get_object(pk)

        if class_section is None:
            return Response(
                {"detail": "Class section not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = ClassSectionSerializer(
            class_section,
            data=request.data
        )

        if serializer.is_valid():
            serializer.save()

            return Response(serializer.data)

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )

    def patch(self, request, pk):
        class_section = self.get_object(pk)

        if class_section is None:
            return Response(
                {"detail": "Class section not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = ClassSectionSerializer(
            class_section,
            data=request.data,
            partial=True
        )

        if serializer.is_valid():
            serializer.save()

            return Response(serializer.data)

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )

    def delete(self, request, pk):
        class_section = self.get_object(pk)

        if class_section is None:
            return Response(
                {"detail": "Class section not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        try:
            class_section.delete()
        except Exception:
            return Response(
                {"detail": "Cannot delete class section while students, subjects, tests, or timetable slots depend on it."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        bump_cache_version("mgmt_stats")

        return Response(
            {"detail": "Class section deleted successfully."},
            status=status.HTTP_204_NO_CONTENT
        )


class DeactivateClassSectionView(APIView):
    permission_classes = [IsAuthenticated, IsManagement]

    def patch(self, request, pk):
        try:
            class_section = ClassSection.objects.get(pk=pk)
        except ClassSection.DoesNotExist:
            return Response(
                {"detail": "Class section not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        class_section.is_active = False
        class_section.save(update_fields=["is_active"])

        return Response(
            {"detail": "Class section deactivated successfully."},
            status=status.HTTP_200_OK
        )


class SubjectListCreateView(APIView):

    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticated()]
        return [IsAuthenticated(), IsManagement()]

    def get(self, request):
        subjects = Subject.objects.all()

        serializer = SubjectSerializer(
            subjects,
            many=True
        )

        return Response(serializer.data)

    def post(self, request):
        serializer = SubjectSerializer(
            data=request.data
        )

        if serializer.is_valid():
            serializer.save()
            bump_cache_version("mgmt_stats")

            return Response(
                serializer.data,
                status=status.HTTP_201_CREATED
            )

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )


class SubjectDetailView(APIView):

    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticated()]
        return [IsAuthenticated(), IsManagement()]

    def get_object(self, pk):
        try:
            return Subject.objects.get(pk=pk)

        except Subject.DoesNotExist:
            return None

    def get(self, request, pk):
        subject = self.get_object(pk)

        if subject is None:
            return Response(
                {"detail": "Subject not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = SubjectSerializer(subject)

        return Response(serializer.data)

    def put(self, request, pk):
        subject = self.get_object(pk)

        if subject is None:
            return Response(
                {"detail": "Subject not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = SubjectSerializer(
            subject,
            data=request.data
        )

        if serializer.is_valid():
            serializer.save()

            return Response(serializer.data)

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )

    def patch(self, request, pk):
        subject = self.get_object(pk)

        if subject is None:
            return Response(
                {"detail": "Subject not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = SubjectSerializer(
            subject,
            data=request.data,
            partial=True
        )

        if serializer.is_valid():
            serializer.save()

            return Response(serializer.data)

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )

    def delete(self, request, pk):
        subject = self.get_object(pk)

        if subject is None:
            return Response(
                {"detail": "Subject not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        try:
            subject.delete()
        except Exception:
            return Response(
                {"detail": "Cannot delete subject while tests, assignments, or timetable entries reference it."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        bump_cache_version("mgmt_stats")

        return Response(
            {"detail": "Subject deleted successfully."},
            status=status.HTTP_204_NO_CONTENT
        )


class TeacherClassSubjectListCreateView(APIView):

    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticated()]
        return [IsAuthenticated(), IsManagement()]

    def get(self, request):

        assignments = TeacherClassSubject.objects.select_related(
            "teacher__user",
            "class_section",
            "subject"
        ).all()

        class_section = request.query_params.get("class_section")
        if class_section:
            assignments = assignments.filter(class_section_id=class_section)

        teacher = request.query_params.get("teacher")
        if teacher:
            assignments = assignments.filter(teacher_id=teacher)

        serializer = TeacherClassSubjectSerializer(
            assignments,
            many=True
        )

        return Response(serializer.data)

    def post(self, request):

        serializer = TeacherClassSubjectSerializer(
            data=request.data
        )

        serializer.is_valid(raise_exception=True)

        serializer.save()
        bump_cache_version("mgmt_stats")

        return Response(
            serializer.data,
            status=status.HTTP_201_CREATED
        )


class TeacherClassSubjectDetailView(APIView):

    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticated()]
        return [IsAuthenticated(), IsManagement()]

    def get(self, request, pk):

        assignment = get_object_or_404(
            TeacherClassSubject,
            pk=pk
        )

        serializer = TeacherClassSubjectSerializer(
            assignment
        )

        return Response(serializer.data)

    def put(self, request, pk):

        assignment = get_object_or_404(
            TeacherClassSubject,
            pk=pk
        )

        serializer = TeacherClassSubjectSerializer(
            assignment,
            data=request.data
        )

        serializer.is_valid(raise_exception=True)

        serializer.save()

        return Response(serializer.data)

    def patch(self, request, pk):

        assignment = get_object_or_404(
            TeacherClassSubject,
            pk=pk
        )

        serializer = TeacherClassSubjectSerializer(
            assignment,
            data=request.data,
            partial=True
        )

        serializer.is_valid(raise_exception=True)

        serializer.save()

        return Response(serializer.data)

    def delete(self, request, pk):

        assignment = get_object_or_404(
            TeacherClassSubject,
            pk=pk
        )

        assignment.delete()
        bump_cache_version("mgmt_stats")

        return Response(
            {"detail": "Teacher subject assignment deleted successfully."},
            status=status.HTTP_204_NO_CONTENT
        )


class TimetableListCreateView(APIView):

    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticated()]
        return [IsAuthenticated(), IsManagement()]

    def get(self, request):
        timetable = Timetable.objects.select_related(
            "class_section",
            "subject",
            "teacher__user"
        ).all()

        class_section = request.query_params.get("class_section") or request.query_params.get("class")
        if class_section:
            timetable = timetable.filter(class_section_id=class_section)

        standard = request.query_params.get("standard")
        if standard:
            timetable = timetable.filter(class_section__standard=standard)

        section = request.query_params.get("section")
        if section:
            timetable = timetable.filter(class_section__section=section)

        day = request.query_params.get("day")
        if day and day.upper() != "ALL":
            timetable = timetable.filter(day=day.upper())

        serializer = TimetableSerializer(
            timetable,
            many=True
        )

        return Response(serializer.data)

    def post(self, request):
        serializer = TimetableSerializer(
            data=request.data
        )

        serializer.is_valid(raise_exception=True)
        serializer.save()
        bump_cache_version("timetable")

        return Response(
            serializer.data,
            status=status.HTTP_201_CREATED
        )


class TimetableDetailView(APIView):

    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticated()]
        return [IsAuthenticated(), IsManagement()]

    def get(self, request, pk):

        timetable = get_object_or_404(
            Timetable,
            pk=pk
        )

        serializer = TimetableSerializer(
            timetable
        )

        return Response(serializer.data)

    def put(self, request, pk):

        timetable = get_object_or_404(
            Timetable,
            pk=pk
        )

        serializer = TimetableSerializer(
            timetable,
            data=request.data
        )

        serializer.is_valid(raise_exception=True)
        serializer.save()
        bump_cache_version("timetable")

        return Response(serializer.data)

    def patch(self, request, pk):

        timetable = get_object_or_404(
            Timetable,
            pk=pk
        )

        serializer = TimetableSerializer(
            timetable,
            data=request.data,
            partial=True
        )

        serializer.is_valid(raise_exception=True)
        serializer.save()
        bump_cache_version("timetable")

        return Response(serializer.data)

    def delete(self, request, pk):

        timetable = get_object_or_404(
            Timetable,
            pk=pk
        )

        timetable.delete()
        bump_cache_version("timetable")

        return Response(
            {
                "detail": "Timetable deleted successfully."
            },
            status=status.HTTP_204_NO_CONTENT
        )


class NoticeListCreateView(APIView):

    permission_classes = [IsAuthenticated, CanPublishNotice]

    # GET - Get all notices
    def get(self, request):

        notices = Notice.objects.select_related(
            "created_by"
        ).all()

        serializer = NoticeSerializer(
            notices,
            many=True
        )

        return Response(serializer.data)

    def post(self, request):

        serializer = NoticeSerializer(
            data=request.data
        )

        serializer.is_valid(raise_exception=True)

        serializer.save(
            created_by=getattr(request.user, "management_profile", None)
        )
        bump_cache_version("notices")

        return Response(
            serializer.data,
            status=status.HTTP_201_CREATED
        )


class NoticeDetailView(APIView):

    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticated()]
        return [IsAuthenticated(), CanPublishNotice()]

    def get(self, request, pk):

        notice = get_object_or_404(
            Notice,
            pk=pk
        )

        serializer = NoticeSerializer(
            notice
        )

        return Response(serializer.data)

    def put(self, request, pk):

        notice = get_object_or_404(
            Notice,
            pk=pk
        )

        serializer = NoticeSerializer(
            notice,
            data=request.data
        )

        serializer.is_valid(raise_exception=True)
        serializer.save()
        bump_cache_version("notices")

        return Response(serializer.data)

    def patch(self, request, pk):

        notice = get_object_or_404(
            Notice,
            pk=pk
        )

        serializer = NoticeSerializer(
            notice,
            data=request.data,
            partial=True
        )

        serializer.is_valid(raise_exception=True)
        serializer.save()
        bump_cache_version("notices")

        return Response(serializer.data)

    def delete(self, request, pk):

        notice = get_object_or_404(
            Notice,
            pk=pk
        )

        notice.delete()
        bump_cache_version("notices")

        return Response(
            {
                "detail": "Notice deleted successfully."
            },
            status=status.HTTP_204_NO_CONTENT
        )


class TeacherListView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):
        teachers = TeacherProfile.objects.select_related(
            "user"
        ).prefetch_related(
            "assigned_subjects",
            "assigned_classes"
        ).all()

        is_active_param = request.query_params.get("is_active")
        if is_active_param is not None:
            if is_active_param.lower() in ("true", "1"):
                teachers = teachers.filter(user__is_active=True)
            elif is_active_param.lower() in ("false", "0"):
                teachers = teachers.filter(user__is_active=False)

        serializer = TeacherSummarySerializer(
            teachers,
            many=True
        )

        return Response(serializer.data)


class TeacherAssignSubjectsView(APIView):

    permission_classes = [IsAuthenticated, IsManagement]

    def get(self, request, pk):
        teacher = get_object_or_404(TeacherProfile, pk=pk)
        return Response({
            "teacher_id": teacher.id,
            "teacher_name": teacher.user.get_full_name() or teacher.user.username,
            "assigned_subjects": SubjectSerializer(teacher.assigned_subjects.all(), many=True).data,
            "assigned_subject_ids": list(teacher.assigned_subjects.values_list("id", flat=True)),
        })

    def post(self, request, pk):
        teacher = get_object_or_404(TeacherProfile, pk=pk)

        # Accept either subject_ids list or subject_id
        subject_ids = request.data.get("subject_ids")
        if subject_ids is None and "subject_id" in request.data:
            subject_ids = [request.data["subject_id"]]

        if subject_ids is None:
            serializer = TeacherAssignSubjectsSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            subject_ids = serializer.validated_data["subject_ids"]

        subjects = Subject.objects.filter(id__in=subject_ids)
        teacher.assigned_subjects.set(subjects)

        teacher_serializer = TeacherSummarySerializer(teacher)
        return Response(
            {
                "message": f"Assigned {len(subjects)} subjects to {teacher.user.get_full_name() or teacher.user.username} successfully.",
                "teacher": teacher_serializer.data,
            },
            status=status.HTTP_200_OK
        )

    def patch(self, request, pk):
        return self.post(request, pk)


class TeacherAssignClassesView(APIView):
    permission_classes = [IsAuthenticated, IsManagement]

    def get(self, request, pk):
        teacher = get_object_or_404(TeacherProfile, pk=pk)
        assigned_classes = teacher.assigned_classes.all()
        return Response({
            "teacher_id": teacher.id,
            "teacher_name": teacher.user.get_full_name() or teacher.user.username,
            "assigned_classes": [
                {
                    "id": c.id,
                    "standard": c.standard,
                    "section": c.section,
                    "name": f"{c.standard} - {c.section}"
                }
                for c in assigned_classes
            ],
            "assigned_class_ids": list(assigned_classes.values_list("id", flat=True)),
        })

    def post(self, request, pk):
        teacher = get_object_or_404(TeacherProfile, pk=pk)

        class_ids = request.data.get("class_ids")
        if class_ids is None and "class_section_ids" in request.data:
            class_ids = request.data["class_section_ids"]
        if class_ids is None and "class_id" in request.data:
            class_ids = [request.data["class_id"]]

        if class_ids is None:
            serializer = TeacherAssignClassesSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            class_ids = serializer.validated_data.get("class_ids") or serializer.validated_data.get("class_section_ids") or []

        classes = ClassSection.objects.filter(id__in=class_ids)
        teacher.assigned_classes.set(classes)

        teacher_serializer = TeacherSummarySerializer(teacher)
        return Response(
            {
                "message": f"Assigned {len(classes)} classes to {teacher.user.get_full_name() or teacher.user.username} successfully.",
                "teacher": teacher_serializer.data,
            },
            status=status.HTTP_200_OK
        )

    def patch(self, request, pk):
        return self.post(request, pk)


class ClassSectionAssignTeachersView(APIView):
    permission_classes = [IsAuthenticated, IsManagement]

    def get(self, request, pk):
        class_section = get_object_or_404(ClassSection, pk=pk)
        assigned_teachers = class_section.assigned_teachers.all()
        return Response({
            "class_section_id": class_section.id,
            "class_section_name": f"{class_section.standard} - {class_section.section}",
            "assigned_teachers": TeacherSummarySerializer(assigned_teachers, many=True).data,
            "assigned_teacher_ids": list(assigned_teachers.values_list("id", flat=True)),
        })

    def post(self, request, pk):
        class_section = get_object_or_404(ClassSection, pk=pk)
        teacher_ids = request.data.get("teacher_ids", [])
        if not isinstance(teacher_ids, list):
            teacher_ids = [teacher_ids]

        # Sync teachers for this class
        for t in class_section.assigned_teachers.exclude(id__in=teacher_ids):
            t.assigned_classes.remove(class_section)
        for t in TeacherProfile.objects.filter(id__in=teacher_ids):
            t.assigned_classes.add(class_section)

        assigned_teachers = class_section.assigned_teachers.all()
        return Response({
            "message": f"Assigned {assigned_teachers.count()} teachers to {class_section.standard} - {class_section.section} successfully.",
            "class_section_id": class_section.id,
            "assigned_teacher_count": assigned_teachers.count(),
            "assigned_teachers": TeacherSummarySerializer(assigned_teachers, many=True).data,
        }, status=status.HTTP_200_OK)

    def patch(self, request, pk):
        return self.post(request, pk)


class SubjectAssignTeachersView(APIView):
    permission_classes = [IsAuthenticated, IsManagement]

    def get(self, request, pk):
        subject = get_object_or_404(Subject, pk=pk)
        assigned_teachers = subject.teachers.all()
        return Response({
            "subject_id": subject.id,
            "subject_name": subject.name,
            "subject_code": subject.code,
            "assigned_teachers": TeacherSummarySerializer(assigned_teachers, many=True).data,
            "assigned_teacher_ids": list(assigned_teachers.values_list("id", flat=True)),
        })

    def post(self, request, pk):
        subject = get_object_or_404(Subject, pk=pk)
        teacher_ids = request.data.get("teacher_ids", [])
        if not isinstance(teacher_ids, list):
            teacher_ids = [teacher_ids]

        # Sync teachers assigned to this subject
        for t in subject.teachers.exclude(id__in=teacher_ids):
            t.assigned_subjects.remove(subject)
        for t in TeacherProfile.objects.filter(id__in=teacher_ids):
            t.assigned_subjects.add(subject)

        assigned_teachers = subject.teachers.all()
        return Response({
            "message": f"Subject '{subject.name}' assigned to {assigned_teachers.count()} faculty members successfully.",
            "subject_id": subject.id,
            "assigned_teacher_count": assigned_teachers.count(),
            "assigned_teachers": TeacherSummarySerializer(assigned_teachers, many=True).data,
        }, status=status.HTTP_200_OK)

    def patch(self, request, pk):
        return self.post(request, pk)



class StudentListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        students = StudentProfile.objects.select_related(
            "user", "class_section"
        ).all().order_by("admission_number")

        class_section = request.query_params.get("class_section")
        if class_section:
            students = students.filter(class_section_id=class_section)

        is_active_param = request.query_params.get("is_active")
        if is_active_param is not None:
            if is_active_param.lower() in ("true", "1"):
                students = students.filter(user__is_active=True)
            elif is_active_param.lower() in ("false", "0"):
                students = students.filter(user__is_active=False)

        serializer = StudentSummarySerializer(
            students,
            many=True
        )

        return Response(serializer.data)


class ManagementStaffListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        staff = ManagementProfile.objects.select_related("user").all().order_by("employee_id")

        level_param = request.query_params.get("management_level") or request.query_params.get("level")

        if level_param:
            staff = staff.filter(management_level=level_param.upper())
        elif request.user and request.user.is_authenticated and request.user.role == "MANAGEMENT":
            user_level = getattr(getattr(request.user, "management_profile", None), "management_level", None)
            if user_level == "HEAD":
                staff = staff.filter(management_level="STAFF")

        is_active_param = request.query_params.get("is_active")
        if is_active_param is not None:
            if is_active_param.lower() in ("true", "1"):
                staff = staff.filter(user__is_active=True)
            elif is_active_param.lower() in ("false", "0"):
                staff = staff.filter(user__is_active=False)

        serializer = ManagementProfileSerializer(staff, many=True)
        return Response(serializer.data)


class LibrarianListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):

        librarians = LibrarianProfile.objects.select_related("user").all().order_by("employee_id")

        is_active_param = request.query_params.get("is_active")

        if is_active_param is not None:
            if is_active_param.lower() in ("true", "1"):
                librarians = librarians.filter(user__is_active=True)
            elif is_active_param.lower() in ("false", "0"):
                librarians = librarians.filter(user__is_active=False)

        serializer = LibrarianProfileSerializer(librarians, many=True)
        return Response(serializer.data)


class DashboardStatsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        def build():
            return {
                "total_students": StudentProfile.objects.count(),
                "total_teachers": TeacherProfile.objects.count(),
                "total_librarians": LibrarianProfile.objects.count(),
                "total_classes": ClassSection.objects.count(),
                "total_subjects": Subject.objects.count(),
                "total_allocations": TeacherClassSubject.objects.count(),
            }

        data, _hit = cache_get_or_set("mgmt_stats", [], build, timeout=60)
        return Response(data)


# ─────────────────────────────────────────────────────────────────────────────
# HYBRID LLM PARSER + CONSTRAINT SOLVER TIMETABLE AGENT APIS
# ─────────────────────────────────────────────────────────────────────────────

class AITimetableContextView(APIView):
    """GET /management/timetable/ai/context/ -> DB roster for RAG & form builder."""
    permission_classes = [IsAuthenticated, IsManagement]

    def get(self, request):
        roster = build_school_roster()
        return Response({"roster": roster})


class AITimetableParseView(APIView):
    """POST /management/timetable/ai/parse/ -> Step [1] Parser + Step [2] Validator."""
    permission_classes = [IsAuthenticated, IsManagement]

    def post(self, request):
        prompt = (request.data.get("prompt") or "").strip()
        raw_spec = request.data.get("spec")

        roster = build_school_roster()
        if raw_spec and isinstance(raw_spec, dict):
            parser_mode = "structured_input"
            cached = False
            parsed_spec = raw_spec
        elif prompt:
            parsed = parse_timetable_prompt(prompt)
            parsed_spec = parsed["spec"]
            parser_mode = parsed["parser_mode"]
            cached = parsed["cached"]
            roster = parsed["roster"]
        else:
            return Response(
                {"detail": "Provide either a natural-language prompt or a structured timetable spec."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        validation = validate_timetable_spec(parsed_spec, roster=roster)
        heuristic_strategy = (
            select_heuristic_strategy(validation["normalized_spec"], has_ortools=_HAS_ORTOOLS, allow_llm=False)
            if validation["valid"]
            else None
        )
        return Response({
            "parser_mode": parser_mode,
            "cached": cached,
            "raw_spec": parsed_spec,
            "preferences": validation["normalized_spec"].get("preferences", {}),
            "validation": validation,
            "heuristic_strategy": heuristic_strategy,
        })


class AITimetableGenerateView(APIView):
    """
    POST /management/timetable/ai/generate/
    6-Stage AI-Guided Hyper-Heuristic Pipeline:
      [1] Natural-language input
      [2] Gemini Requirement Interpreter + DB Validator
      [3] AI Heuristic Selector
      [4] Scheduling Engine (CP-SAT / Hybrid MRV + Local Search)
      [5] AI Timetable Evaluator
      [6] Final Timetable + Narrator Summary
    """
    permission_classes = [IsAuthenticated, IsManagement]

    def post(self, request):
        prompt = (request.data.get("prompt") or "").strip()
        raw_spec = request.data.get("spec")
        roster = build_school_roster()

        if raw_spec and isinstance(raw_spec, dict):
            parsed_spec = raw_spec
            parser_mode = "structured_input"
            cached = False
        elif prompt:
            parsed = parse_timetable_prompt(prompt)
            parsed_spec = parsed["spec"]
            parser_mode = parsed["parser_mode"]
            cached = parsed["cached"]
            roster = parsed["roster"]
        else:
            return Response(
                {"detail": "Provide either a prompt or structured spec."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        validation = validate_timetable_spec(parsed_spec, roster=roster)
        if not validation["valid"]:
            return Response({
                "parser_mode": parser_mode,
                "cached": cached,
                "preferences": validation["normalized_spec"].get("preferences", {}),
                "validation": validation,
                "heuristic_strategy": None,
                "solver_result": None,
                "evaluation": None,
                "narrative": {
                    "summary": "Validation failed before invoking the solver. Please resolve the errors listed below.",
                    "highlights": validation["errors"],
                    "teacher_utilization": [],
                },
                "spec": validation["normalized_spec"],
            }, status=status.HTTP_400_BAD_REQUEST)

        norm_spec = validation["normalized_spec"]
        heuristic_strategy = select_heuristic_strategy(norm_spec, has_ortools=_HAS_ORTOOLS, allow_llm=True)
        solver_result = solve_timetable(norm_spec, heuristic_strategy=heuristic_strategy)
        evaluation = evaluate_timetable_solution(
            norm_spec, solver_result, heuristic_strategy=heuristic_strategy, allow_llm=True
        )
        narrative = narrate_timetable_solution(
            norm_spec, solver_result, heuristic_strategy=heuristic_strategy, evaluation=evaluation
        )

        return Response({
            "parser_mode": parser_mode,
            "cached": cached,
            "preferences": norm_spec.get("preferences", {}),
            "validation": validation,
            "heuristic_strategy": heuristic_strategy,
            "solver_result": solver_result,
            "evaluation": evaluation,
            "narrative": narrative,
            "spec": norm_spec,
        }, status=status.HTTP_200_OK if solver_result["feasible"] else status.HTTP_422_UNPROCESSABLE_ENTITY)


class AITimetableEditView(APIView):
    """
    POST /management/timetable/ai/edit/
    Natural-language targeted tweak on the generated timetable + hyper-heuristic re-solve & evaluation.
    """
    permission_classes = [IsAuthenticated, IsManagement]

    def post(self, request):
        spec = request.data.get("spec")
        current_assignments = request.data.get("assignments") or []
        instruction = (request.data.get("instruction") or "").strip()

        if not isinstance(spec, dict) or not instruction:
            return Response(
                {"detail": "Provide both the current spec and a natural-language edit instruction."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        roster = build_school_roster()
        updated_spec, pinned, edit_notes = apply_natural_language_edit(
            spec, current_assignments, instruction, roster
        )
        validation = validate_timetable_spec(updated_spec, roster=roster)
        if not validation["valid"]:
            return Response({
                "validation": validation,
                "edit_notes": edit_notes,
                "heuristic_strategy": None,
                "solver_result": None,
                "evaluation": None,
                "narrative": {
                    "summary": "Edit produced invalid constraints.",
                    "highlights": validation["errors"],
                    "teacher_utilization": [],
                },
            }, status=status.HTTP_400_BAD_REQUEST)

        norm_spec = validation["normalized_spec"]
        heuristic_strategy = select_heuristic_strategy(norm_spec, has_ortools=_HAS_ORTOOLS, allow_llm=False)
        solver_result = solve_timetable(norm_spec, pinned_assignments=pinned, heuristic_strategy=heuristic_strategy)
        if not solver_result["feasible"] and pinned:
            # Retry without pinning unaffected slots if full relocation needed
            solver_result = solve_timetable(norm_spec, pinned_assignments=[], heuristic_strategy=heuristic_strategy)

        evaluation = evaluate_timetable_solution(
            norm_spec, solver_result, heuristic_strategy=heuristic_strategy, allow_llm=False
        )
        narrative = narrate_timetable_solution(
            norm_spec,
            solver_result,
            edit_instruction=instruction,
            heuristic_strategy=heuristic_strategy,
            evaluation=evaluation,
        )

        return Response({
            "preferences": norm_spec.get("preferences", {}),
            "validation": validation,
            "edit_notes": edit_notes,
            "heuristic_strategy": heuristic_strategy,
            "solver_result": solver_result,
            "evaluation": evaluation,
            "narrative": narrative,
            "spec": norm_spec,
        }, status=status.HTTP_200_OK if solver_result["feasible"] else status.HTTP_422_UNPROCESSABLE_ENTITY)


class AITimetablePublishView(APIView):
    """
    POST /management/timetable/ai/publish/
    Atomically persists clash-free solver assignments into the Timetable table
    for the included class sections.
    """
    permission_classes = [IsAuthenticated, IsManagement]

    def post(self, request):
        assignments = request.data.get("assignments")
        if not isinstance(assignments, list) or len(assignments) == 0:
            return Response(
                {"detail": "No timetable assignments provided to save."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        roster = build_school_roster()
        class_by_label = {c["id"]: c["db_id"] for c in roster["classes"]}
        subj_by_name = {s["name"]: s["id"] for s in roster["subjects"]}
        teacher_by_name = {t["name"]: t["id"] for t in roster["teachers"]}

        resolved_rows = []
        target_class_ids = set()

        for row in assignments:
            cid = class_by_label.get(str(row.get("class_id")))
            sid = subj_by_name.get(str(row.get("subject")))
            tid = row.get("teacher_id") or teacher_by_name.get(str(row.get("teacher")))
            day = str(row.get("day", "")).upper()
            try:
                period = int(row.get("period"))
            except (TypeError, ValueError):
                return Response({"detail": f"Invalid period in row {row}."}, status=status.HTTP_400_BAD_REQUEST)

            if not cid or not sid or not tid or day not in ("MON", "TUE", "WED", "THU", "FRI", "SAT"):
                return Response(
                    {"detail": f"Unrecognized class, subject, teacher, or day in slot: {row}"},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            target_class_ids.add(cid)
            resolved_rows.append(
                Timetable(
                    class_section_id=cid,
                    day=day,
                    period=period,
                    subject_id=sid,
                    teacher_id=int(tid),
                )
            )

        # Ensure external classes not being replaced don't collide on teacher_id/day/period
        external_busy = set(
            Timetable.objects.exclude(class_section_id__in=target_class_ids)
            .values_list("teacher_id", "day", "period")
        )
        for obj in resolved_rows:
            if (obj.teacher_id, obj.day, obj.period) in external_busy:
                return Response(
                    {
                        "detail": (
                            f"Teacher ID {obj.teacher_id} already teaches another unreplaced class on "
                            f"{obj.day} Period {obj.period}. Include that class in the solve or block that slot."
                        )
                    },
                    status=status.HTTP_409_CONFLICT,
                )

        with transaction.atomic():
            Timetable.objects.filter(class_section_id__in=target_class_ids).delete()
            created = Timetable.objects.bulk_create(resolved_rows)

        bump_cache_version("timetable")
        bump_cache_version("mgmt_stats")

        return Response(
            {
                "message": f"Published {len(created)} clash-free timetable periods across {len(target_class_ids)} class section(s).",
                "saved_count": len(created),
                "class_section_ids": sorted(target_class_ids),
            },
            status=status.HTTP_201_CREATED,
        )