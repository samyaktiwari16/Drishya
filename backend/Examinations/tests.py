from datetime import time, timedelta
from decimal import Decimal
from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework import status

from Management.models import ClassSection, Subject, TeacherClassSubject
from Teacher.models import TeacherProfile
from Examinations.models import Test, TestQuestion, QuestionOption

User = get_user_model()


class EditTestExaminationTests(TestCase):
    """
    Test suite verifying that editing a test examination via PUT and PATCH works properly.
    """

    def setUp(self):
        self.client = APIClient()

        # 1. Create Class Section & Subject
        self.class_sec = ClassSection.objects.create(
            standard="10th Grade",
            section="A",
        )
        self.subject = Subject.objects.create(
            name="Physics",
            code="PHY10",
        )

        # 2. Create Teacher User & Profile
        today = timezone.now().date()
        self.teacher_user = User.objects.create_user(
            username="teacher_curie",
            email="curie@school.com",
            password="teacherpassword123",
            role="TEACHER",
            is_active=True,
        )
        self.teacher_profile = TeacherProfile.objects.create(
            user=self.teacher_user,
            qualification="M.Sc Physics",
            joining_date=today,
        )

        # 3. Allocate Subject to Teacher for this Class Section
        TeacherClassSubject.objects.create(
            teacher=self.teacher_profile,
            class_section=self.class_sec,
            subject=self.subject,
        )

        # 4. Create an Existing Test Examination
        self.test = Test.objects.create(
            title="Newtonian Mechanics Test",
            description="Forces and laws of motion",
            class_section=self.class_sec,
            subject=self.subject,
            teacher=self.teacher_profile,
            test_date=today,
            start_time=time(10, 0),
            end_time=time(11, 30),
            duration_minutes=60,
            total_marks=Decimal("25.00"),
            passing_marks=Decimal("10.00"),
            status="DRAFT",
        )

    def test_put_edit_test_examination(self):
        """Verify that PUT /tests/<pk>/ updates test examination details successfully."""
        self.client.force_authenticate(user=self.teacher_user)

        put_payload = {
            "title": "Newtonian Mechanics & Gravitation Mid-Term",
            "description": "Updated syllabus including planetary gravitation",
            "duration_minutes": 75,
            "passing_marks": "12.00",
            "instructions": "Scientific calculators are permitted for part B.",
            "negative_marking": True,
            "randomize_questions": True,
        }

        response = self.client.put(
            f"/tests/{self.test.id}/",
            data=put_payload,
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["title"], "Newtonian Mechanics & Gravitation Mid-Term")
        self.assertEqual(response.data["duration_minutes"], 75)
        self.assertEqual(Decimal(str(response.data["passing_marks"])), Decimal("12.00"))

        # Verify database update
        self.test.refresh_from_db()
        self.assertEqual(self.test.title, "Newtonian Mechanics & Gravitation Mid-Term")
        self.assertEqual(self.test.duration_minutes, 75)
        self.assertTrue(self.test.negative_marking)
        self.assertTrue(self.test.randomize_questions)

    def test_patch_edit_test_examination(self):
        """Verify that PATCH /tests/<pk>/ partially updates test examination."""
        self.client.force_authenticate(user=self.teacher_user)

        patch_payload = {
            "title": "Quick Laws of Motion Assessment",
        }

        response = self.client.patch(
            f"/tests/{self.test.id}/",
            data=patch_payload,
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["title"], "Quick Laws of Motion Assessment")

        self.test.refresh_from_db()
        self.assertEqual(self.test.title, "Quick Laws of Motion Assessment")

    def test_put_edit_test_with_questions(self):
        """Verify PUT /tests/<pk>/ updating test examination questions and recalculating total marks."""
        self.client.force_authenticate(user=self.teacher_user)

        put_payload = {
            "title": "Mechanics Comprehensive Test",
            "questions": [
                {
                    "order": 1,
                    "question_type": "MCQ_SINGLE",
                    "content": "What is the SI unit of Force?",
                    "marks": "5.00",
                    "options": [
                        {"order": 1, "text": "Newton", "is_correct": True},
                        {"order": 2, "text": "Joule", "is_correct": False},
                    ],
                },
                {
                    "order": 2,
                    "question_type": "NUMERICAL",
                    "content": "Calculate force on 2kg mass with 5 m/s^2 acceleration.",
                    "marks": "5.00",
                    "numerical_answer": "10.00",
                },
            ],
        }

        response = self.client.put(
            f"/tests/{self.test.id}/",
            data=put_payload,
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.test.refresh_from_db()
        self.assertEqual(self.test.questions.count(), 2)
        self.assertEqual(self.test.total_marks, Decimal("10.00"))
