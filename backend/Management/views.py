
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.permissions import AllowAny         # After testing remove this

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
    - Teacher (registered by Management Staff)
    - Librarian (registered by Management Staff)
    - Management Staff (registered by Head Management)
    - Head Management (registered exclusively by Principal)
    """
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = StaffRegisterSerializer(
            data=request.data,
            context={"request": request}
        )

        if serializer.is_valid():
            result = serializer.save()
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
            return [AllowAny()]
        return [IsAuthenticated()]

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

            return Response(
                serializer.data,
                status=status.HTTP_201_CREATED
            )

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )


class ClassSectionDetailView(APIView):

    permission_classes = [IsAuthenticated]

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

        class_section.delete()

        return Response(
            {"detail": "Class section deleted successfully."},
            status=status.HTTP_204_NO_CONTENT
        )


class DeactivateClassSectionView(APIView):
    permission_classes = [IsAuthenticated]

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
            return [AllowAny()]
        return [IsAuthenticated()]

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

            return Response(
                serializer.data,
                status=status.HTTP_201_CREATED
            )

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )


class SubjectDetailView(APIView):

    permission_classes = [IsAuthenticated]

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

        subject.delete()

        return Response(
            {"detail": "Subject deleted successfully."},
            status=status.HTTP_204_NO_CONTENT
        )


class TeacherClassSubjectListCreateView(APIView):

    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsAuthenticated()]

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

        return Response(
            serializer.data,
            status=status.HTTP_201_CREATED
        )


class TeacherClassSubjectDetailView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request, pk):

        assignment = self.get_object_or_404(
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

        return Response(
            {"detail": "Teacher subject assignment deleted successfully."},
            status=status.HTTP_204_NO_CONTENT
        )


class TimetableListCreateView(APIView):

    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsAuthenticated()]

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

        return Response(
            serializer.data,
            status=status.HTTP_201_CREATED
        )


class TimetableDetailView(APIView):

    permission_classes = [IsAuthenticated]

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

        return Response(serializer.data)

    def delete(self, request, pk):

        timetable = get_object_or_404(
            Timetable,
            pk=pk
        )

        timetable.delete()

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
            created_by=request.user
        )

        return Response(
            serializer.data,
            status=status.HTTP_201_CREATED
        )


class NoticeDetailView(APIView):

    permission_classes = [IsAuthenticated]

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

        return Response(serializer.data)

    def delete(self, request, pk):

        notice = get_object_or_404(
            Notice,
            pk=pk
        )

        notice.delete()

        return Response(
            {
                "detail": "Notice deleted successfully."
            },
            status=status.HTTP_204_NO_CONTENT
        )


class TeacherListView(APIView):

    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsAuthenticated()]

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

    permission_classes = [IsAuthenticated]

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
    permission_classes = [IsAuthenticated]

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
    permission_classes = [IsAuthenticated]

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
    permission_classes = [IsAuthenticated]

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
    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsAuthenticated()]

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
    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsAuthenticated()]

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
    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsAuthenticated()]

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
    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsAuthenticated()]

    def get(self, request):
        total_students = StudentProfile.objects.count()
        total_teachers = TeacherProfile.objects.count()
        total_librarians = LibrarianProfile.objects.count()
        total_classes = ClassSection.objects.count()
        total_subjects = Subject.objects.count()
        total_allocations = TeacherClassSubject.objects.count()

        return Response({
            "total_students": total_students,
            "total_teachers": total_teachers,
            "total_librarians": total_librarians,
            "total_classes": total_classes,
            "total_subjects": total_subjects,
            "total_allocations": total_allocations,
        })