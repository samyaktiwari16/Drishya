
from datetime import datetime, timedelta
from decimal import Decimal
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status

from Users.permission import IsStudent
from Users.tasks import dispatch_email
from Users.views import UserProfileView

from Teacher.models import ( 
    TestMarks,
    Assignment,
)
from Management.models import Timetable
from Management.serializers import TimetableSerializer

from Examinations.models import (
    Test,
    TestQuestion,
    QuestionOption,
    TestAttempt,
    StudentAnswer,
)
from Examinations.grading import grade_student_attempt
from Examinations.serializers import (
    StudentTestListSerializer,
    StudentTestTakeSerializer,
)

from .models import (
    AssignmentSubmission,
)

from .serializers import (
    StudentAssignmentSerializer,
    StudentTestMarksSerializer,
)

class StudentProfileView(UserProfileView):
    permission_classes = [IsAuthenticated, IsStudent]


class StudentAssignmentListView(APIView):
    permission_classes = [IsAuthenticated, IsStudent]

    def get(self, request):
        student = getattr(request.user, "student_profile", None)
        if not student:
            return Response({"detail": "Student profile not found."}, status=status.HTTP_404_NOT_FOUND)

        assignments = Assignment.objects.filter(
            Q(class_section=student.class_section) | Q(class_section__isnull=True)
        ).select_related("subject", "teacher__user", "class_section").order_by("-id")

        results = []
        for a in assignments:
            submission = AssignmentSubmission.objects.filter(
                assignment=a,
                student=student
            ).first()

            file_url = None
            if submission and submission.file:
                try:
                    file_url = request.build_absolute_uri(submission.file.url)
                except Exception:
                    file_url = str(submission.file)

            marks_obtained = str(submission.marks_obtained) if (submission and submission.marks_obtained is not None) else None
            max_marks = (submission.max_marks if submission else getattr(a, "max_marks", 100)) or 100
            remarks = submission.remarks if submission else ""
            graded_at = submission.graded_at if submission else None

            if submission and submission.marks_obtained is not None:
                status_str = "GRADED"
            elif submission:
                status_str = "SUBMITTED"
            else:
                status_str = "PENDING"

            results.append({
                "id": a.id,
                "title": a.title,
                "description": a.description,
                "due_date": a.due_date,
                "is_past_due": bool(a.due_date and timezone.now() > a.due_date),
                "created_at": a.created_at,
                "max_marks": max_marks,
                "subject": {
                    "id": a.subject.id,
                    "name": a.subject.name,
                    "code": a.subject.code,
                },
                "teacher_name": a.teacher.user.get_full_name() or a.teacher.user.username,
                "class_section_name": str(a.class_section) if a.class_section else "General",
                "marks_obtained": marks_obtained,
                "remarks": remarks,
                "submission": {
                    "id": submission.id,
                    "file": file_url,
                    "notes": submission.notes,
                    "submitted_at": submission.submitted_at,
                    "marks_obtained": marks_obtained,
                    "max_marks": max_marks,
                    "remarks": remarks,
                    "graded_at": graded_at,
                } if submission else None,
                "status": status_str,
            })

        return Response(results)


class AssignmentUploadView(APIView):
    permission_classes = [IsAuthenticated, IsStudent]

    def post(self, request):
        student = getattr(request.user, "student_profile", None)
        if not student:
            return Response({"detail": "Student profile not found."}, status=status.HTTP_404_NOT_FOUND)

        assignment_id = request.data.get("assignment")
        if not assignment_id:
            return Response({"assignment": ["This field is required."]}, status=status.HTTP_400_BAD_REQUEST)

        assignment = get_object_or_404(Assignment, pk=assignment_id)
        if assignment.due_date and timezone.now() > assignment.due_date:
            return Response(
                {"detail": "The due date for this assignment has passed. You can no longer upload or update your submission."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Check existing submission
        existing = AssignmentSubmission.objects.filter(assignment_id=assignment_id, student=student).first()
        if existing:
            serializer = StudentAssignmentSerializer(
                existing,
                data=request.data,
                partial=True,
                context={"request": request}
            )
        else:
            serializer = StudentAssignmentSerializer(
                data=request.data,
                context={"request": request}
            )

        if serializer.is_valid():
            sub = serializer.save(student=student)

            # Dispatch confirmation mail to student and alert to teacher
            student_name = request.user.get_full_name() or request.user.username
            if request.user.email:
                dispatch_email(
                    subject=f"Assignment Uploaded: {assignment.title}",
                    body_lines=[
                        f"Hello {student_name},",
                        f"Your assignment submission for '{assignment.title}' ({assignment.subject.name}) has been received.",
                        f"Submission ID: #{sub.id}",
                    ],
                    recipient_list=[request.user.email],
                    badge="Assignment Receipt",
                )
            teacher_email = getattr(getattr(assignment.teacher, "user", None), "email", "")
            if teacher_email:
                dispatch_email(
                    subject=f"New Assignment Submission: {assignment.title}",
                    body_lines=[
                        f"Student {student_name} uploaded a submission for '{assignment.title}'.",
                        f"Class Section: {assignment.class_section}",
                    ],
                    recipient_list=[teacher_email],
                    badge="Assignment Upload",
                )

            return Response(
                {
                    "message": "Assignment submitted successfully!",
                    "submission_id": sub.id,
                    "assignment_id": sub.assignment_id,
                },
                status=status.HTTP_200_OK if existing else status.HTTP_201_CREATED
            )

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class StudentTimetableView(APIView):
    permission_classes = [IsAuthenticated, IsStudent]

    def get(self, request):
        student = getattr(request.user, "student_profile", None)
        if not student:
            return Response({"detail": "Student profile not found."}, status=status.HTTP_404_NOT_FOUND)

        timetable = Timetable.objects.filter(
            class_section=student.class_section
        ).select_related(
            "class_section",
            "subject",
            "teacher__user"
        ).order_by("day", "period")

        serializer = TimetableSerializer(timetable, many=True)
        return Response({
            "class_section": str(student.class_section) if student.class_section else "Unassigned",
            "timetable": serializer.data
        })


class StudentAllTestMarksView(APIView):
    permission_classes = [IsAuthenticated, IsStudent]

    def get(self, request):
        student = getattr(request.user, "student_profile", None)
        if not student:
            return Response({"detail": "Student profile not found."}, status=status.HTTP_404_NOT_FOUND)

        marks = TestMarks.objects.filter(
            student=student
        ).select_related(
            "test",
            "test__subject",
            "teacher__user"
        ).order_by(
            "test__subject__name",
            "test__name",
        )

        serializer = StudentTestMarksSerializer(
            marks,
            many=True
        )

        result_data = list(serializer.data)

        # Unify with online examination attempts
        exam_attempts = TestAttempt.objects.filter(
            student=student
        ).select_related("test", "test__subject", "test__teacher__user").order_by("-submitted_at")

        for att in exam_attempts:
            test = att.test
            can_see_score = bool(test.results_published) and att.status in ["SUBMITTED", "EVALUATED", "TIMED_OUT"]
            teacher_name = "Faculty"
            if test.teacher and test.teacher.user:
                teacher_name = test.teacher.user.get_full_name() or test.teacher.user.username

            result_data.append({
                "id": f"exam_att_{att.id}",
                "test": test.id,
                "test_name": test.title,
                "subject_name": test.subject.name,
                "total_marks": test.total_marks,
                "test_date": test.test_date,
                "teacher_name": teacher_name,
                "marks_obtained": str(att.total_marks_obtained) if (can_see_score and att.total_marks_obtained is not None) else None,
                "remarks": att.overall_feedback or ("Evaluated" if att.status == "EVALUATED" else ("Submitted" if att.status == "SUBMITTED" else att.status)),
                "status": att.status,
                "is_examination": True,
                "attempt_id": att.id,
            })

        return Response(result_data)


# ─────────────────────────────────────────────────────────────────────────────
# CORE FUNCTIONS FOR ATTEMPTING TESTS (STUDENT APP)
# ─────────────────────────────────────────────────────────────────────────────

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


def _is_reopened_attempt_active(attempt, now=None):
    now = now or timezone.now()
    if not attempt or attempt.status != "REOPENED":
        return False
    return attempt.deadline is None or now <= attempt.deadline


def start_or_resume_test_attempt(student, test):
    """
    Core function in Student app to start a new test attempt or resume an active one.
    Returns: (attempt, error_dict)
    """
    now = timezone.now()
    attempt = test.attempts.filter(student=student).first()
    is_reopened_active = _is_reopened_attempt_active(attempt, now)

    if not is_reopened_active and (test.status not in ["PUBLISHED", "ONGOING"] or _is_test_past_due(test, now)):
        return None, {
            "error": "The due date and submission window for this test have passed.",
            "status": "EXPIRED" if _is_test_past_due(test, now) else test.status,
        }

    test_duration = test.duration_minutes or 30
    calculated_deadline = now + timedelta(minutes=test_duration)
    test_end_dt = _get_test_end_datetime(test)
    safe_deadline = min(calculated_deadline, test_end_dt)

    if attempt:
        if attempt.status in ["SUBMITTED", "EVALUATED"]:
            return attempt, {"error": "You have already submitted this test.", "status": attempt.status}

        if attempt.status == "TIMED_OUT":
            return attempt, {"error": "Your test duration has expired.", "status": "TIMED_OUT"}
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
                return attempt, {"error": "Your test duration has expired.", "status": attempt.status}
    else:
        attempt = TestAttempt.objects.create(
            test=test,
            student=student,
            status="IN_PROGRESS",
            deadline=safe_deadline
        )
        student_user = getattr(student, "user", None)
        student_name = (student_user.get_full_name() or student_user.username) if student_user else "Student"
        if student_user and student_user.email:
            dispatch_email(
                subject=f"Test Started: {test.title}",
                body_lines=[
                    f"Hello {student_name},",
                    f"You have started the test '{test.title}' ({test.subject.name}).",
                    f"Duration: {test.duration_minutes or 30} minutes.",
                    f"Deadline: {safe_deadline.strftime('%Y-%m-%d %H:%M UTC')}",
                ],
                recipient_list=[student_user.email],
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

    return attempt, None


def save_student_answer(attempt, question_id, data):
    """
    Core function in Student app to record or update a student's answer for a question.
    Returns: (answer_instance, error_dict)
    """
    if attempt.status not in ["IN_PROGRESS", "REOPENED"]:
        return None, {"error": "This test attempt has already been submitted or closed."}

    now = timezone.now()
    is_reopened = attempt.status == "REOPENED"
    if _is_test_past_due(attempt.test, now) and not is_reopened:
        attempt.submitted_at = attempt.deadline or now
        if attempt.test.auto_submit_on_expiry:
            attempt.status = "SUBMITTED"
            attempt.save(update_fields=["status", "submitted_at"])
            grade_student_attempt(attempt)
        else:
            attempt.status = "TIMED_OUT"
            attempt.save(update_fields=["status", "submitted_at"])
        return None, {"error": "The due date for this test has passed. Answers can no longer be uploaded.", "status": attempt.status}

    test_duration = attempt.test.duration_minutes or 30
    if attempt.deadline is None or (not is_reopened and attempt.deadline <= attempt.started_at):
        test_end_dt = _get_test_end_datetime(attempt.test)
        attempt.deadline = min(now + timedelta(minutes=test_duration), test_end_dt)
        attempt.save(update_fields=["deadline"])
    elif now > attempt.deadline:
        attempt.submitted_at = attempt.deadline or now
        if attempt.test.auto_submit_on_expiry:
            attempt.status = "SUBMITTED"
            attempt.save(update_fields=["status", "submitted_at"])
            grade_student_attempt(attempt)
        else:
            attempt.status = "TIMED_OUT"
            attempt.save(update_fields=["status", "submitted_at"])
        return None, {"error": "Time expired. Your test has been submitted.", "status": attempt.status}

    question = get_object_or_404(TestQuestion, id=question_id, test=attempt.test)
    ans, _ = StudentAnswer.objects.get_or_create(attempt=attempt, question=question)

    if "selected_option_ids" in data:
        opt_ids = data.get("selected_option_ids", [])
        options = QuestionOption.objects.filter(id__in=opt_ids, question=question)
        ans.selected_options.set(options)

    if "text_response" in data:
        ans.text_response = data.get("text_response", "")

    if "numerical_response" in data:
        num_val = data.get("numerical_response")
        ans.numerical_response = Decimal(str(num_val)) if num_val not in [None, ""] else None

    if "json_response" in data:
        ans.json_response = data.get("json_response", {})

    ans.save()
    return ans, None


def submit_student_test_attempt(attempt):
    """
    Core function in Student app to finalize, submit, and grade a test attempt.
    Returns: (attempt, error_dict)
    """
    if attempt.status in ["SUBMITTED", "EVALUATED"]:
        return attempt, {"error": "This test attempt has already been submitted."}

    now = timezone.now()
    test_end_dt = _get_test_end_datetime(attempt.test)
    # Allow small 15s clock drift grace for auto-submit only if attempt was started before end time
    if attempt.status != "REOPENED" and now > (test_end_dt + timedelta(seconds=15)):
        return attempt, {"error": "The due date for this test has passed. Submissions are closed."}

    with transaction.atomic():
        attempt.status = "SUBMITTED"
        attempt.submitted_at = timezone.now()
        attempt.save(update_fields=["status", "submitted_at"])

        # Execute automated grading engine
        grade_student_attempt(attempt)

    return attempt, None


def get_student_test_attempt_result(attempt):
    """
    Core function in Student app to format the test result for a student.
    Returns dict with scores, status, feedback, and question review (if permitted).
    """
    test = attempt.test
    is_finished = attempt.status in ["SUBMITTED", "EVALUATED", "TIMED_OUT"]
    can_view_marks = bool(test.results_published and is_finished)
    can_review_explanations = bool(test.can_review_answers and test.results_published and is_finished)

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
                "marks": q.marks,
                "explanation": q.explanation,
                "student_answer": {
                    "selected_option_ids": list(ans.selected_options.values_list("id", flat=True)) if ans else [],
                    "text_response": ans.text_response if ans else "",
                    "numerical_response": str(ans.numerical_response) if ans and ans.numerical_response is not None else None,
                    "json_response": ans.json_response if ans else {},
                    "is_correct": ans.is_correct if ans else False,
                    "marks_awarded": ans.marks_awarded if ans else Decimal("0.00"),
                    "feedback": ans.feedback if ans else "",
                } if ans else None,
            }
            if q.question_type in ["MCQ_SINGLE", "MCQ_MULTIPLE", "TRUE_FALSE"]:
                q_info["options"] = [
                    {
                        "id": opt.id,
                        "order": opt.order,
                        "text": opt.text,
                        "is_correct": opt.is_correct,
                    }
                    for opt in q.options.all()
                ]
            questions_data.append(q_info)

    return {
        "attempt_id": attempt.id,
        "test_id": test.id,
        "test_title": test.title,
        "status": attempt.status,
        "total_marks": test.total_marks if can_view_marks else None,
        "total_marks_obtained": attempt.total_marks_obtained if can_view_marks else None,
        "percentage": attempt.percentage if can_view_marks else None,
        "passed": attempt.passed if can_view_marks else None,
        "submitted_at": attempt.submitted_at,
        "overall_feedback": attempt.overall_feedback if can_view_marks else "",
        "can_review_answers": can_review_explanations,
        "results_published": test.results_published,
        "questions": questions_data,
    }


# ─────────────────────────────────────────────────────────────────────────────
# TEST ATTEMPT CLASSES IN STUDENT APP
# ─────────────────────────────────────────────────────────────────────────────

class StudentTestListView(APIView):
    """Lists all tests available to the student with current attempt status."""
    permission_classes = [IsAuthenticated, IsStudent]

    def get(self, request):
        student = getattr(request.user, "student_profile", None)
        if not student:
            return Response({"detail": "Student profile not found."}, status=status.HTTP_404_NOT_FOUND)

        tests = Test.objects.filter(
            class_section=student.class_section,
            status__in=["SCHEDULED", "PUBLISHED", "ONGOING", "COMPLETED"]
        ).select_related("subject", "teacher__user").prefetch_related("attempts").order_by("-test_date", "-start_time")

        serializer = StudentTestListSerializer(tests, many=True, context={"student": student})
        return Response(serializer.data)


class StudentTestDetailView(APIView):
    """Detailed metadata and instructions for a test before student starts attempt."""
    permission_classes = [IsAuthenticated, IsStudent]

    def get(self, request, pk):
        student = getattr(request.user, "student_profile", None)
        if not student:
            return Response({"detail": "Student profile not found."}, status=status.HTTP_404_NOT_FOUND)

        test = get_object_or_404(Test, pk=pk, class_section=student.class_section)
        attempt = test.attempts.filter(student=student).first()
        is_reopened_active = _is_reopened_attempt_active(attempt)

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
            "is_expired": _is_test_past_due(test) and not is_reopened_active,
            "can_start": is_reopened_active or (test.status in ["PUBLISHED", "ONGOING"] and not _is_test_past_due(test)),
        }
        return Response(data)


class StudentAttemptTestView(APIView):
    """
    Starts or resumes an online test attempt for the authenticated student.
    Calculates exact server deadline and returns questions and saved answers.
    """
    permission_classes = [IsAuthenticated, IsStudent]

    def post(self, request, pk):
        student = getattr(request.user, "student_profile", None)
        if not student:
            return Response({"detail": "Student profile not found."}, status=status.HTTP_404_NOT_FOUND)

        test = get_object_or_404(Test, pk=pk, class_section=student.class_section)
        attempt, err = start_or_resume_test_attempt(student, test)
        if err:
            return Response(err, status=status.HTTP_400_BAD_REQUEST)

        now = timezone.now()
        serializer = StudentTestTakeSerializer(test, context={"student": student, "attempt": attempt})

        saved_answers = {}
        for ans in attempt.answers.all():
            saved_answers[ans.question_id] = {
                "selected_option_ids": list(ans.selected_options.values_list("id", flat=True)),
                "text_response": ans.text_response,
                "numerical_response": str(ans.numerical_response) if ans.numerical_response is not None else None,
                "json_response": ans.json_response,
            }

        remaining_seconds = max(0, int((attempt.deadline - now).total_seconds()))

        attempt_payload = {
            "id": attempt.id,
            "status": attempt.status,
            "deadline": attempt.deadline,
            "remaining_seconds": remaining_seconds,
            "saved_answers": saved_answers,
        }

        return Response({
            **serializer.data,
            "test": serializer.data,
            "attempt": attempt_payload,
            "attempt_id": attempt.id,
            "deadline": attempt.deadline,
            "remaining_seconds": remaining_seconds,
            "saved_answers": saved_answers,
        })

    def get(self, request, pk):
        """GET acts as resume or fetch for attempt state."""
        return self.post(request, pk)


class StudentCurrentAttemptView(APIView):
    """
    Fetches the current active attempt state for a test.
    Automatically starts or resumes the attempt if test is active.
    """
    permission_classes = [IsAuthenticated, IsStudent]

    def get(self, request, pk):
        student = getattr(request.user, "student_profile", None)
        if not student:
            return Response({"detail": "Student profile not found."}, status=status.HTTP_404_NOT_FOUND)

        test = get_object_or_404(Test, pk=pk, class_section=student.class_section)
        attempt = test.attempts.filter(student=student).first()

        now = timezone.now()
        test_end_dt = _get_test_end_datetime(test)
        past_due = _is_test_past_due(test, now)

        # If no attempt yet, and test is active and not past due, start one
        if not attempt and test.status in ["PUBLISHED", "ONGOING"] and not past_due:
            attempt, err = start_or_resume_test_attempt(student, test)
            if err:
                return Response(err, status=status.HTTP_400_BAD_REQUEST)
        elif not attempt:
            return Response(
                {
                    "attempt": None,
                    "is_expired": past_due,
                    "detail": "The due date and submission window for this test have passed." if past_due else "Test not yet started.",
                },
                status=status.HTTP_400_BAD_REQUEST if past_due else status.HTTP_200_OK,
            )

        test_duration = test.duration_minutes or 30
        calculated_deadline = now + timedelta(minutes=test_duration)
        safe_deadline = min(calculated_deadline, test_end_dt)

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


class StudentSaveAnswerView(APIView):
    """
    Autosaves single or batch question responses during a student's test attempt.
    Supports both POST and PATCH methods.
    """
    permission_classes = [IsAuthenticated, IsStudent]

    def post(self, request, attempt_id):
        return self._save(request, attempt_id)

    def patch(self, request, attempt_id):
        return self._save(request, attempt_id)

    def _save(self, request, attempt_id):
        student = getattr(request.user, "student_profile", None)
        if not student:
            return Response({"detail": "Student profile not found."}, status=status.HTTP_404_NOT_FOUND)

        attempt = get_object_or_404(TestAttempt, id=attempt_id, student=student)

        # Process single or batch answers
        answers_data = request.data.get("answers")
        if answers_data is None:
            answers_data = [request.data]

        with transaction.atomic():
            for item in answers_data:
                q_id = item.get("question_id")
                if not q_id:
                    continue
                _, err = save_student_answer(attempt, q_id, item)
                if err:
                    return Response(err, status=status.HTTP_400_BAD_REQUEST)

        return Response({"status": "saved", "saved_at": timezone.now()})


class StudentSubmitAttemptView(APIView):
    """
    Submits and finalizes a student's test attempt, running auto-grading and locking answers.
    """
    permission_classes = [IsAuthenticated, IsStudent]

    def post(self, request, attempt_id):
        student = getattr(request.user, "student_profile", None)
        if not student:
            return Response({"detail": "Student profile not found."}, status=status.HTTP_404_NOT_FOUND)

        attempt = get_object_or_404(TestAttempt, id=attempt_id, student=student)
        attempt, err = submit_student_test_attempt(attempt)
        if err:
            return Response(err, status=status.HTTP_400_BAD_REQUEST)

        return Response({
            "message": "Test submitted successfully!",
            "status": attempt.status,
            "submitted_at": attempt.submitted_at,
        })


class StudentTestResultView(APIView):
    """
    Retrieves the evaluated score, pass/fail result, and answer review for a test attempt.
    """
    permission_classes = [IsAuthenticated, IsStudent]

    def get(self, request, attempt_id):
        student = getattr(request.user, "student_profile", None)
        if not student:
            return Response({"detail": "Student profile not found."}, status=status.HTTP_404_NOT_FOUND)

        attempt = get_object_or_404(TestAttempt, id=attempt_id, student=student)
        result_data = get_student_test_attempt_result(attempt)
        return Response(result_data)
