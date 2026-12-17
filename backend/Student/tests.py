from datetime import date, time, timedelta
from decimal import Decimal
from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework import status

from Management.models import ClassSection, Subject
from Teacher.models import TeacherProfile
from Student.models import StudentProfile
from Student.views import (
    start_or_resume_test_attempt,
    save_student_answer,
    submit_student_test_attempt,
    get_student_test_attempt_result,
)
from Examinations.models import (
    Test,
    TestQuestion,
    QuestionOption,
    TestAttempt,
    StudentAnswer,
)

User = get_user_model()


class StudentTestAttemptTests(TestCase):
    """
    Test suite verifying test attempting classes and functions in the Student app.
    """

    def setUp(self):
        self.client = APIClient()

        # 1. Create Class Section & Subject
        self.class_sec = ClassSection.objects.create(
            standard="10th Grade",
            section="A",
        )
        self.subject = Subject.objects.create(
            name="Mathematics",
            code="MATH10",
        )

        # 2. Create Teacher User & Profile
        today = timezone.now().date()
        self.teacher_user = User.objects.create_user(
            username="teacher_smith",
            email="smith@school.com",
            password="teacherpassword123",
            role="TEACHER",
            is_active=True,
        )
        self.teacher_profile = TeacherProfile.objects.create(
            user=self.teacher_user,
            qualification="M.Sc Mathematics",
            joining_date=today,
        )

        # 3. Create Student User & Profile
        self.student_user = User.objects.create_user(
            username="student_alex",
            email="alex@school.com",
            password="studentpassword123",
            role="STUDENT",
            is_active=True,
        )
        self.student_profile = StudentProfile.objects.create(
            user=self.student_user,
            admission_number="ADM-2026-001",
            class_section=self.class_sec,
        )

        # 4. Create Active Examination Test
        today = timezone.now().date()
        self.test = Test.objects.create(
            title="Algebra Periodic Test",
            description="First quarterly algebra assessment",
            class_section=self.class_sec,
            subject=self.subject,
            teacher=self.teacher_profile,
            test_date=today,
            start_time=time(8, 0),
            end_time=time(23, 59),
            duration_minutes=45,
            total_marks=Decimal("20.00"),
            passing_marks=Decimal("8.00"),
            status="PUBLISHED",
            results_published=True,
            can_review_answers=True,
        )

        # 5. Add Questions
        # Q1: Single choice MCQ (5 marks)
        self.q1 = TestQuestion.objects.create(
            test=self.test,
            order=1,
            question_type="MCQ_SINGLE",
            content="What is the value of 2x + 5 = 15?",
            marks=Decimal("5.00"),
        )
        self.q1_opt1 = QuestionOption.objects.create(
            question=self.q1,
            order=1,
            text="x = 5",
            is_correct=True,
        )
        self.q1_opt2 = QuestionOption.objects.create(
            question=self.q1,
            order=2,
            text="x = 10",
            is_correct=False,
        )

        # Q2: Numerical question (5 marks)
        self.q2 = TestQuestion.objects.create(
            test=self.test,
            order=2,
            question_type="NUMERICAL",
            content="Calculate 7 * 8",
            marks=Decimal("5.00"),
            numerical_answer=Decimal("56.00"),
            numerical_tolerance=Decimal("0.00"),
        )

    def test_core_functions_attempt_lifecycle(self):
        """Test core functions in Student app: start, save answer, submit, and get result."""
        # 1. Start attempt via core function
        attempt, err = start_or_resume_test_attempt(self.student_profile, self.test)
        self.assertIsNone(err)
        self.assertIsNotNone(attempt)
        self.assertEqual(attempt.status, "IN_PROGRESS")
        self.assertEqual(attempt.student, self.student_profile)

        # 2. Save answer via core function
        ans1, err1 = save_student_answer(
            attempt,
            self.q1.id,
            {"selected_option_ids": [self.q1_opt1.id]},
        )
        self.assertIsNone(err1)
        self.assertIn(self.q1_opt1, ans1.selected_options.all())

        ans2, err2 = save_student_answer(
            attempt,
            self.q2.id,
            {"numerical_response": "56"},
        )
        self.assertIsNone(err2)
        self.assertEqual(ans2.numerical_response, Decimal("56.0000"))

        # 3. Submit attempt via core function (all objective questions -> auto-graded to EVALUATED)
        submitted_attempt, err_sub = submit_student_test_attempt(attempt)
        self.assertIsNone(err_sub)
        self.assertEqual(submitted_attempt.status, "EVALUATED")
        self.assertIsNotNone(submitted_attempt.submitted_at)

        # 4. Get result via core function
        result = get_student_test_attempt_result(submitted_attempt)
        self.assertEqual(result["test_id"], self.test.id)
        self.assertTrue(result["passed"])
        self.assertEqual(result["total_marks_obtained"], Decimal("10.00"))

    def test_student_tests_list_view(self):
        """Test GET /student/tests/ lists available tests."""
        self.client.force_authenticate(user=self.student_user)
        res = self.client.get("/student/tests/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 1)
        self.assertEqual(res.data[0]["title"], "Algebra Periodic Test")

    def test_student_attempt_test_api_view(self):
        """Test POST /student/tests/<pk>/attempt/ starts an attempt."""
        self.client.force_authenticate(user=self.student_user)
        res = self.client.post(f"/student/tests/{self.test.id}/attempt/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn("attempt_id", res.data)
        self.assertIn("remaining_seconds", res.data)
        self.assertEqual(res.data["attempt"]["status"], "IN_PROGRESS")

    def test_student_current_attempt_api_view(self):
        """Test GET /student/tests/<pk>/current-attempt/ returns active attempt with test questions."""
        self.client.force_authenticate(user=self.student_user)
        res = self.client.get(f"/student/tests/{self.test.id}/current-attempt/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn("attempt", res.data)
        self.assertIn("questions", res.data)
        self.assertEqual(res.data["attempt"]["status"], "IN_PROGRESS")

    def test_student_save_answer_post_and_patch(self):
        """Test POST and PATCH to /student/tests/attempts/<id>/answers/."""
        self.client.force_authenticate(user=self.student_user)
        # Start attempt
        start_res = self.client.post(f"/student/tests/{self.test.id}/attempt/")
        attempt_id = start_res.data["attempt_id"]

        # POST single answer (common from frontend)
        post_res = self.client.post(
            f"/student/tests/attempts/{attempt_id}/answers/",
            {
                "question_id": self.q1.id,
                "selected_option_ids": [self.q1_opt1.id],
            },
            format="json",
        )
        self.assertEqual(post_res.status_code, status.HTTP_200_OK)

        # PATCH single answer
        patch_res = self.client.patch(
            f"/student/tests/attempts/{attempt_id}/answers/",
            {
                "question_id": self.q2.id,
                "numerical_response": "56",
            },
            format="json",
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)

    def test_student_submit_and_result_api_view(self):
        """Test POST submit attempt and GET result in Student app."""
        self.client.force_authenticate(user=self.student_user)
        start_res = self.client.post(f"/student/tests/{self.test.id}/attempt/")
        attempt_id = start_res.data["attempt_id"]

        # Submit attempt (all objective questions -> auto-graded to EVALUATED)
        submit_res = self.client.post(f"/student/tests/attempts/{attempt_id}/submit/")
        self.assertEqual(submit_res.status_code, status.HTTP_200_OK)
        self.assertEqual(submit_res.data["status"], "EVALUATED")

        # View result
        result_res = self.client.get(f"/student/tests/attempts/{attempt_id}/result/")
        self.assertEqual(result_res.status_code, status.HTTP_200_OK)
        self.assertEqual(result_res.data["attempt_id"], attempt_id)
