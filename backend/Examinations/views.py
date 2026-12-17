import csv
from decimal import Decimal
from datetime import datetime, timedelta

from django.db import models, transaction
from django.db.models import Avg, Max, Min, Count, Q
from django.http import Http404, HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from Management.models import ClassSection, Subject, TeacherClassSubject, Timetable
from Student.models import StudentProfile
from Teacher.models import TeacherProfile
from Users.tasks import dispatch_email

from .grading import grade_student_attempt
from .models import (
    QuestionOption,
    ReportCardRemark,
    StudentAnswer,
    Test,
    TestAttachment,
    TestAttempt,
    TestAuditLog,
    TestQuestion,
)
from .remarks_engine import (
    compute_student_academic_stats,
    generate_template_remark,
    polish_remark_with_llm,
)
from .permissions import (
    IsManagementOrPrincipalUser,
    IsStudentUser,
    IsTeacherOrManagementUser,
    IsTeacherUser,
    is_teacher_authorized_for_class_subject,
)
from .serializers import (
    QuestionOptionTeacherSerializer,
    ReportCardRemarkSerializer,
    StudentAnswerSerializer,
    StudentPublishedRemarkSerializer,
    TestQuestionReviewSerializer,
    StudentTestListSerializer,
    StudentTestTakeSerializer,
    TestAttemptDetailSerializer,
    TestAuditLogSerializer,
    TestCreateUpdateSerializer,
    TestTeacherDetailSerializer,
    TestTeacherListSerializer,
)


# ==========================================
# TEACHER TEST MANAGEMENT VIEWS
# ==========================================

class TeacherAssignmentsView(APIView):
    """
    Returns only the class sections and subjects that the authenticated
    teacher is authorized to teach, ensuring full data isolation.
    """
    permission_classes = [IsTeacherUser]

    def get(self, request):
        teacher = request.user.teacher_profile

        # Retrieve allocations via TeacherClassSubject
        allocations = TeacherClassSubject.objects.filter(
            teacher=teacher
        ).select_related("class_section", "subject")

        # Also direct ManyToMany assignments
        direct_classes = list(teacher.assigned_classes.filter(is_active=True))
        direct_subjects = list(teacher.assigned_subjects.all())

        classes_map = {}

        # 1. From TeacherClassSubject
        for alloc in allocations:
            cs = alloc.class_section
            if not cs.is_active:
                continue
            if cs.id not in classes_map:
                classes_map[cs.id] = {
                    "id": cs.id,
                    "standard": cs.standard,
                    "section": cs.section,
                    "name": str(cs),
                    "subjects": []
                }
            subj = alloc.subject
            if not any(s["id"] == subj.id for s in classes_map[cs.id]["subjects"]):
                classes_map[cs.id]["subjects"].append({
                    "id": subj.id,
                    "name": subj.name,
                    "code": subj.code,
                })

        # 2. From direct ManyToMany (cross-product if any exist)
        for cs in direct_classes:
            if cs.id not in classes_map:
                classes_map[cs.id] = {
                    "id": cs.id,
                    "standard": cs.standard,
                    "section": cs.section,
                    "name": str(cs),
                    "subjects": []
                }
            for subj in direct_subjects:
                if not any(s["id"] == subj.id for s in classes_map[cs.id]["subjects"]):
                    classes_map[cs.id]["subjects"].append({
                        "id": subj.id,
                        "name": subj.name,
                        "code": subj.code,
                    })

        return Response(list(classes_map.values()))


class TeacherTimetableView(APIView):
    """
    Returns timetable slots for the teacher to link tests to actual scheduled periods.
    """
    permission_classes = [IsTeacherUser]

    def get(self, request):
        teacher = request.user.teacher_profile
        slots = Timetable.objects.filter(
            teacher=teacher
        ).select_related("class_section", "subject").order_by("day", "period")

        data = [
            {
                "id": slot.id,
                "day": slot.day,
                "day_name": slot.get_day_display(),
                "period": slot.period,
                "class_section_id": slot.class_section_id,
                "class_section_name": str(slot.class_section),
                "subject_id": slot.subject_id,
                "subject_name": slot.subject.name,
                "subject_code": slot.subject.code,
            }
            for slot in slots
        ]
        return Response(data)


class CheckTestConflictsView(APIView):
    """
    Checks if another test is already scheduled for the same class section, date, and overlapping time.
    """
    permission_classes = [IsTeacherUser]

    def post(self, request):
        class_id = request.data.get("class_section")
        test_date = request.data.get("test_date")
        start_time = request.data.get("start_time")
        end_time = request.data.get("end_time")
        exclude_test_id = request.data.get("test_id")

        if not (class_id and test_date and start_time and end_time):
            return Response({"conflicts": [], "has_conflict": False})

        conflicts_qs = Test.objects.filter(
            class_section_id=class_id,
            test_date=test_date,
            status__in=["SCHEDULED", "PUBLISHED", "ONGOING"],
            start_time__lt=end_time,
            end_time__gt=start_time,
        )

        if exclude_test_id:
            conflicts_qs = conflicts_qs.exclude(id=exclude_test_id)

        conflicts = [
            {
                "id": t.id,
                "title": t.title,
                "subject": t.subject.name,
                "start_time": str(t.start_time),
                "end_time": str(t.end_time),
                "teacher": t.teacher.user.get_full_name() or t.teacher.user.username,
            }
            for t in conflicts_qs
        ]

        return Response({
            "has_conflict": len(conflicts) > 0,
            "conflicts": conflicts
        })


class TeacherTestListCreateView(APIView):
    permission_classes = [IsTeacherUser]

    def get(self, request):
        teacher = request.user.teacher_profile
        from Management.models import TeacherClassSubject

        allocated_class_ids = set(TeacherClassSubject.objects.filter(teacher=teacher).values_list("class_section_id", flat=True))
        if hasattr(teacher, "class_section"):
            allocated_class_ids.update(teacher.class_section.values_list("id", flat=True))

        teacher_subject_ids = set(teacher.assigned_subjects.values_list("id", flat=True))

        tests = Test.objects.filter(
            Q(teacher=teacher) |
            Q(class_section_id__in=allocated_class_ids) |
            Q(class_section__class_teacher=teacher) |
            Q(subject_id__in=teacher_subject_ids)
        ).select_related(
            "class_section", "subject"
        ).prefetch_related("questions", "attempts").distinct().order_by("-created_at")

        # Filters
        class_id = request.query_params.get("class_section")
        if class_id:
            tests = tests.filter(class_section_id=class_id)

        subject_id = request.query_params.get("subject")
        if subject_id:
            tests = tests.filter(subject_id=subject_id)

        status_param = request.query_params.get("status")
        if status_param:
            tests = tests.filter(status=status_param.upper())

        search = request.query_params.get("search")
        if search:
            tests = tests.filter(Q(title__icontains=search) | Q(description__icontains=search))

        serializer = TestTeacherListSerializer(tests, many=True)
        return Response(serializer.data)

    def post(self, request):
        serializer = TestCreateUpdateSerializer(
            data=request.data,
            context={"request": request}
        )
        if serializer.is_valid():
            test = serializer.save()
            return Response(
                TestTeacherDetailSerializer(test).data,
                status=status.HTTP_201_CREATED
            )
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class TeacherTestDetailView(APIView):
    permission_classes = [IsTeacherUser]

    def get_object(self, pk, teacher):
        test = get_object_or_404(Test, pk=pk)
        if test.teacher != teacher:
            raise PermissionDenied("You do not have permission to view or edit this test.")
        return test

    def get(self, request, pk):
        teacher = request.user.teacher_profile
        test = self.get_object(pk, teacher)
        serializer = TestTeacherDetailSerializer(test)
        return Response(serializer.data)

    def put(self, request, pk):
        teacher = request.user.teacher_profile
        test = self.get_object(pk, teacher)

        serializer = TestCreateUpdateSerializer(
            test,
            data=request.data,
            partial=True,
            context={"request": request}
        )
        if serializer.is_valid():
            updated_test = serializer.save()
            return Response(TestTeacherDetailSerializer(updated_test).data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    def patch(self, request, pk):
        return self.put(request, pk)

    def delete(self, request, pk):
        teacher = request.user.teacher_profile
        test = self.get_object(pk, teacher)

        # Check if attempts exist
        if test.attempts.exists():
            return Response(
                {"error": "Cannot delete test because student submissions already exist. You can archive it instead."},
                status=status.HTTP_400_BAD_REQUEST
            )

        test.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class TestStatusUpdateView(APIView):
    """Publish, Schedule, or Archive a test with audit tracking."""
    permission_classes = [IsTeacherUser]

    def post(self, request, pk, action_type):
        teacher = request.user.teacher_profile
        test = get_object_or_404(Test, pk=pk, teacher=teacher)

        valid_actions = {
            "publish": "PUBLISHED",
            "schedule": "SCHEDULED",
            "archive": "ARCHIVED",
        }

        new_status = valid_actions.get(action_type.lower())
        if not new_status:
            return Response({"error": "Invalid action type."}, status=status.HTTP_400_BAD_REQUEST)

        # Pre-publish validation
        if new_status == "PUBLISHED":
            if test.questions.count() == 0:
                return Response(
                    {"error": "Cannot publish a test with zero questions. Add questions first."},
                    status=status.HTTP_400_BAD_REQUEST
                )
            if test.total_marks <= Decimal("0.00"):
                test.recalculate_total_marks()

        old_status = test.status
        test.status = new_status
        test.save(update_fields=["status"])

        # Audit log
        TestAuditLog.objects.create(
            test=test,
            action=new_status,
            performed_by=request.user,
            details={"previous_status": old_status, "new_status": new_status}
        )

        if new_status in ("PUBLISHED", "ONGOING") and test.class_section_id:
            student_emails = list(
                StudentProfile.objects.filter(
                    class_section_id=test.class_section_id,
                    is_active=True,
                    user__is_active=True,
                )
                .exclude(user__email="")
                .values_list("user__email", flat=True)
            )
            if student_emails:
                dispatch_email(
                    subject=f"Test Live & Ready: {test.title}",
                    body_lines=[
                        f"Your examination '{test.title}' ({test.subject.name}) has been published and is now open.",
                        f"Date: {test.test_date} | Window: {test.start_time} - {test.end_time}",
                        f"Duration: {test.duration_minutes or 30} minutes",
                    ],
                    recipient_list=student_emails,
                    badge="Test Notification",
                )

        return Response({
            "message": f"Test {new_status.lower()} successfully.",
            "status": test.status
        })


class TestImageUploadView(APIView):
    """Uploads an image for question or option content."""
    permission_classes = [IsTeacherUser]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        file_obj = request.FILES.get("image") or request.FILES.get("file")
        if not file_obj:
            return Response({"error": "No image provided."}, status=status.HTTP_400_BAD_REQUEST)

        # Validate file size (max 5MB)
        if file_obj.size > 5 * 1024 * 1024:
            return Response({"error": "Image file too large. Maximum size is 5MB."}, status=status.HTTP_400_BAD_REQUEST)

        test_id = request.data.get("test_id")
        test = Test.objects.filter(id=test_id).first() if test_id else None

        attachment = TestAttachment.objects.create(test=test, file=file_obj)
        image_url = request.build_absolute_uri(attachment.file.url)

        return Response({
            "url": image_url,
            "id": attachment.id,
        }, status=status.HTTP_201_CREATED)


# ==========================================
# TEACHER EVALUATION & RESULTS VIEWS
# ==========================================

class TestSubmissionsListView(APIView):
    """
    Lists all students in the test's class section, showing who has
    not started, is in progress, has submitted, or has been evaluated.
    """
    permission_classes = [IsTeacherOrManagementUser]

    def get(self, request, pk):
        teacher = getattr(request.user, "teacher_profile", None)
        test = get_object_or_404(Test, pk=pk)

        from Management.models import TeacherClassSubject
        has_perm = request.user.role in ["PRINCIPAL", "MANAGEMENT", "ADMIN"] or (
            teacher is not None
            and (
                test.teacher == teacher
                or test.class_section.class_teacher == teacher
                or TeacherClassSubject.objects.filter(teacher=teacher, class_section=test.class_section).exists()
            )
        )
        if not has_perm:
            raise PermissionDenied("You do not have permission to view submissions for this test.")

        # Auto-grade only newly submitted/timed-out attempts that have not been manually evaluated yet
        from .grading import grade_student_attempt
        for att in test.attempts.filter(
            status__in=["SUBMITTED", "TIMED_OUT"],
            evaluation_status="PENDING",
            evaluated_by__isnull=True,
        ):
            grade_student_attempt(att)

        students = StudentProfile.objects.filter(
            class_section=test.class_section,
            is_active=True
        ).select_related("user").order_by("admission_number")

        attempts_map = {
            att.student_id: att
            for att in test.attempts.select_related("student__user").all()
        }

        result = []
        for s in students:
            att = attempts_map.get(s.id)
            is_sub = bool(att and att.status in ["SUBMITTED", "EVALUATED", "TIMED_OUT"])
            result.append({
                "id": att.id if att else f"student_{s.id}",
                "attempt_id": att.id if att else None,
                "student_id": s.id,
                "admission_number": s.admission_number,
                "student_admission_number": s.admission_number,
                "student_name": s.user.get_full_name() or s.user.username,
                "username": s.user.username,
                "status": att.status if att else "NOT_STARTED",
                "is_submitted": is_sub,
                "started_at": att.started_at if att else None,
                "submitted_at": att.submitted_at if att else None,
                "total_marks_obtained": str(att.total_marks_obtained) if (is_sub and att.total_marks_obtained is not None) else "0.00",
                "percentage": str(att.percentage) if (is_sub and att.percentage is not None) else "0.00",
                "passed": att.passed if att else False,
                "evaluation_status": att.evaluation_status if att else "PENDING",
            })

        # If caller explicitly asked for object wrapper, return object; otherwise return list directly
        if request.query_params.get("format") == "object":
            return Response({
                "test_id": test.id,
                "test_title": test.title,
                "total_marks": test.total_marks,
                "passing_marks": test.passing_marks,
                "results_published": test.results_published,
                "students": result,
            })
        return Response(result)


class SubmissionDetailView(APIView):
    """Teacher, Management, or Principal view of a single student submission with answers."""
    permission_classes = [IsTeacherOrManagementUser]

    def get(self, request, pk, submission_id):
        teacher = getattr(request.user, "teacher_profile", None)
        test = get_object_or_404(Test, pk=pk)

        from Management.models import TeacherClassSubject
        has_perm = request.user.role in ["PRINCIPAL", "MANAGEMENT", "ADMIN"] or (
            teacher is not None
            and (
                test.teacher == teacher
                or test.class_section.class_teacher == teacher
                or TeacherClassSubject.objects.filter(teacher=teacher, class_section=test.class_section).exists()
            )
        )
        if not has_perm:
            raise PermissionDenied("You do not have permission to view this submission.")

        attempt = TestAttempt.objects.filter(
            Q(id=submission_id) | Q(student_id=submission_id),
            test=test
        ).first()
        if not attempt:
            raise Http404("Student submission attempt not found.")

        serializer = TestAttemptDetailSerializer(attempt)
        return Response(serializer.data)


class EvaluateSubmissionView(APIView):
    """
    Manual grading of subjective questions and awarding feedback.
    Supports draft save and finalization.
    """
    permission_classes = [IsTeacherUser]

    def post(self, request, pk, submission_id):
        return self.patch(request, pk, submission_id)

    def patch(self, request, pk, submission_id):
        teacher = request.user.teacher_profile
        test = get_object_or_404(Test, pk=pk)

        from Management.models import TeacherClassSubject
        has_perm = (
            test.teacher == teacher or
            test.class_section.class_teacher == teacher or
            TeacherClassSubject.objects.filter(teacher=teacher, class_section=test.class_section).exists() or
            request.user.role in ["PRINCIPAL", "MANAGEMENT", "ADMIN"]
        )
        if not has_perm:
            raise PermissionDenied("You do not have permission to evaluate this submission.")

        attempt = TestAttempt.objects.filter(
            Q(id=submission_id) | Q(student_id=submission_id),
            test=test
        ).first()
        if not attempt:
            raise Http404("Student submission attempt not found.")

        evaluations = request.data.get("evaluations", [])
        overall_feedback = request.data.get("overall_feedback")
        is_finalize = request.data.get("finalize", False)

        with transaction.atomic():
            for item in evaluations:
                ans_id = item.get("answer_id")
                marks_awarded = item.get("marks_awarded")
                feedback = item.get("feedback", "")

                if ans_id:
                    ans = StudentAnswer.objects.filter(id=ans_id, attempt=attempt).first()
                    if ans:
                        if marks_awarded is not None:
                            marks_dec = Decimal(str(marks_awarded))
                            # Bound by max marks of question
                            q_marks = ans.question.marks
                            ans.marks_awarded = min(q_marks, max(Decimal("0.00"), marks_dec))
                            ans.is_correct = ans.marks_awarded == q_marks
                        if feedback is not None:
                            ans.feedback = feedback
                        ans.save()

            if overall_feedback is not None:
                attempt.overall_feedback = overall_feedback

            attempt.evaluated_by = teacher
            attempt.evaluated_at = timezone.now()

            # Re-calculate totals
            attempt.calculate_results()

            if is_finalize:
                attempt.status = "EVALUATED"
                attempt.evaluation_status = "COMPLETED"
            else:
                attempt.evaluation_status = "IN_PROGRESS"

            attempt.save()

            TestAuditLog.objects.create(
                test=test,
                action="MARKS_EVALUATED",
                performed_by=request.user,
                details={
                    "attempt_id": attempt.id,
                    "student": attempt.student.user.username,
                    "marks_obtained": str(attempt.total_marks_obtained),
                    "status": attempt.evaluation_status,
                }
            )

        return Response({
            "message": "Evaluation saved successfully.",
            "attempt": TestAttemptDetailSerializer(attempt).data
        })


class ReopenSubmissionView(APIView):
    """
    Reopens a student's submission when authorized by teacher.
    Extends deadline and sets attempt status back to REOPENED.
    """
    permission_classes = [IsTeacherUser]

    def post(self, request, pk, submission_id):
        teacher = request.user.teacher_profile
        test = get_object_or_404(Test, pk=pk, teacher=teacher)
        attempt = get_object_or_404(TestAttempt, id=submission_id, test=test)

        extra_minutes = int(request.data.get("extra_minutes", 30))
        reason = request.data.get("reason", "Requested by student / authorized by teacher")

        attempt.status = "REOPENED"
        attempt.submitted_at = None
        attempt.deadline = timezone.now() + timedelta(minutes=extra_minutes)
        attempt.save(update_fields=["status", "submitted_at", "deadline"])

        TestAuditLog.objects.create(
            test=test,
            action="REOPENED",
            performed_by=request.user,
            details={
                "attempt_id": attempt.id,
                "student": attempt.student.user.username,
                "extra_minutes": extra_minutes,
                "reason": reason,
            }
        )

        return Response({
            "message": f"Submission reopened for {extra_minutes} minutes.",
            "deadline": attempt.deadline,
            "status": attempt.status,
        })


class PublishResultsView(APIView):
    """Publishes marks & scorecards so students can view their grades."""
    permission_classes = [IsTeacherUser]

    def post(self, request, pk):
        teacher = request.user.teacher_profile
        test = get_object_or_404(Test, pk=pk, teacher=teacher)

        publish_val = request.data.get("publish", True)
        test.results_published = bool(publish_val)
        test.save(update_fields=["results_published"])

        TestAuditLog.objects.create(
            test=test,
            action="RESULTS_PUBLISHED" if test.results_published else "RESULTS_UNPUBLISHED",
            performed_by=request.user,
            details={"results_published": test.results_published}
        )

        return Response({
            "message": "Results published successfully." if test.results_published else "Results unpublished.",
            "results_published": test.results_published,
        })


class ExportTestResultsCSVView(APIView):
    """Exports test results as a CSV spreadsheet."""
    permission_classes = [IsTeacherOrManagementUser]

    def get(self, request, pk):
        teacher = getattr(request.user, "teacher_profile", None)
        test = get_object_or_404(Test, pk=pk)

        from Management.models import TeacherClassSubject
        has_perm = request.user.role in ["PRINCIPAL", "MANAGEMENT", "ADMIN"] or (
            teacher is not None
            and (
                test.teacher == teacher
                or test.class_section.class_teacher == teacher
                or TeacherClassSubject.objects.filter(teacher=teacher, class_section=test.class_section).exists()
            )
        )
        if not has_perm:
            raise PermissionDenied("You do not have permission to export results for this test.")

        response = HttpResponse(content_type="text/csv")
        filename = f"Test_{test.id}_{test.title.replace(' ', '_')}_Marks.csv"
        response["Content-Disposition"] = f'attachment; filename="{filename}"'

        writer = csv.writer(response)
        writer.writerow([
            "Admission Number",
            "Student Name",
            "Class Section",
            "Subject",
            "Status",
            "Marks Obtained",
            "Maximum Marks",
            "Percentage (%)",
            "Result (Pass/Fail)",
            "Evaluation Status",
            "Overall Feedback"
        ])

        students = StudentProfile.objects.filter(
            class_section=test.class_section,
            is_active=True
        ).select_related("user").order_by("admission_number")

        attempts = {att.student_id: att for att in test.attempts.all()}

        for s in students:
            att = attempts.get(s.id)
            writer.writerow([
                s.admission_number,
                s.user.get_full_name() or s.user.username,
                str(test.class_section),
                test.subject.name,
                att.status if att else "NOT_STARTED",
                att.total_marks_obtained if att else "0.00",
                test.total_marks,
                f"{att.percentage}%" if att else "0.00%",
                "PASS" if (att and att.passed) else "FAIL",
                att.evaluation_status if att else "PENDING",
                att.overall_feedback if att else ""
            ])

        return response


# ==========================================
# STUDENT TEST-TAKING VIEWS
# ==========================================

class StudentTestsListView(APIView):
    """
    Returns tests assigned to the authenticated student's class section.
    Categorized into Upcoming, Available, In Progress, Submitted, and Evaluated.
    """
    permission_classes = [IsStudentUser]

    def get(self, request):
        student = request.user.student_profile
        now = timezone.now()
        today = now.date()

        tests = Test.objects.filter(
            class_section=student.class_section,
            status__in=["SCHEDULED", "PUBLISHED", "ONGOING", "COMPLETED"]
        ).select_related("subject", "teacher__user").prefetch_related("attempts").order_by("-test_date", "-start_time")

        serializer = StudentTestListSerializer(
            tests,
            many=True,
            context={"student": student}
        )
        return Response(serializer.data)


def _get_test_end_datetime(test):
    test_end_dt = datetime.combine(test.test_date, test.end_time)
    if timezone.is_naive(test_end_dt):
        test_end_dt = timezone.make_aware(test_end_dt, timezone.get_current_timezone())
    return test_end_dt


def _is_test_past_due(test, now=None):
    now = now or timezone.now()
    if test.status in ["COMPLETED", "ARCHIVED"]:
        return True
    return now > _get_test_end_datetime(test)


def _is_reopened_active(attempt, now=None):
    now = now or timezone.now()
    if not attempt or attempt.status != "REOPENED":
        return False
    return attempt.deadline is None or now <= attempt.deadline


class StudentTestDetailView(APIView):
    """Initial preview / instruction view for student before starting."""
    permission_classes = [IsStudentUser]

    def get(self, request, pk):
        student = request.user.student_profile
        test = get_object_or_404(Test, pk=pk, class_section=student.class_section)

        attempt = test.attempts.filter(student=student).first()
        now = timezone.now()
        is_reopened_active = _is_reopened_active(attempt, now)
        is_expired = _is_test_past_due(test, now) and not is_reopened_active

        data = {
            "id": test.id,
            "title": test.title,
            "description": test.description,
            "subject_name": test.subject.name,
            "subject_code": test.subject.code,
            "teacher_name": test.teacher.user.get_full_name(),
            "test_date": test.test_date,
            "start_time": test.start_time,
            "end_time": test.end_time,
            "duration_minutes": test.duration_minutes,
            "total_marks": test.total_marks,
            "passing_marks": test.passing_marks,
            "instructions": test.instructions,
            "questions_count": test.questions.count(),
            "attempt_status": attempt.status if attempt else "NOT_STARTED",
            "attempt_id": attempt.id if attempt else None,
            "is_expired": is_expired,
            "can_start": is_reopened_active or (test.status in ["PUBLISHED", "ONGOING"] and not is_expired),
        }
        return Response(data)


class StartOrResumeAttemptView(APIView):
    """
    Starts a new attempt or resumes an in-progress attempt.
    Calculates exact server deadline = min(test window end, now + duration).
    Blocks starting or resuming after the test's due date/end window (unless REOPENED within extended deadline).
    """
    permission_classes = [IsStudentUser]

    def post(self, request, pk):
        student = request.user.student_profile
        test = get_object_or_404(Test, pk=pk, class_section=student.class_section)

        now = timezone.now()
        test_end_dt = _get_test_end_datetime(test)
        past_due = _is_test_past_due(test, now)

        # Check existing attempt first so REOPENED attempts can bypass original due date
        attempt = test.attempts.filter(student=student).first()
        is_reopened_active = _is_reopened_active(attempt, now)

        if not is_reopened_active and (test.status not in ["PUBLISHED", "ONGOING"] or past_due):
            return Response(
                {
                    "error": "The due date and submission window for this test have passed." if past_due else "This test is not currently active.",
                    "status": "EXPIRED" if past_due else test.status,
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        test_duration = test.duration_minutes or 30
        calculated_deadline = now + timedelta(minutes=test_duration)
        safe_deadline = min(calculated_deadline, test_end_dt)

        if attempt:
            if attempt.status in ["SUBMITTED", "EVALUATED"]:
                return Response(
                    {"error": "You have already submitted this test.", "status": attempt.status},
                    status=status.HTTP_400_BAD_REQUEST
                )
            if attempt.status == "TIMED_OUT":
                return Response(
                    {"error": "Your test duration has expired.", "status": "TIMED_OUT"},
                    status=status.HTTP_400_BAD_REQUEST
                )
            elif attempt.status == "IN_PROGRESS":
                if attempt.deadline is None or attempt.deadline <= attempt.started_at:
                    attempt.deadline = safe_deadline
                    attempt.save(update_fields=["deadline"])
                elif now > attempt.deadline:
                    attempt.submitted_at = attempt.deadline or now
                    if test.auto_submit_on_expiry:
                        attempt.status = "SUBMITTED"
                        attempt.save(update_fields=["status", "submitted_at"])
                        grade_student_attempt(attempt)
                    else:
                        attempt.status = "TIMED_OUT"
                        attempt.save(update_fields=["status", "submitted_at"])
                    return Response(
                        {"error": "Your test duration has expired.", "status": attempt.status},
                        status=status.HTTP_400_BAD_REQUEST
                    )
        else:
            # Create fresh attempt
            attempt = TestAttempt.objects.create(
                test=test,
                student=student,
                status="IN_PROGRESS",
                deadline=safe_deadline
            )
            student_name = request.user.get_full_name() or request.user.username
            if request.user.email:
                dispatch_email(
                    subject=f"Test Started: {test.title}",
                    body_lines=[
                        f"Hello {student_name},",
                        f"You have started the test '{test.title}' ({test.subject.name}).",
                        f"Duration: {test_duration} minutes.",
                        f"Deadline: {safe_deadline.strftime('%Y-%m-%d %H:%M UTC')}",
                    ],
                    recipient_list=[request.user.email],
                    badge="Test Started",
                )
            teacher_email = getattr(getattr(test.teacher, "user", None), "email", "")
            if teacher_email:
                dispatch_email(
                    subject=f"Student Started Test: {test.title}",
                    body_lines=[
                        f"{student_name} has started attempting '{test.title}'.",
                    ],
                    recipient_list=[teacher_email],
                    badge="Test Activity",
                )

        serializer = StudentTestTakeSerializer(
            test,
            context={"student": student, "attempt": attempt}
        )

        # Retrieve saved student answers for resume
        saved_answers = {}
        for ans in attempt.answers.all():
            saved_answers[ans.question_id] = {
                "selected_option_ids": list(ans.selected_options.values_list("id", flat=True)),
                "text_response": ans.text_response,
                "numerical_response": str(ans.numerical_response) if ans.numerical_response is not None else None,
                "json_response": ans.json_response,
            }

        return Response({
            "test": serializer.data,
            "attempt_id": attempt.id,
            "deadline": attempt.deadline,
            "remaining_seconds": max(0, int((attempt.deadline - now).total_seconds())),
            "saved_answers": saved_answers,
        })


class CurrentAttemptView(APIView):
    """Fetches the state of the current attempt with full test questions."""
    permission_classes = [IsStudentUser]

    def get(self, request, pk):
        student = request.user.student_profile
        test = get_object_or_404(Test, pk=pk, class_section=student.class_section)
        attempt = test.attempts.filter(student=student).first()

        now = timezone.now()
        test_duration = test.duration_minutes or 30
        calculated_deadline = now + timedelta(minutes=test_duration)
        test_end_dt = _get_test_end_datetime(test)
        safe_deadline = min(calculated_deadline, test_end_dt)
        past_due = _is_test_past_due(test, now)

        # If no attempt yet, and test is active and not past due, auto-start attempt
        if not attempt and test.status in ["PUBLISHED", "ONGOING"] and not past_due:
            attempt = TestAttempt.objects.create(
                test=test,
                student=student,
                status="IN_PROGRESS",
                deadline=safe_deadline
            )
        elif not attempt:
            return Response(
                {
                    "attempt": None,
                    "is_expired": past_due,
                    "detail": "The due date and submission window for this test have passed." if past_due else "Test not yet started.",
                },
                status=status.HTTP_400_BAD_REQUEST if past_due else status.HTTP_200_OK,
            )

        # Check existing attempt for deadline checking
        if attempt.status == "IN_PROGRESS":
            if attempt.deadline is None or attempt.deadline <= attempt.started_at:
                attempt.deadline = safe_deadline
                attempt.save(update_fields=["deadline"])
            elif past_due or now > attempt.deadline:
                attempt.submitted_at = attempt.deadline or now
                if test.auto_submit_on_expiry:
                    attempt.status = "SUBMITTED"
                    attempt.save(update_fields=["status", "submitted_at"])
                    grade_student_attempt(attempt)
                else:
                    attempt.status = "TIMED_OUT"
                    attempt.save(update_fields=["status", "submitted_at"])
        elif attempt.status == "REOPENED" and attempt.deadline and now > attempt.deadline:
            attempt.submitted_at = attempt.deadline
            attempt.status = "SUBMITTED" if test.auto_submit_on_expiry else "TIMED_OUT"
            attempt.save(update_fields=["status", "submitted_at"])
            if test.auto_submit_on_expiry:
                grade_student_attempt(attempt)

        remaining = max(0, int((attempt.deadline - now).total_seconds()))

        saved_answers = {}
        for ans in attempt.answers.all():
            saved_answers[ans.question_id] = {
                "selected_option_ids": list(ans.selected_options.values_list("id", flat=True)),
                "text_response": ans.text_response,
                "numerical_response": str(ans.numerical_response) if ans.numerical_response is not None else None,
                "json_response": ans.json_response,
            }

        serializer = StudentTestTakeSerializer(test, context={"student": student, "attempt": attempt})

        attempt_payload = {
            "id": attempt.id,
            "status": attempt.status,
            "deadline": attempt.deadline,
            "remaining_seconds": remaining,
            "saved_answers": saved_answers,
        }

        return Response({
            **serializer.data,
            "test": serializer.data,
            "attempt": attempt_payload,
            "attempt_id": attempt.id,
            "status": attempt.status,
            "deadline": attempt.deadline,
            "remaining_seconds": remaining,
            "saved_answers": saved_answers,
        })


class SaveAnswerView(APIView):
    """Autosaves a single or batch of student question responses."""
    permission_classes = [IsStudentUser]

    def post(self, request, attempt_id):
        return self.patch(request, attempt_id)

    def patch(self, request, attempt_id):
        student = request.user.student_profile
        attempt = get_object_or_404(TestAttempt, id=attempt_id, student=student)

        if attempt.status not in ["IN_PROGRESS", "REOPENED"]:
            return Response(
                {"error": "This test attempt has already been submitted or closed."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Check server deadline & due date window
        now = timezone.now()
        test_duration = attempt.test.duration_minutes or 30
        test_end_dt = _get_test_end_datetime(attempt.test)
        is_reopened = attempt.status == "REOPENED"

        if attempt.deadline is None or (not is_reopened and attempt.deadline <= attempt.started_at):
            attempt.deadline = min(now + timedelta(minutes=test_duration), test_end_dt)
            attempt.save(update_fields=["deadline"])
        elif (not is_reopened and now > test_end_dt) or now > attempt.deadline:
            # If past test due date or personal deadline, finalize and reject further saves
            grace_cutoff = (attempt.deadline if is_reopened else test_end_dt) + timedelta(seconds=15)
            if attempt.test.auto_submit_on_expiry and now <= grace_cutoff:
                answers_data = request.data.get("answers")
                if answers_data is None:
                    answers_data = [request.data]
                with transaction.atomic():
                    for item in answers_data:
                        q_id = item.get("question_id")
                        if not q_id:
                            continue
                        question = get_object_or_404(TestQuestion, id=q_id, test=attempt.test)
                        ans, _ = StudentAnswer.objects.get_or_create(attempt=attempt, question=question)
                        if "selected_option_ids" in item:
                            opt_ids = item.get("selected_option_ids", [])
                            options = QuestionOption.objects.filter(id__in=opt_ids, question=question)
                            ans.selected_options.set(options)
                        if "text_response" in item:
                            ans.text_response = item.get("text_response", "")
                        if "numerical_response" in item:
                            num_val = item.get("numerical_response")
                            ans.numerical_response = Decimal(str(num_val)) if num_val not in [None, ""] else None
                        if "json_response" in item:
                            ans.json_response = item.get("json_response", {})
                        ans.save()

                    attempt.status = "SUBMITTED"
                    attempt.submitted_at = attempt.deadline or now
                    attempt.save(update_fields=["status", "submitted_at"])
                    grade_student_attempt(attempt)

                return Response(
                    {
                        "message": "Time expired. Your test has been submitted.",
                        "status": attempt.status,
                        "auto_submitted": True,
                    },
                    status=status.HTTP_200_OK,
                )

            return Response(
                {"error": "The due date and submission window for this test have passed. Answers can no longer be uploaded."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Process answers
        answers_data = request.data.get("answers")
        if answers_data is None:
            # Single answer payload
            answers_data = [request.data]

        with transaction.atomic():
            for item in answers_data:
                q_id = item.get("question_id")
                if not q_id:
                    continue

                question = get_object_or_404(TestQuestion, id=q_id, test=attempt.test)
                ans, _ = StudentAnswer.objects.get_or_create(attempt=attempt, question=question)

                if "selected_option_ids" in item:
                    opt_ids = item.get("selected_option_ids", [])
                    options = QuestionOption.objects.filter(id__in=opt_ids, question=question)
                    ans.selected_options.set(options)

                if "text_response" in item:
                    ans.text_response = item.get("text_response", "")

                if "numerical_response" in item:
                    num_val = item.get("numerical_response")
                    ans.numerical_response = Decimal(str(num_val)) if num_val not in [None, ""] else None

                if "json_response" in item:
                    ans.json_response = item.get("json_response", {})

                ans.save()

        return Response({"status": "saved", "saved_at": timezone.now()})


class SubmitAttemptView(APIView):
    """
    Finalizes the student test attempt, runs server-side auto-grading,
    and locks further edits.
    """
    permission_classes = [IsStudentUser]

    def post(self, request, attempt_id):
        student = request.user.student_profile
        attempt = get_object_or_404(TestAttempt, id=attempt_id, student=student)

        if attempt.status in ["SUBMITTED", "EVALUATED"]:
            return Response(
                {
                    "message": "This test attempt has already been submitted.",
                    "status": attempt.status,
                    "already_submitted": True,
                    "submitted_at": attempt.submitted_at,
                },
                status=status.HTTP_200_OK
            )

        now = timezone.now()
        test_end_dt = _get_test_end_datetime(attempt.test)
        if attempt.status != "REOPENED" and (attempt.test.status in ["COMPLETED", "ARCHIVED"] or now > (test_end_dt + timedelta(seconds=15))):
            return Response(
                {"error": "The due date for this test has passed. Submissions are closed."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            attempt.status = "SUBMITTED"
            attempt.submitted_at = timezone.now()
            attempt.save(update_fields=["status", "submitted_at"])

            # Run automatic grading engine!
            grade_student_attempt(attempt)

        return Response({
            "message": "Test submitted successfully!",
            "status": attempt.status,
            "submitted_at": attempt.submitted_at,
        })


class StudentTestResultView(APIView):
    """
    Returns the student's result, marks breakdown, and answer explanations
    if permitted by test settings.
    """
    permission_classes = [IsStudentUser]

    def get(self, request, attempt_id):
        student = request.user.student_profile
        attempt = get_object_or_404(TestAttempt, id=attempt_id, student=student)
        test = attempt.test

        if attempt.status in ["IN_PROGRESS", "REOPENED"]:
            return Response(
                {"detail": "Results and answer explanations are only available after submitting the test."},
                status=status.HTTP_403_FORBIDDEN,
            )

        # Verify whether results are released
        can_view_marks = bool(test.results_published)
        can_review_explanations = bool(test.can_review_answers and test.results_published)

        questions_data = []
        if can_review_explanations:
            answers_map = {ans.question_id: ans for ans in attempt.answers.all()}
            for q in test.questions.all().order_by("order"):
                ans = answers_map.get(q.id)
                q_info = {
                    "id": q.id,
                    "order": q.order,
                    "question_type": q.question_type,
                    "content": q.content,
                    "image": q.image.url if q.image else None,
                    "math_expression": q.math_expression,
                    "code_snippet": q.code_snippet,
                    "marks": q.marks,
                    "negative_marks": q.negative_marks,
                    "explanation": q.explanation,
                    "match_pairs": q.match_pairs,
                    "accepted_blanks": q.accepted_blanks,
                    "numerical_answer": q.numerical_answer,
                    "options": QuestionOptionTeacherSerializer(q.options.all(), many=True).data,
                    "student_answer": {
                        "selected_option_ids": list(ans.selected_options.values_list("id", flat=True)) if ans else [],
                        "text_response": ans.text_response if ans else "",
                        "numerical_response": ans.numerical_response if ans else None,
                        "json_response": ans.json_response if ans else {},
                        "marks_awarded": ans.marks_awarded if ans else "0.00",
                        "is_correct": ans.is_correct if ans else None,
                        "feedback": ans.feedback if ans else "",
                    } if ans else None
                }
                questions_data.append(q_info)

        return Response({
            "test_title": test.title,
            "subject_name": test.subject.name,
            "total_marks": test.total_marks,
            "passing_marks": test.passing_marks,
            "results_published": test.results_published,
            "can_review_answers": test.can_review_answers,
            "status": attempt.status,
            "submitted_at": attempt.submitted_at,
            "score": {
                "obtained": attempt.total_marks_obtained,
                "percentage": attempt.percentage,
                "passed": attempt.passed,
                "overall_feedback": attempt.overall_feedback,
            } if can_view_marks else None,
            "questions": questions_data if can_review_explanations else [],
        })


class AutoGradeTestView(APIView):
    """
    Recalculates marks for all submitted attempts using the latest teacher answers.
    """
    permission_classes = [IsTeacherUser]

    def post(self, request, pk):
        teacher = request.user.teacher_profile
        test = get_object_or_404(Test, pk=pk)

        from Management.models import TeacherClassSubject
        has_perm = (
            test.teacher == teacher or
            test.class_section.class_teacher == teacher or
            TeacherClassSubject.objects.filter(teacher=teacher, class_section=test.class_section).exists() or
            request.user.role in ["PRINCIPAL", "MANAGEMENT", "ADMIN"]
        )
        if not has_perm:
            raise PermissionDenied("You do not have permission to evaluate this test.")

        from .grading import grade_all_test_attempts
        updated = grade_all_test_attempts(test)
        return Response({
            "message": f"Successfully calculated marks for {updated} student attempts.",
            "updated_count": updated
        })


# ==========================================
# MANAGEMENT & PRINCIPAL ANALYTICS VIEWS
# ==========================================

class ManagementTestListView(APIView):
    """School-wide test monitoring (read-only for Management & Principal)."""
    permission_classes = [IsManagementOrPrincipalUser]

    def get(self, request):
        tests = Test.objects.all().select_related("class_section", "subject", "teacher__user").order_by("-created_at")

        class_id = request.query_params.get("class_section")
        if class_id:
            tests = tests.filter(class_section_id=class_id)

        subject_id = request.query_params.get("subject")
        if subject_id:
            tests = tests.filter(subject_id=subject_id)

        status_param = request.query_params.get("status")
        if status_param:
            tests = tests.filter(status=status_param.upper())

        data = []
        for t in tests:
            total_students = StudentProfile.objects.filter(class_section=t.class_section, is_active=True).count()
            sub_count = t.attempts.filter(status__in=["SUBMITTED", "EVALUATED"]).count()
            eval_count = t.attempts.filter(status="EVALUATED").count()
            avg_score = t.attempts.filter(status__in=["SUBMITTED", "EVALUATED"]).aggregate(avg=Avg("percentage"))["avg"]

            data.append({
                "id": t.id,
                "title": t.title,
                "class_section": str(t.class_section),
                "subject": t.subject.name,
                "teacher": t.teacher.user.get_full_name() or t.teacher.user.username,
                "test_date": t.test_date,
                "start_time": t.start_time,
                "duration_minutes": t.duration_minutes,
                "total_marks": t.total_marks,
                "status": t.status,
                "results_published": t.results_published,
                "total_students": total_students,
                "submissions_count": sub_count,
                "evaluated_count": eval_count,
                "average_percentage": round(avg_score, 1) if avg_score else 0.0,
            })

        return Response(data)


class ManagementTestAnalyticsView(APIView):
    """Institutional & class-level examination and academic analytics dashboard."""
    permission_classes = [IsManagementOrPrincipalUser]

    def get(self, request):
        class_section_id = request.query_params.get("class_section_id")
        subject_id = request.query_params.get("subject_id")

        # Base querysets
        tests_qs = Test.objects.all()
        attempts_qs = TestAttempt.objects.filter(status__in=["SUBMITTED", "EVALUATED", "TIMED_OUT"])
        students_qs = StudentProfile.objects.filter(is_active=True).select_related("user", "class_section")

        if class_section_id and str(class_section_id).lower() not in ["all", ""]:
            tests_qs = tests_qs.filter(class_section_id=class_section_id)
            attempts_qs = attempts_qs.filter(test__class_section_id=class_section_id)
            students_qs = students_qs.filter(class_section_id=class_section_id)

        if subject_id and str(subject_id).lower() not in ["all", ""]:
            tests_qs = tests_qs.filter(subject_id=subject_id)
            attempts_qs = attempts_qs.filter(test__subject_id=subject_id)

        total_tests = tests_qs.count()
        published_tests = tests_qs.filter(status__in=["PUBLISHED", "ONGOING", "COMPLETED"]).count()
        total_attempts = attempts_qs.count()

        evaluated_attempts = attempts_qs.filter(
            status__in=["EVALUATED", "SUBMITTED", "TIMED_OUT"],
            percentage__isnull=False
        )
        avg_percentage = evaluated_attempts.aggregate(avg=Avg("percentage"))["avg"] or 0.0
        passed_count = evaluated_attempts.filter(passed=True).count()
        pass_rate = round((passed_count / evaluated_attempts.count() * 100), 1) if evaluated_attempts.count() > 0 else 0.0
        top_score = evaluated_attempts.aggregate(max_score=Max("percentage"))["max_score"] or 0.0
        lowest_score = evaluated_attempts.aggregate(min_score=Min("percentage"))["min_score"] or 0.0

        # Score distribution for Donut / Pie Chart:
        dist_count = evaluated_attempts.filter(percentage__gte=75).count()
        first_count = evaluated_attempts.filter(percentage__gte=60, percentage__lt=75).count()
        second_count = evaluated_attempts.filter(percentage__gte=40, percentage__lt=60).count()
        needs_count = evaluated_attempts.filter(percentage__lt=40).count()
        total_eval = evaluated_attempts.count() or 1

        score_distribution = {
            "distinction": {"count": dist_count, "percentage": round((dist_count / total_eval) * 100, 1), "label": "Distinction (≥75%)"},
            "first_class": {"count": first_count, "percentage": round((first_count / total_eval) * 100, 1), "label": "First Class (60-74%)"},
            "second_class": {"count": second_count, "percentage": round((second_count / total_eval) * 100, 1), "label": "Second Class (40-59%)"},
            "needs_attention": {"count": needs_count, "percentage": round((needs_count / total_eval) * 100, 1), "label": "Needs Improvement (<40%)"},
        }

        # Subject-wise statistics for Bar Graph
        subject_analytics = []
        subjects = Subject.objects.all()
        for subj in subjects:
            subj_tests = tests_qs.filter(subject=subj)
            s_tests_count = subj_tests.count()
            subj_attempts = attempts_qs.filter(test__subject=subj, percentage__isnull=False)
            if s_tests_count == 0 and subj_attempts.count() == 0 and class_section_id:
                continue
            subj_avg = subj_attempts.aggregate(avg=Avg("percentage"))["avg"] or 0.0
            subj_passed = subj_attempts.filter(passed=True).count()
            subj_pass_rate = round((subj_passed / subj_attempts.count() * 100), 1) if subj_attempts.count() > 0 else 0.0
            subject_analytics.append({
                "id": subj.id,
                "name": subj.name,
                "code": subj.code,
                "tests_count": s_tests_count,
                "submissions_count": subj_attempts.count(),
                "avg_score": round(float(subj_avg), 1),
                "pass_rate": subj_pass_rate,
            })

        # Class-wise comparison statistics
        class_analytics = []
        for cs in ClassSection.objects.all().order_by("standard", "section"):
            cs_students = StudentProfile.objects.filter(class_section=cs, is_active=True).count()
            cs_tests = Test.objects.filter(class_section=cs)
            cs_attempts = TestAttempt.objects.filter(
                test__class_section=cs,
                status__in=["SUBMITTED", "EVALUATED", "TIMED_OUT"],
                percentage__isnull=False
            )
            cs_avg = cs_attempts.aggregate(avg=Avg("percentage"))["avg"] or 0.0
            cs_passed = cs_attempts.filter(passed=True).count()
            cs_pass_rate = round((cs_passed / cs_attempts.count() * 100), 1) if cs_attempts.count() > 0 else 0.0
            class_analytics.append({
                "id": cs.id,
                "name": str(cs),
                "standard": cs.standard,
                "section": cs.section,
                "student_count": cs_students,
                "tests_count": cs_tests.count(),
                "submissions_count": cs_attempts.count(),
                "avg_score": round(float(cs_avg), 1),
                "pass_rate": cs_pass_rate,
            })

        # Individual students performance roster
        students_performance = []
        attempts_by_student = {}
        for att in attempts_qs.select_related("test", "test__subject"):
            attempts_by_student.setdefault(att.student_id, []).append(att)

        for s in students_qs.order_by("admission_number")[:100]:
            s_attempts = attempts_by_student.get(s.id, [])
            tests_taken = len(s_attempts)
            scores = [float(att.percentage) for att in s_attempts if att.percentage is not None]
            s_avg = round(sum(scores) / len(scores), 1) if scores else 0.0
            s_max = round(max(scores), 1) if scores else 0.0
            s_pass_count = sum(1 for att in s_attempts if att.passed)
            s_fail_count = tests_taken - s_pass_count

            tier = "Needs Attention"
            if s_avg >= 75:
                tier = "Distinction"
            elif s_avg >= 60:
                tier = "First Class"
            elif s_avg >= 40:
                tier = "Second Class"

            students_performance.append({
                "student_id": s.id,
                "admission_number": s.admission_number,
                "student_name": s.user.get_full_name() or s.user.username,
                "class_section_id": s.class_section_id,
                "class_section_name": str(s.class_section),
                "tests_taken": tests_taken,
                "average_score": s_avg,
                "highest_score": s_max,
                "pass_count": s_pass_count,
                "fail_count": s_fail_count,
                "tier": tier,
                "tests_detail": [
                    {
                        "test_id": att.test_id,
                        "attempt_id": att.id,
                        "test_title": att.test.title,
                        "subject_name": att.test.subject.name,
                        "total_marks": str(att.test.total_marks),
                        "marks_obtained": str(att.total_marks_obtained) if att.total_marks_obtained is not None else "0.00",
                        "percentage": str(att.percentage) if att.percentage is not None else "0.0",
                        "passed": att.passed,
                        "status": att.status,
                        "submitted_at": att.submitted_at,
                    }
                    for att in s_attempts
                ],
            })

        return Response({
            "total_tests": total_tests,
            "published_tests": published_tests,
            "total_attempts": total_attempts,
            "total_students": students_qs.count(),
            "average_percentage": round(float(avg_percentage), 1),
            "pass_percentage": pass_rate,
            "top_score": round(float(top_score), 1),
            "lowest_score": round(float(lowest_score), 1),
            "score_distribution": score_distribution,
            "subject_analytics": subject_analytics,
            "class_analytics": class_analytics,
            "students_performance": students_performance,
        })


class ManagementStudentAcademicDetailView(APIView):
    """Returns detailed academic profile and evaluation history of an individual student for Management and Principal."""
    permission_classes = [IsManagementOrPrincipalUser]

    def get(self, request, student_id):
        student = get_object_or_404(
            StudentProfile.objects.select_related("user", "class_section", "class_section__class_teacher__user"),
            id=student_id
        )

        attempts = TestAttempt.objects.filter(
            student=student
        ).select_related("test", "test__subject", "test__teacher__user").order_by("-submitted_at")

        tests_data = []
        subject_scores = {}
        for att in attempts:
            pct = float(att.percentage) if att.percentage is not None else 0.0
            s_name = att.test.subject.name
            subject_scores.setdefault(s_name, []).append(pct)

            tests_data.append({
                "attempt_id": att.id,
                "test_id": att.test.id,
                "test_title": att.test.title,
                "subject": s_name,
                "total_marks": str(att.test.total_marks),
                "passing_marks": str(att.test.passing_marks),
                "marks_obtained": str(att.total_marks_obtained) if att.total_marks_obtained is not None else "0.00",
                "percentage": round(pct, 1),
                "status": att.status,
                "evaluation_status": att.evaluation_status,
                "passed": att.passed,
                "submitted_at": att.submitted_at,
                "teacher_name": att.test.teacher.user.get_full_name() if (att.test.teacher and att.test.teacher.user) else "Faculty",
                "overall_feedback": att.overall_feedback or "",
            })

        all_pcts = [t["percentage"] for t in tests_data if t["status"] in ["SUBMITTED", "EVALUATED", "TIMED_OUT"]]
        avg_score = round(sum(all_pcts) / len(all_pcts), 1) if all_pcts else 0.0
        highest_score = round(max(all_pcts), 1) if all_pcts else 0.0

        subject_breakdown = [
            {
                "subject": s,
                "avg_percentage": round(sum(scores) / len(scores), 1),
                "tests_count": len(scores)
            }
            for s, scores in subject_scores.items()
        ]

        class_teacher_name = None
        if student.class_section and student.class_section.class_teacher and student.class_section.class_teacher.user:
            class_teacher_name = student.class_section.class_teacher.user.get_full_name()

        return Response({
            "student_id": student.id,
            "student_name": student.user.get_full_name() or student.user.username,
            "admission_number": student.admission_number,
            "roll_number": getattr(student, "roll_number", "") or student.admission_number,
            "email": student.user.email,
            "class_section": str(student.class_section),
            "class_teacher": class_teacher_name,
            "total_tests_taken": len(tests_data),
            "average_percentage": avg_score,
            "highest_percentage": highest_score,
            "pass_count": sum(1 for t in tests_data if t["passed"]),
            "tests": tests_data,
            "subject_breakdown": subject_breakdown,
        })


# ==========================================
# AUTO-GENERATED REPORT-CARD REMARKS APIs
# ==========================================

def _get_teacher_authorized_class_ids(teacher):
    class_ids = set(
        TeacherClassSubject.objects.filter(teacher=teacher).values_list("class_section_id", flat=True)
    )
    class_ids.update(teacher.assigned_classes.values_list("id", flat=True))
    if hasattr(teacher, "class_section"):
        class_ids.update(teacher.class_section.values_list("id", flat=True))
    return class_ids


def _assert_can_manage_student_remark(user, student):
    if user.role in ["MANAGEMENT", "PRINCIPAL"]:
        return None
    if user.role == "TEACHER" and hasattr(user, "teacher_profile"):
        allowed_classes = _get_teacher_authorized_class_ids(user.teacher_profile)
        if student.class_section_id in allowed_classes:
            return user.teacher_profile
        raise PermissionDenied("You can only generate or approve remarks for students in your assigned classes.")
    raise PermissionDenied("Only authorized Teachers, Management, or Principal can manage report-card remarks.")


class ReportCardRemarkListView(APIView):
    """
    Lists report-card remarks scoped by caller role:
    - STUDENT: only their own PUBLISHED remarks (teacher-approved)
    - TEACHER: remarks for students in their assigned classes
    - MANAGEMENT / PRINCIPAL: remarks across the school (filterable)
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        term_label = (request.query_params.get("term_label") or "").strip()
        class_section_id = request.query_params.get("class_section_id")
        student_id = request.query_params.get("student_id")

        if user.role == "STUDENT":
            student = getattr(user, "student_profile", None)
            if not student:
                return Response({"detail": "Student profile not found."}, status=status.HTTP_404_NOT_FOUND)
            qs = ReportCardRemark.objects.filter(student=student, status="PUBLISHED").select_related("approved_by")
            if term_label:
                qs = qs.filter(term_label=term_label)
            serializer = StudentPublishedRemarkSerializer(qs.order_by("-published_at", "-updated_at"), many=True)
            return Response({"results": serializer.data}, status=status.HTTP_200_OK)

        if user.role == "TEACHER" and hasattr(user, "teacher_profile"):
            allowed_classes = _get_teacher_authorized_class_ids(user.teacher_profile)
            qs = ReportCardRemark.objects.filter(student__class_section_id__in=allowed_classes)
        elif user.role in ["MANAGEMENT", "PRINCIPAL"]:
            qs = ReportCardRemark.objects.all()
        else:
            raise PermissionDenied("You do not have access to report-card remarks.")

        qs = qs.select_related(
            "student",
            "student__user",
            "student__class_section",
            "created_by__user",
            "approved_by",
        )
        if class_section_id:
            qs = qs.filter(student__class_section_id=class_section_id)
        if student_id:
            qs = qs.filter(student_id=student_id)
        if term_label:
            qs = qs.filter(term_label=term_label)

        serializer = ReportCardRemarkSerializer(qs.order_by("-updated_at"), many=True)
        return Response({"count": qs.count(), "results": serializer.data}, status=status.HTTP_200_OK)


class GenerateReportCardRemarksView(APIView):
    """
    Hybrid 2-stage generator:
    1. Deterministic template-first draft built strictly from verified DB stats
    2. Optional LLM polish pass with strict system prompt + verified stats context
    Saves in DRAFT status so a teacher MUST review/edit/approve before publishing.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        if user.role not in ["TEACHER", "MANAGEMENT", "PRINCIPAL"]:
            raise PermissionDenied("Only Teachers, Management, or Principal can generate report-card remarks.")

        student_ids = request.data.get("student_ids")
        single_id = request.data.get("student_id")
        if not student_ids and single_id:
            student_ids = [single_id]

        if not student_ids or not isinstance(student_ids, list):
            return Response(
                {"detail": "Provide student_id or student_ids list."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        term_label = (request.data.get("term_label") or "Current Term").strip()[:80] or "Current Term"
        polish_with_llm = bool(request.data.get("polish_with_llm", False))
        tone = (request.data.get("tone") or "constructive").strip().lower()

        students = StudentProfile.objects.filter(id__in=student_ids).select_related("user", "class_section")
        if not students.exists():
            return Response({"detail": "No matching students found."}, status=status.HTTP_404_NOT_FOUND)

        teacher_profile = getattr(user, "teacher_profile", None) if user.role == "TEACHER" else None
        for st in students:
            _assert_can_manage_student_remark(user, st)

        generated = []
        llm_info = {"llm_used": False, "llm_available": False, "fallback_reason": None}

        for st in students:
            stats = compute_student_academic_stats(st)
            template_draft = generate_template_remark(stats)
            ai_draft = ""
            mode = "TEMPLATE"
            final_draft = template_draft

            if polish_with_llm:
                llm_res = polish_remark_with_llm(template_draft, stats, tone=tone)
                llm_info = {
                    "llm_used": llm_res["llm_used"],
                    "llm_available": llm_res["llm_available"],
                    "fallback_reason": llm_res.get("fallback_reason"),
                }
                if llm_res["llm_used"] and llm_res.get("polished_remark"):
                    ai_draft = llm_res["polished_remark"]
                    final_draft = ai_draft
                    mode = "LLM_POLISHED"

            remark, _ = ReportCardRemark.objects.update_or_create(
                student=st,
                term_label=term_label,
                defaults={
                    "stats_snapshot": stats,
                    "template_draft": template_draft,
                    "ai_polished_draft": ai_draft,
                    "teacher_remark": final_draft,
                    "generation_mode": mode,
                    "status": "DRAFT",
                    "created_by": teacher_profile,
                    "approved_by": None,
                    "approved_at": None,
                    "published_at": None,
                },
            )
            generated.append(remark)

        serializer = ReportCardRemarkSerializer(generated, many=True)
        return Response(
            {
                "count": len(generated),
                "results": serializer.data,
                "llm": llm_info,
            },
            status=status.HTTP_200_OK,
        )


class ApproveReportCardRemarkView(APIView):
    """
    Human-in-the-loop teacher approval/editing gate before publishing any report-card remark.
    """
    permission_classes = [IsAuthenticated]

    def _handle(self, request, remark_id):
        remark = get_object_or_404(
            ReportCardRemark.objects.select_related("student", "student__class_section", "student__user"),
            id=remark_id,
        )
        _assert_can_manage_student_remark(request.user, remark.student)

        action = (request.data.get("action") or "").strip().lower()
        if not action:
            action = "publish" if request.data.get("publish") else "approve"

        incoming_text = request.data.get("teacher_remark")
        if incoming_text is not None:
            remark.teacher_remark = str(incoming_text).strip()

        if action in {"approve", "publish"} and not remark.teacher_remark.strip():
            return Response(
                {"detail": "Remark text cannot be empty before approval or publishing."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Track if human teacher edited the generated text
        if (
            remark.teacher_remark.strip()
            and remark.teacher_remark.strip() != remark.template_draft.strip()
            and remark.teacher_remark.strip() != remark.ai_polished_draft.strip()
        ):
            remark.generation_mode = "TEACHER_EDITED"

        now = timezone.now()
        if action == "save_draft":
            remark.status = "DRAFT"
            remark.approved_by = None
            remark.approved_at = None
            remark.published_at = None
        elif action == "approve":
            remark.status = "APPROVED"
            remark.approved_by = request.user
            remark.approved_at = now
        elif action == "publish":
            remark.status = "PUBLISHED"
            remark.approved_by = request.user
            remark.approved_at = remark.approved_at or now
            remark.published_at = now
        elif action == "unpublish":
            remark.status = "APPROVED" if remark.approved_by else "DRAFT"
            remark.published_at = None
        else:
            return Response(
                {"detail": "Invalid action. Use 'save_draft', 'approve', 'publish', or 'unpublish'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        remark.save()
        return Response(ReportCardRemarkSerializer(remark).data, status=status.HTTP_200_OK)

    def post(self, request, remark_id):
        return self._handle(request, remark_id)

    def patch(self, request, remark_id):
        return self._handle(request, remark_id)


class BulkPublishReportCardRemarksView(APIView):
    """Allows an authorized teacher/management/principal to approve & publish selected remarks."""
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        if user.role not in ["TEACHER", "MANAGEMENT", "PRINCIPAL"]:
            raise PermissionDenied("Unauthorized.")

        remark_ids = request.data.get("remark_ids") or []
        if not isinstance(remark_ids, list) or not remark_ids:
            return Response({"detail": "Provide a list of remark_ids to publish."}, status=status.HTTP_400_BAD_REQUEST)

        remarks = list(
            ReportCardRemark.objects.filter(id__in=remark_ids).select_related("student", "student__class_section")
        )
        for r in remarks:
            _assert_can_manage_student_remark(user, r.student)

        now = timezone.now()
        published_ids = []
        with transaction.atomic():
            for r in remarks:
                if not (r.teacher_remark or "").strip():
                    continue
                r.status = "PUBLISHED"
                r.approved_by = user
                r.approved_at = r.approved_at or now
                r.published_at = now
                r.save(update_fields=["status", "approved_by", "approved_at", "published_at", "updated_at"])
                published_ids.append(r.id)

        return Response(
            {"published_count": len(published_ids), "published_ids": published_ids},
            status=status.HTTP_200_OK,
        )
