
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework import status

from Users.permission import IsTeacher
from Users.tasks import dispatch_email

from django.shortcuts import get_object_or_404
from django.db.models import Q
from django.utils import timezone

from rest_framework.views import APIView
from rest_framework.parsers import MultiPartParser, FormParser

from Management.models import Timetable
from Student.models import StudentProfile

from .models import (
    Assignment,
    Test,
    TestMarks,
    StudyMaterial
)

from Management.serializers import (
    TimetableSerializer,
    SubjectSerializer,
    StudentSummarySerializer,
)

from .serializers import (
    AssignmentSerializer,
    TestMarksSerializer,
    StudyMaterialSerializer
)

from Users.views import UserProfileView

# -------------------------------------------------------------------------------
#                         1. Logged-in Teacher Profile
# -------------------------------------------------------------------------------

class TeacherProfileView(UserProfileView):
    permission_classes = [IsAuthenticated, IsTeacher]
    
# -------------------------------------------------------------------------------
#                         2. Assignment Listed by Teacher 
# -------------------------------------------------------------------------------

class AssignmentListView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]

    def get(self, request):
        teacher = request.user.teacher_profile

        assignments = Assignment.objects.filter(
            teacher=teacher
        ).select_related("subject", "class_section").prefetch_related("submissions").order_by("-id")

        results = []
        for a in assignments:
            results.append({
                "id": a.id,
                "title": a.title,
                "description": a.description,
                "due_date": a.due_date,
                "created_at": a.created_at,
                "subject_id": a.subject_id,
                "subject_name": a.subject.name,
                "class_section_id": a.class_section_id,
                "class_section_name": str(a.class_section) if a.class_section else "General",
                "submission_count": a.submissions.count(),
            })

        return Response(
            {
                "count": len(results),
                "assignments": results
            },
            status=status.HTTP_200_OK
        )

    def post(self, request):
        return AssignmentCreateView().post(request)

# -------------------------------------------------------------------------------
#                         3. Assignment Creation by Teacher 
# -------------------------------------------------------------------------------

class AssignmentCreateView(APIView):

    permission_classes = [IsAuthenticated, IsTeacher]

    def post(self, request):
        serializer = AssignmentSerializer(
            data=request.data,
            context={"request": request}
        )

        if serializer.is_valid():
            assignment = serializer.save(
                teacher=request.user.teacher_profile
            )

            if assignment.class_section_id:
                student_emails = list(
                    StudentProfile.objects.filter(
                        class_section_id=assignment.class_section_id,
                        is_active=True,
                        user__is_active=True,
                    )
                    .exclude(user__email="")
                    .values_list("user__email", flat=True)
                )
                if student_emails:
                    due_str = assignment.due_date.strftime("%Y-%m-%d %H:%M UTC") if assignment.due_date else "See portal"
                    dispatch_email(
                        subject=f"New Assignment Posted: {assignment.title}",
                        body_lines=[
                            f"A new assignment '{assignment.title}' for {assignment.subject.name} has been uploaded by your teacher.",
                            f"Class Section: {assignment.class_section}",
                            f"Due Date: {due_str}",
                        ],
                        recipient_list=student_emails,
                        badge="New Assignment",
                    )

            return Response(
                {
                    "message": "Assignment created successfully",
                    "id": assignment.id,
                    "assignment_id": assignment.id,
                    "title": assignment.title,
                    "subject": assignment.subject.name,
                    "class_section": str(assignment.class_section) if assignment.class_section else "General",
                },
                status=status.HTTP_201_CREATED
            )

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

# -------------------------------------------------------------------------------
#                         4. Assignment Detail,Update and Delete by Teacher 
# -------------------------------------------------------------------------------
    
class AssignmentDetailView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]

    def get_object(self, request, pk):
        return get_object_or_404(
            Assignment,
            pk=pk,
            teacher=request.user.teacher_profile
        )

    def patch(self, request, pk):
        assignment = self.get_object(request, pk)

        serializer = AssignmentSerializer(
            assignment,
            data=request.data,
            partial=True,
            context={"request": request}
        )

        serializer.is_valid(raise_exception=True)
        serializer.save()

        return Response(
            {
                "message": "Assignment updated successfully",
                "assignment": serializer.data
            },
            status=status.HTTP_200_OK
        )

    def delete(self, request, pk):
        assignment = self.get_object(request, pk)
        if assignment.submissions.exists():
            return Response(
                {"detail": "Cannot delete an assignment that already has student submissions."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        assignment.delete()

        return Response(
            {"message": "Assignment deleted successfully"},
            status=status.HTTP_204_NO_CONTENT
        )


class AssignmentSubmissionsView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]

    def get(self, request, pk):
        assignment = get_object_or_404(
            Assignment,
            pk=pk,
            teacher=request.user.teacher_profile
        )

        submissions = assignment.submissions.select_related("student__user", "student__class_section", "graded_by__user").all()
        results = []
        for s in submissions:
            file_url = None
            if s.file:
                try:
                    file_url = request.build_absolute_uri(s.file.url)
                except Exception:
                    file_url = str(s.file)
            results.append({
                "id": s.id,
                "student_id": s.student.id,
                "student_name": s.student.user.get_full_name() or s.student.user.username,
                "admission_number": s.student.admission_number,
                "class_section": str(s.student.class_section),
                "file": file_url,
                "notes": s.notes,
                "marks_obtained": str(s.marks_obtained) if s.marks_obtained is not None else None,
                "max_marks": s.max_marks or assignment.max_marks or 100,
                "remarks": s.remarks or "",
                "graded_at": s.graded_at,
                "graded_by": (s.graded_by.user.get_full_name() or s.graded_by.user.username) if (s.graded_by and s.graded_by.user) else None,
                "submitted_at": s.submitted_at,
            })

        return Response({
            "assignment_id": assignment.id,
            "title": assignment.title,
            "subject": assignment.subject.name,
            "class_section": str(assignment.class_section) if assignment.class_section else "General",
            "due_date": assignment.due_date,
            "max_marks": assignment.max_marks or 100,
            "count": len(results),
            "submissions": results,
        })

    def post(self, request, pk):
        assignment = get_object_or_404(
            Assignment,
            pk=pk,
            teacher=request.user.teacher_profile
        )
        teacher = request.user.teacher_profile
        from django.utils import timezone
        now = timezone.now()

        # Check for bulk grading: request.data.get("grades") or "marks"
        grades = request.data.get("grades") or request.data.get("marks")
        if grades and isinstance(grades, list):
            saved = 0
            for item in grades:
                sub_id = item.get("submission_id") or item.get("id")
                student_id = item.get("student_id") or item.get("student")
                marks_val = item.get("marks_obtained")
                remarks_val = item.get("remarks", "")

                sub = None
                if sub_id:
                    sub = assignment.submissions.filter(pk=sub_id).first()
                elif student_id:
                    sub = assignment.submissions.filter(student_id=student_id).first()
                    if not sub:
                        from Student.models import AssignmentSubmission
                        sub = AssignmentSubmission.objects.create(
                            assignment=assignment,
                            student_id=student_id,
                            notes="Graded directly by teacher",
                            max_marks=assignment.max_marks or 100,
                        )

                if sub and marks_val is not None and str(marks_val).strip() != "":
                    try:
                        sub.marks_obtained = float(marks_val)
                        sub.remarks = remarks_val
                        sub.graded_at = now
                        sub.graded_by = teacher
                        sub.save()
                        saved += 1
                    except (ValueError, TypeError):
                        pass

            return Response({
                "message": f"Successfully graded {saved} assignment submissions.",
                "assignment_id": assignment.id,
            }, status=status.HTTP_200_OK)

        # Single submission grading
        submission_id = request.data.get("submission_id") or request.data.get("id")
        student_id = request.data.get("student_id") or request.data.get("student")
        marks_obtained = request.data.get("marks_obtained")
        remarks = request.data.get("remarks", "")

        if marks_obtained is None or str(marks_obtained).strip() == "":
            return Response({"marks_obtained": ["This field is required."]}, status=status.HTTP_400_BAD_REQUEST)

        try:
            marks_val = float(marks_obtained)
        except (ValueError, TypeError):
            return Response({"marks_obtained": ["Enter a valid numeric score."]}, status=status.HTTP_400_BAD_REQUEST)

        max_m = float(assignment.max_marks or 100)
        if marks_val < 0 or marks_val > max_m:
            return Response(
                {"marks_obtained": [f"Marks must be between 0 and {int(max_m) if max_m.is_integer() else max_m}."]},
                status=status.HTTP_400_BAD_REQUEST,
            )

        sub = None
        if submission_id:
            sub = get_object_or_404(assignment.submissions, pk=submission_id)
        elif student_id:
            sub = assignment.submissions.filter(student_id=student_id).first()
            if not sub:
                from Student.models import AssignmentSubmission
                sub = AssignmentSubmission.objects.create(
                    assignment=assignment,
                    student_id=student_id,
                    notes="Graded directly by teacher",
                    max_marks=assignment.max_marks or 100,
                )
        else:
            return Response({"detail": "submission_id or student_id is required."}, status=status.HTTP_400_BAD_REQUEST)

        sub.marks_obtained = marks_val
        sub.remarks = remarks
        sub.graded_at = now
        sub.graded_by = teacher
        sub.save()

        return Response({
            "message": "Assignment graded successfully!",
            "submission_id": sub.id,
            "student_id": sub.student_id,
            "marks_obtained": str(sub.marks_obtained),
            "remarks": sub.remarks,
        }, status=status.HTTP_200_OK)


class AssignmentGradeView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]

    def post(self, request):
        teacher = request.user.teacher_profile
        assignment_id = request.data.get("assignment") or request.data.get("assignment_id")
        submission_id = request.data.get("submission_id")
        student_id = request.data.get("student") or request.data.get("student_id")
        marks_obtained = request.data.get("marks_obtained")
        remarks = request.data.get("remarks", "")

        if not assignment_id and not submission_id:
            return Response({"detail": "assignment_id or submission_id is required."}, status=status.HTTP_400_BAD_REQUEST)

        from Student.models import AssignmentSubmission
        from django.utils import timezone
        now = timezone.now()

        sub = None
        if submission_id:
            sub = get_object_or_404(AssignmentSubmission, pk=submission_id)
            if sub.assignment.teacher != teacher:
                raise PermissionDenied("You can only grade submissions for your assignments.")
        elif assignment_id:
            assignment = get_object_or_404(Assignment, pk=assignment_id, teacher=teacher)
            if not student_id:
                return Response({"student_id": ["This field is required."]}, status=status.HTTP_400_BAD_REQUEST)
            sub = AssignmentSubmission.objects.filter(assignment=assignment, student_id=student_id).first()
            if not sub:
                sub = AssignmentSubmission.objects.create(
                    assignment=assignment,
                    student_id=student_id,
                    notes="Graded directly by teacher",
                    max_marks=assignment.max_marks or 100,
                )

        if marks_obtained is not None and str(marks_obtained).strip() != "":
            try:
                val = float(marks_obtained)
            except (ValueError, TypeError):
                return Response({"marks_obtained": ["Enter a valid numeric score."]}, status=status.HTTP_400_BAD_REQUEST)
            max_m = float(sub.max_marks or getattr(sub.assignment, "max_marks", 100) or 100)
            if val < 0 or val > max_m:
                return Response(
                    {"marks_obtained": [f"Marks must be between 0 and {int(max_m) if max_m.is_integer() else max_m}."]},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            sub.marks_obtained = val
        sub.remarks = remarks
        sub.graded_at = now
        sub.graded_by = teacher
        sub.save()

        return Response({
            "message": "Assignment graded successfully!",
            "submission_id": sub.id,
            "student_id": sub.student_id,
            "assignment_id": sub.assignment_id,
            "marks_obtained": str(sub.marks_obtained),
            "remarks": sub.remarks,
        }, status=status.HTTP_200_OK)


# -------------------------------------------------------------------------------
#                         5. Tests Management by Teacher 
# -------------------------------------------------------------------------------

class TeacherTestListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]

    def get(self, request):
        teacher = request.user.teacher_profile
        from Management.models import TeacherClassSubject
        
        # Tests relevant to this teacher
        teacher_subject_ids = list(teacher.assigned_subjects.values_list("id", flat=True))
        allocated_class_ids = list(TeacherClassSubject.objects.filter(teacher=teacher).values_list("class_section_id", flat=True))
        if hasattr(teacher, "class_section"):
            allocated_class_ids.extend(list(teacher.class_section.values_list("id", flat=True)))

        tests = Test.objects.filter(
            Q(subject_id__in=teacher_subject_ids) |
            Q(class_section_id__in=allocated_class_ids) |
            Q(marks__teacher=teacher)
        ).select_related("class_section", "subject").distinct().order_by("-test_date", "-id")

        class_section_id = request.query_params.get("class_section")
        if class_section_id:
            tests = tests.filter(class_section_id=class_section_id)

        data = []
        for t in tests:
            data.append({
                "id": t.id,
                "name": t.name,
                "class_section_id": t.class_section.id,
                "class_section_name": str(t.class_section),
                "subject_id": t.subject.id,
                "subject_name": t.subject.name,
                "total_marks": t.total_marks,
                "test_date": t.test_date,
                "marks_count": t.marks.count(),
            })

        return Response(data)

    def post(self, request):
        teacher = request.user.teacher_profile
        name = request.data.get("name") or request.data.get("title")
        class_section_id = request.data.get("class_section") or request.data.get("class_section_id")
        subject_id = request.data.get("subject") or request.data.get("subject_id")
        total_marks = request.data.get("total_marks") or request.data.get("max_marks")
        test_date = request.data.get("test_date") or request.data.get("date")

        if not all([name, class_section_id, subject_id, total_marks, test_date]):
            return Response(
                {"detail": "Please provide name, class_section, subject, total_marks, and test_date."},
                status=status.HTTP_400_BAD_REQUEST
            )

        test = Test.objects.create(
            name=str(name).strip(),
            class_section_id=class_section_id,
            subject_id=subject_id,
            total_marks=int(total_marks),
            test_date=test_date,
        )

        return Response({
            "message": "Test created successfully",
            "id": test.id,
            "test_id": test.id,
            "name": test.name,
            "class_section_name": str(test.class_section),
            "subject_name": test.subject.name,
            "total_marks": test.total_marks,
            "test_date": test.test_date,
        }, status=status.HTTP_201_CREATED)


# -------------------------------------------------------------------------------
#                         6. Marks Provide by Teacher to Student 
# -------------------------------------------------------------------------------

class TestMarksCreateView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]

    def post(self, request):
        teacher = request.user.teacher_profile
        from decimal import Decimal
        from Examinations.models import Test as ExamTest, TestAttempt as ExamTestAttempt

        test_param = request.data.get("test") or request.data.get("test_id")
        student_id = request.data.get("student") or request.data.get("student_id")
        marks_obtained = request.data.get("marks_obtained")
        remarks = request.data.get("remarks", "")

        is_exam = False
        exam_id = None
        if test_param is not None:
            if str(test_param).startswith("exam_"):
                is_exam = True
                exam_id = str(test_param).replace("exam_", "")
            elif not Test.objects.filter(pk=test_param).exists() and ExamTest.objects.filter(pk=test_param).exists():
                is_exam = True
                exam_id = test_param

        # Handle Examination grading
        if is_exam and student_id and marks_obtained is not None and str(marks_obtained).strip() != "":
            exam_test = get_object_or_404(ExamTest, pk=exam_id)
            try:
                val = Decimal(str(marks_obtained))
            except Exception:
                return Response({"marks_obtained": ["Enter valid numeric marks."]}, status=status.HTTP_400_BAD_REQUEST)
            if val < 0 or val > exam_test.total_marks:
                return Response(
                    {"marks_obtained": [f"Marks must be between 0 and {exam_test.total_marks}"]},
                    status=status.HTTP_400_BAD_REQUEST
                )
            pct_val = round((val / Decimal(str(exam_test.total_marks))) * 100, 2) if exam_test.total_marks and exam_test.total_marks > 0 else Decimal("0.00")
            attempt = ExamTestAttempt.objects.filter(test=exam_test, student_id=student_id).first()
            if not attempt:
                attempt = ExamTestAttempt.objects.create(
                    test=exam_test,
                    student_id=student_id,
                    status="EVALUATED",
                    deadline=timezone.now(),
                    submitted_at=timezone.now(),
                    total_marks_obtained=val,
                    percentage=pct_val,
                    passed=val >= Decimal(str(exam_test.passing_marks)),
                    overall_feedback=remarks,
                    evaluation_status="COMPLETED",
                    evaluated_by=teacher,
                    evaluated_at=timezone.now(),
                )
            else:
                attempt.total_marks_obtained = val
                attempt.percentage = pct_val
                attempt.passed = val >= Decimal(str(exam_test.passing_marks))
                attempt.overall_feedback = remarks
                attempt.status = "EVALUATED"
                attempt.evaluation_status = "COMPLETED"
                attempt.evaluated_by = teacher
                attempt.evaluated_at = timezone.now()
                attempt.save()

            return Response({
                "message": "Examination marks saved successfully",
                "marks_id": attempt.id,
                "attempt_id": attempt.id,
                "student_id": attempt.student_id,
                "test_id": f"exam_{exam_test.id}",
                "marks_obtained": str(attempt.total_marks_obtained),
            }, status=status.HTTP_200_OK)

        # Bulk marks support for legacy classroom tests
        marks_data = request.data.get("marks")
        test_id = request.data.get("test")
        if marks_data and isinstance(marks_data, list) and test_id:
            test = get_object_or_404(Test, pk=test_id)
            saved_count = 0
            for item in marks_data:
                student_id = item.get("student_id") or item.get("student")
                marks_obtained = item.get("marks_obtained")
                remarks = item.get("remarks", "")
                if student_id and marks_obtained is not None and str(marks_obtained).strip() != "":
                    try:
                        val = float(marks_obtained)
                        if val < 0 or val > test.total_marks:
                            continue
                        TestMarks.objects.update_or_create(
                            student_id=student_id,
                            test=test,
                            defaults={
                                "teacher": teacher,
                                "marks_obtained": val,
                                "remarks": remarks,
                            }
                        )
                        saved_count += 1
                    except (ValueError, TypeError):
                        pass

            return Response(
                {"message": f"Successfully updated marks for {saved_count} students."},
                status=status.HTTP_200_OK
            )

        # Single mark creation for legacy classroom tests
        serializer = TestMarksSerializer(
            data=request.data,
            context={"request": request}
        )

        if serializer.is_valid():
            marks = serializer.save(
                teacher=teacher
            )

            return Response(
                {
                    "message": "Marks added successfully",
                    "marks_id": marks.id,
                    "student_id": marks.student.id,
                    "test_id": marks.test.id,
                    "marks_obtained": marks.marks_obtained
                },
                status=status.HTTP_201_CREATED
            )

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )

    def patch(self, request, pk):
        marks = get_object_or_404(
            TestMarks,
            pk=pk,
            teacher=request.user.teacher_profile
        )

        serializer = TestMarksSerializer(
            marks,
            data=request.data,
            partial=True,
            context={"request": request}
        )

        serializer.is_valid(raise_exception=True)
        serializer.save()

        return Response(
            {
                "message": "Student marks updated successfully",
                "marks_id": marks.id,
                "student_id": marks.student_id,
                "test_id": marks.test_id,
                "marks_obtained": marks.marks_obtained
            },
            status=status.HTTP_200_OK
        )


# -------------------------------------------------------------------------------
#                         7. Marks Seen by Teacher of Student 
# -------------------------------------------------------------------------------

class StudentMarksListView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]

    def get(self, request):
        teacher = getattr(request.user, "teacher_profile", None)
        is_leadership = request.user.role in ["PRINCIPAL", "MANAGEMENT"]

        student_name = request.query_params.get("student_name", "").strip()
        test_id = request.query_params.get("test_id")
        class_section_id = request.query_params.get("class_section") or request.query_params.get("class_section_id")

        from Management.models import ClassSection, TeacherClassSubject
        from Examinations.models import Test as ExamTest, TestAttempt as ExamTestAttempt

        # Find classes relevant to this teacher (or all classes for Principal / Management oversight)
        if teacher:
            class_ids = set(TeacherClassSubject.objects.filter(teacher=teacher).values_list("class_section_id", flat=True))
            if hasattr(teacher, "class_section"):
                class_ids.update(teacher.class_section.values_list("id", flat=True))
        else:
            class_ids = set(ClassSection.objects.values_list("id", flat=True)) if is_leadership else set()

        tests = Test.objects.all().select_related("class_section", "subject")
        if test_id and not str(test_id).startswith("exam_"):
            tests = tests.filter(pk=test_id)
        elif test_id and str(test_id).startswith("exam_"):
            tests = Test.objects.none()
        elif class_section_id:
            tests = tests.filter(class_section_id=class_section_id)
        elif not is_leadership and class_ids:
            tests = tests.filter(class_section_id__in=class_ids)

        # Query Online Examination tests (avoid leaking exam tests on legacy integer test_id queries)
        exam_tests = ExamTest.objects.all().select_related("class_section", "subject")
        if test_id and str(test_id).startswith("exam_"):
            raw_eid = str(test_id).replace("exam_", "")
            exam_tests = exam_tests.filter(pk=raw_eid)
        elif test_id:
            exam_tests = ExamTest.objects.none()
        elif class_section_id:
            exam_tests = exam_tests.filter(class_section_id=class_section_id)
        elif teacher and not is_leadership:
            exam_tests = exam_tests.filter(Q(teacher=teacher) | Q(class_section_id__in=class_ids) | Q(class_section__class_teacher=teacher))

        # Get relevant students from tests, exam_tests, assignments, and assigned classes
        target_classes = set(tests.values_list("class_section_id", flat=True))
        target_classes.update(exam_tests.values_list("class_section_id", flat=True))

        if teacher:
            teacher_assignments = Assignment.objects.filter(
                teacher=teacher
            ).select_related("subject", "class_section")
        else:
            teacher_assignments = Assignment.objects.all().select_related("subject", "class_section") if is_leadership else Assignment.objects.none()

        if class_section_id:
            teacher_assignments = teacher_assignments.filter(class_section_id=class_section_id)
        elif class_ids and not is_leadership:
            teacher_assignments = teacher_assignments.filter(Q(class_section_id__in=class_ids) | Q(class_section__isnull=True))

        target_classes.update(teacher_assignments.exclude(class_section__isnull=True).values_list("class_section_id", flat=True))
        if not target_classes and class_ids:
            target_classes = class_ids

        students = StudentProfile.objects.filter(
            class_section_id__in=target_classes
        ).select_related("user", "class_section").distinct()

        if student_name:
            students = students.filter(
                Q(user__first_name__icontains=student_name)
                | Q(user__last_name__icontains=student_name)
                | Q(user__username__icontains=student_name)
            )

        from Student.models import AssignmentSubmission

        results = []
        for student in students:
            marks_list = []
            for test in tests.filter(class_section=student.class_section):
                mark = TestMarks.objects.filter(
                    student=student,
                    test=test
                ).first()

                has_mark = mark and (mark.marks_obtained is not None)
                marks_list.append({
                    "test_id": test.id,
                    "test_name": test.name,
                    "subject": test.subject.name,
                    "total_marks": test.total_marks,
                    "marks_obtained": str(mark.marks_obtained) if has_mark else None,
                    "remarks": mark.remarks if mark else "",
                    "marks_id": mark.id if mark else None,
                    "status": "EVALUATED" if has_mark else "NOT_STARTED",
                    "is_submitted": bool(has_mark),
                    "is_examination": False,
                })

            # Online Examination tests and attempts for student
            for etest in exam_tests.filter(class_section=student.class_section):
                att = ExamTestAttempt.objects.filter(student=student, test=etest).first()
                has_marks = att and (att.total_marks_obtained is not None) and (att.status in ["SUBMITTED", "EVALUATED", "TIMED_OUT"])
                is_sub = bool(att and att.status in ["SUBMITTED", "EVALUATED", "TIMED_OUT"])
                marks_list.append({
                    "test_id": f"exam_{etest.id}",
                    "raw_test_id": etest.id,
                    "test_name": etest.title,
                    "subject": etest.subject.name,
                    "total_marks": etest.total_marks,
                    "marks_obtained": str(att.total_marks_obtained) if has_marks else None,
                    "remarks": (att.overall_feedback or "") if att else "",
                    "marks_id": att.id if att else None,
                    "attempt_id": att.id if att else None,
                    "status": att.status if att else "NOT_STARTED",
                    "is_submitted": is_sub,
                    "evaluation_status": att.evaluation_status if att else "PENDING",
                    "is_examination": True,
                })

            assignments_list = []
            for assign in teacher_assignments.filter(Q(class_section=student.class_section) | Q(class_section__isnull=True)):
                sub = AssignmentSubmission.objects.filter(assignment=assign, student=student).first()
                sub_file = None
                if sub and sub.file:
                    try:
                        sub_file = request.build_absolute_uri(sub.file.url)
                    except Exception:
                        sub_file = str(sub.file)

                assignments_list.append({
                    "assignment_id": assign.id,
                    "assignment_title": assign.title,
                    "subject": assign.subject.name,
                    "max_marks": (sub.max_marks if sub else getattr(assign, "max_marks", 100)) or 100,
                    "marks_obtained": str(sub.marks_obtained) if (sub and sub.marks_obtained is not None) else None,
                    "remarks": sub.remarks if sub else "",
                    "submission_id": sub.id if sub else None,
                    "status": "GRADED" if (sub and sub.marks_obtained is not None) else ("SUBMITTED" if sub else "PENDING"),
                    "file": sub_file,
                    "notes": sub.notes if sub else "",
                    "submitted_at": sub.submitted_at if sub else None,
                })

            total_obtained = 0.0
            total_possible = 0.0
            graded_count = 0
            for m in marks_list:
                if m["marks_obtained"] is not None:
                    try:
                        total_obtained += float(m["marks_obtained"])
                        total_possible += float(m["total_marks"])
                        graded_count += 1
                    except (ValueError, TypeError):
                        pass
            for a in assignments_list:
                if a["marks_obtained"] is not None:
                    try:
                        total_obtained += float(a["marks_obtained"])
                        total_possible += float(a["max_marks"])
                        graded_count += 1
                    except (ValueError, TypeError):
                        pass

            overall_pct = round((total_obtained / total_possible) * 100, 1) if total_possible > 0 else None

            results.append({
                "student_id": student.id,
                "student_name": student.user.get_full_name() or student.user.username,
                "admission_number": student.admission_number,
                "class_section": str(student.class_section),
                "class_section_id": student.class_section_id,
                "marks": marks_list,
                "assignments": assignments_list,
                "overall_percentage": overall_pct,
                "graded_count": graded_count,
            })

        return Response(
            {
                "count": len(results),
                "results": results
            },
            status=status.HTTP_200_OK
        )


# -------------------------------------------------------------------------------
#                         8. Teacher Classes & Timetable 
# -------------------------------------------------------------------------------

class TeacherClassesView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]

    def get(self, request):
        teacher = request.user.teacher_profile
        from Management.models import ClassSection, TeacherClassSubject

        class_ids = set(TeacherClassSubject.objects.filter(teacher=teacher).values_list("class_section_id", flat=True))
        if hasattr(teacher, "assigned_classes"):
            class_ids.update(teacher.assigned_classes.values_list("id", flat=True))
        if hasattr(teacher, "class_section"):
            class_ids.update(teacher.class_section.values_list("id", flat=True))
        class_ids.update(Timetable.objects.filter(teacher=teacher).values_list("class_section_id", flat=True))

        if class_ids:
            classes = ClassSection.objects.filter(id__in=class_ids, is_active=True)
        else:
            classes = ClassSection.objects.filter(is_active=True)

        return Response([
            {"id": c.id, "standard": c.standard, "section": c.section, "name": str(c)}
            for c in classes
        ])


class GetTimeTableView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]

    def get(self, request):
        teacher = request.user.teacher_profile

        timetable_entries = Timetable.objects.filter(
            teacher=teacher
        ).select_related(
            "class_section",
            "subject"
        ).order_by("day", "period")

        serializer = TimetableSerializer(
            timetable_entries,
            many=True,
            context={"request": request}
        )

        return Response(
            {
                "count": timetable_entries.count(),
                "timetable": serializer.data
            },
            status=status.HTTP_200_OK
        )


class TeacherMySubjectsView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]

    def get(self, request):
        teacher = request.user.teacher_profile
        subjects = teacher.assigned_subjects.all()
        serializer = SubjectSerializer(subjects, many=True)
        return Response(serializer.data)


    
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.exceptions import PermissionDenied

from .models import StudyMaterial
from .serializers import StudyMaterialSerializer


class StudyMaterialListCreateAPIView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def get_queryset(self):
        user = self.request.user
        role = getattr(user, "role", None)

        queryset = StudyMaterial.objects.select_related(
            "teacher__user",
            "class_section",
            "subject",
        )

        if role == "TEACHER":
            try:
                return queryset.filter(teacher=user.teacher_profile)
            except AttributeError:
                return StudyMaterial.objects.none()

        if role == "STUDENT":
            try:
                return queryset.filter(
                    class_section=user.student_profile.class_section
                )
            except AttributeError:
                return StudyMaterial.objects.none()

        if role in ("MANAGEMENT", "PRINCIPAL"):
            return queryset

        return StudyMaterial.objects.none()

    def get(self, request):
        materials = self.get_queryset()
        serializer = StudyMaterialSerializer(
            materials, many=True, context={"request": request}
        )
        return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request):
        if request.user.role != "TEACHER":
            raise PermissionDenied(
                "Only teachers can upload study materials."
            )

        try:
            teacher = request.user.teacher_profile
        except AttributeError:
            raise PermissionDenied("Teacher profile not found.")

        serializer = StudyMaterialSerializer(
            data=request.data,
            context={"request": request},
        )

        if serializer.is_valid():
            class_section = serializer.validated_data["class_section"]
            subject = serializer.validated_data["subject"]

            # Adjust this relationship to match your Assignment model.
            if not teacher.assignments.filter(
                class_section=class_section,
                subject=subject,
            ).exists():
                raise PermissionDenied(
                    "You are not assigned to this class and subject."
                )

            material = serializer.save(teacher=teacher)

            return Response(
                StudyMaterialSerializer(
                    material, context={"request": request}
                ).data,
                status=status.HTTP_201_CREATED,
            )

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST,
        )


class StudyMaterialDetailAPIView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def get_object(self, request, pk):
        user = request.user
        role = getattr(user, "role", None)

        queryset = StudyMaterial.objects.select_related(
            "teacher__user",
            "class_section",
            "subject",
        )

        if role == "TEACHER":
            try:
                queryset = queryset.filter(
                    teacher=user.teacher_profile
                )
            except AttributeError:
                queryset = queryset.none()

        elif role == "STUDENT":
            try:
                queryset = queryset.filter(
                    class_section=user.student_profile.class_section
                )
            except AttributeError:
                queryset = queryset.none()

        elif role not in ("MANAGEMENT", "PRINCIPAL"):
            queryset = queryset.none()
            
        return get_object_or_404(queryset, pk=pk)

    def get(self, request, pk):
        material = self.get_object(request, pk)

        serializer = StudyMaterialSerializer(
            material, context={"request": request}
        )
        return Response(serializer.data, status=status.HTTP_200_OK)

    def patch(self, request, pk):
        if request.user.role != "TEACHER":
            raise PermissionDenied(
                "Only teachers can edit study materials."
            )

        material = self.get_object(request, pk)

        serializer = StudyMaterialSerializer(
            material,
            data=request.data,
            partial=True,
            context={"request": request},
        )

        if serializer.is_valid():
            # Keep the original teacher; never accept a teacher change.
            serializer.save(teacher=request.user.teacher_profile)

            return Response(
                serializer.data,
                status=status.HTTP_200_OK,
            )

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST,
        )

    def delete(self, request, pk):
        if request.user.role != "TEACHER":
            raise PermissionDenied(
                "Only teachers can delete study materials."
            )

        material = self.get_object(request, pk)
        material.delete()

        return Response(status=status.HTTP_204_NO_CONTENT)


# -------------------------------------------------------------------------------
#                         10. Teacher Student List
# -------------------------------------------------------------------------------

class TeacherStudentListView(APIView):
    """
    Allows teachers (and management/principal) to view the list of students.
    Supports filtering by class_section and is_active.
    """
    permission_classes = [IsAuthenticated, IsTeacher]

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









