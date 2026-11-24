import csv
from decimal import Decimal
from datetime import datetime, timedelta

from django.db import models, transaction
from django.db.models import Avg, Max, Min, Count, Q
from django.http import HttpResponse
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

from .grading import grade_student_attempt
from .models import (
    QuestionOption,
    StudentAnswer,
    Test,
    TestAttachment,
    TestAttempt,
    TestAuditLog,
    TestQuestion,
)
from .permissions import (
    IsManagementOrPrincipalUser,
    IsStudentUser,
    IsTeacherUser,
    is_teacher_authorized_for_class_subject,
)
from .serializers import (
    QuestionOptionTeacherSerializer,
    StudentAnswerSerializer,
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
    permission_classes = [IsTeacherUser]

    def get(self, request, pk):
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
            raise PermissionDenied("You do not have permission to view submissions for this test.")

        # Re-grade any submitted or evaluated attempts where teacher answers exist to ensure marks are fresh
        from .grading import grade_student_attempt
        for att in test.attempts.filter(status__in=["SUBMITTED", "EVALUATED", "TIMED_OUT"]):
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
    """Teacher view of a single student submission with answers."""
    permission_classes = [IsTeacherUser]

    def get(self, request, pk, submission_id):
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
    permission_classes = [IsTeacherUser]

    def get(self, request, pk):
        teacher = request.user.teacher_profile
        test = get_object_or_404(Test, pk=pk, teacher=teacher)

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
            status__in=["PUBLISHED", "ONGOING", "COMPLETED"]
        ).select_related("subject", "teacher__user").prefetch_related("attempts").order_by("-test_date", "-start_time")

        serializer = StudentTestListSerializer(
            tests,
            many=True,
            context={"student": student}
        )
        return Response(serializer.data)


class StudentTestDetailView(APIView):
    """Initial preview / instruction view for student before starting."""
    permission_classes = [IsStudentUser]

    def get(self, request, pk):
        student = request.user.student_profile
        test = get_object_or_404(Test, pk=pk, class_section=student.class_section)

        attempt = test.attempts.filter(student=student).first()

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
            "can_start": test.status in ["PUBLISHED", "ONGOING"],
        }
        return Response(data)


class StartOrResumeAttemptView(APIView):
    """
    Starts a new attempt or resumes an in-progress attempt.
    Calculates exact server deadline = min(test window end, now + duration).
    """
    permission_classes = [IsStudentUser]

    def post(self, request, pk):
        student = request.user.student_profile
        test = get_object_or_404(Test, pk=pk, class_section=student.class_section)

        if test.status not in ["PUBLISHED", "ONGOING"]:
            return Response(
                {"error": "This test is not currently active."},
                status=status.HTTP_400_BAD_REQUEST
            )

        now = timezone.now()
        test_duration = test.duration_minutes or 30
        calculated_deadline = now + timedelta(minutes=test_duration)
        test_end_dt = datetime.combine(test.test_date, test.end_time)
        if timezone.is_naive(test_end_dt):
            test_end_dt = timezone.make_aware(test_end_dt, timezone.get_current_timezone())

        # If test_end_dt is safely in the future beyond test_duration, clamp to test_end_dt.
        # Otherwise, grant full duration so test is takeable.
        if test_end_dt > now + timedelta(minutes=test_duration):
            safe_deadline = min(calculated_deadline, test_end_dt)
        else:
            safe_deadline = calculated_deadline

        # Check existing attempt
        attempt = test.attempts.filter(student=student).first()

        if attempt:
            if attempt.status in ["SUBMITTED", "EVALUATED"]:
                return Response(
                    {"error": "You have already submitted this test.", "status": attempt.status},
                    status=status.HTTP_400_BAD_REQUEST
                )
            if attempt.status == "TIMED_OUT":
                # If student was prematurely timed out without submitting answers, reset to IN_PROGRESS
                if attempt.answers.count() == 0 and test.status in ["PUBLISHED", "ONGOING"]:
                    attempt.status = "IN_PROGRESS"
                    attempt.deadline = safe_deadline
                    attempt.submitted_at = None
                    attempt.save(update_fields=["status", "deadline", "submitted_at"])
                else:
                    return Response(
                        {"error": "Your test duration has expired.", "status": "TIMED_OUT"},
                        status=status.HTTP_400_BAD_REQUEST
                    )
            elif attempt.status == "IN_PROGRESS":
                # Ensure valid deadline
                if attempt.deadline is None or attempt.deadline <= attempt.started_at:
                    attempt.deadline = safe_deadline
                    attempt.save(update_fields=["deadline"])
                elif now > attempt.deadline:
                    elapsed = (now - attempt.started_at).total_seconds()
                    if elapsed >= (test_duration * 60):
                        grade_student_attempt(attempt)
                        attempt.status = "TIMED_OUT"
                        attempt.submitted_at = attempt.deadline or now
                        attempt.save(update_fields=["status", "submitted_at"])
                        return Response(
                            {"error": "Your test duration has expired.", "status": "TIMED_OUT"},
                            status=status.HTTP_400_BAD_REQUEST
                        )
                    else:
                        attempt.deadline = max(safe_deadline, attempt.started_at + timedelta(minutes=test_duration))
                        attempt.save(update_fields=["deadline"])
        else:
            # Create fresh attempt
            attempt = TestAttempt.objects.create(
                test=test,
                student=student,
                status="IN_PROGRESS",
                deadline=safe_deadline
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
        test_end_dt = datetime.combine(test.test_date, test.end_time)
        if timezone.is_naive(test_end_dt):
            test_end_dt = timezone.make_aware(test_end_dt, timezone.get_current_timezone())

        if test_end_dt > now + timedelta(minutes=test_duration):
            safe_deadline = min(calculated_deadline, test_end_dt)
        else:
            safe_deadline = calculated_deadline

        # If no attempt yet, and test is active, auto-start attempt
        if not attempt and test.status in ["PUBLISHED", "ONGOING"]:
            attempt = TestAttempt.objects.create(
                test=test,
                student=student,
                status="IN_PROGRESS",
                deadline=safe_deadline
            )
        elif not attempt:
            return Response({"attempt": None, "detail": "Test not yet started."})

        # Check existing attempt for auto-healing premature timeout or deadline checking
        if attempt.status == "TIMED_OUT" and attempt.answers.count() == 0 and test.status in ["PUBLISHED", "ONGOING"]:
            attempt.status = "IN_PROGRESS"
            attempt.deadline = safe_deadline
            attempt.submitted_at = None
            attempt.save(update_fields=["status", "deadline", "submitted_at"])
        elif attempt.status == "IN_PROGRESS":
            if attempt.deadline is None or attempt.deadline <= attempt.started_at:
                attempt.deadline = safe_deadline
                attempt.save(update_fields=["deadline"])
            elif now > attempt.deadline:
                elapsed = (now - attempt.started_at).total_seconds()
                if elapsed >= (test_duration * 60):
                    grade_student_attempt(attempt)
                    attempt.status = "TIMED_OUT"
                    attempt.submitted_at = attempt.deadline or now
                    attempt.save(update_fields=["status", "submitted_at"])
                else:
                    attempt.deadline = max(safe_deadline, attempt.started_at + timedelta(minutes=test_duration))
                    attempt.save(update_fields=["deadline"])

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

        # Check server deadline
        now = timezone.now()
        test_duration = attempt.test.duration_minutes or 30
        if attempt.deadline is None or attempt.deadline <= attempt.started_at:
            attempt.deadline = now + timedelta(minutes=test_duration)
            attempt.save(update_fields=["deadline"])
        elif now > attempt.deadline:
            elapsed = (now - attempt.started_at).total_seconds()
            if elapsed >= (test_duration * 60):
                grade_student_attempt(attempt)
                attempt.status = "TIMED_OUT"
                attempt.submitted_at = attempt.deadline or now
                attempt.save(update_fields=["status", "submitted_at"])
                return Response(
                    {"error": "Time expired. Your test has been submitted.", "status": "TIMED_OUT"},
                    status=status.HTTP_400_BAD_REQUEST
                )
            else:
                attempt.deadline = attempt.started_at + timedelta(minutes=test_duration)
                if attempt.deadline <= now:
                    attempt.deadline = now + timedelta(minutes=test_duration)
                attempt.save(update_fields=["deadline"])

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
                {"error": "This test attempt has already been submitted."},
                status=status.HTTP_400_BAD_REQUEST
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

        # Verify whether results are released
        can_view_marks = True if attempt.status in ["SUBMITTED", "EVALUATED", "TIMED_OUT"] else bool(test.results_published)
        can_review_explanations = test.can_review_answers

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
    """Institutional examination analytics dashboard."""
    permission_classes = [IsManagementOrPrincipalUser]

    def get(self, request):
        total_tests = Test.objects.count()
        published_tests = Test.objects.filter(status__in=["PUBLISHED", "ONGOING", "COMPLETED"]).count()
        total_attempts = TestAttempt.objects.filter(status__in=["SUBMITTED", "EVALUATED"]).count()

        evaluated_attempts = TestAttempt.objects.filter(status="EVALUATED")
        avg_percentage = evaluated_attempts.aggregate(avg=Avg("percentage"))["avg"] or 0.0
        passed_count = evaluated_attempts.filter(passed=True).count()
        pass_rate = round((passed_count / evaluated_attempts.count() * 100), 1) if evaluated_attempts.count() > 0 else 0.0

        # Subject-wise statistics
        subjects = Subject.objects.annotate(
            tests_count=Count("examination_tests"),
            avg_score=Avg("examination_tests__attempts__percentage")
        ).values("id", "name", "code", "tests_count", "avg_score")

        return Response({
            "total_tests": total_tests,
            "published_tests": published_tests,
            "total_attempts": total_attempts,
            "average_percentage": round(avg_percentage, 1),
            "pass_percentage": pass_rate,
            "subject_analytics": list(subjects),
        })
