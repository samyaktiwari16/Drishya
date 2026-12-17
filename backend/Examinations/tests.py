from datetime import time, timedelta
from decimal import Decimal
import json
from unittest.mock import MagicMock, patch
from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework import status

from Management.models import ClassSection, Subject, TeacherClassSubject
from Student.models import StudentProfile
from Teacher.models import Test as OfflineTest, TestMarks, TeacherProfile
from Examinations.models import QuestionOption, ReportCardRemark, Test, TestQuestion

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


class AutoGeneratedReportCardRemarksTests(TestCase):
    """
    Tests hybrid template-first -> optional LLM polish -> teacher edit/approve -> publish pipeline.
    """

    def setUp(self):
        self.client = APIClient()
        today = timezone.now().date()

        self.class_sec = ClassSection.objects.create(standard="9th Grade", section="A")
        self.other_class = ClassSection.objects.create(standard="9th Grade", section="B")
        self.math = Subject.objects.create(name="Mathematics", code="MATH9")
        self.science = Subject.objects.create(name="Science", code="SCI9")

        self.teacher_user = User.objects.create_user(
            username="teacher_remarks",
            email="teacher_remarks@school.com",
            password="pass",
            role="TEACHER",
            first_name="Neha",
            last_name="Verma",
            is_active=True,
        )
        self.teacher = TeacherProfile.objects.create(
            user=self.teacher_user,
            employee_id="EMP-REM-1",
            qualification="M.Sc Mathematics",
            joining_date=today,
        )
        TeacherClassSubject.objects.create(
            teacher=self.teacher, class_section=self.class_sec, subject=self.math
        )

        self.other_teacher_user = User.objects.create_user(
            username="other_teacher_remarks",
            email="other@school.com",
            password="pass",
            role="TEACHER",
            is_active=True,
        )
        self.other_teacher = TeacherProfile.objects.create(
            user=self.other_teacher_user,
            employee_id="EMP-REM-2",
            qualification="M.A",
            joining_date=today,
        )
        TeacherClassSubject.objects.create(
            teacher=self.other_teacher, class_section=self.other_class, subject=self.science
        )

        self.student_user = User.objects.create_user(
            username="aarav_9a",
            email="aarav@school.com",
            password="pass",
            role="STUDENT",
            first_name="Aarav",
            last_name="Sharma",
            is_active=True,
        )
        self.student = StudentProfile.objects.create(
            user=self.student_user,
            admission_number="ADM-901",
            class_section=self.class_sec,
        )

        # Math: 70% -> 82% (+12% improvement)
        m_test_1 = OfflineTest.objects.create(
            name="Math Unit 1",
            class_section=self.class_sec,
            subject=self.math,
            total_marks=100,
            test_date=today - timedelta(days=20),
        )
        m_test_2 = OfflineTest.objects.create(
            name="Math Unit 2",
            class_section=self.class_sec,
            subject=self.math,
            total_marks=100,
            test_date=today - timedelta(days=5),
        )
        TestMarks.objects.create(student=self.student, test=m_test_1, teacher=self.teacher, marks_obtained=Decimal("70.00"))
        TestMarks.objects.create(student=self.student, test=m_test_2, teacher=self.teacher, marks_obtained=Decimal("82.00"))

        # Science: low average (52%) needing consistent practice
        s_test_1 = OfflineTest.objects.create(
            name="Science Unit 1",
            class_section=self.class_sec,
            subject=self.science,
            total_marks=100,
            test_date=today - timedelta(days=10),
        )
        TestMarks.objects.create(student=self.student, test=s_test_1, teacher=self.teacher, marks_obtained=Decimal("52.00"))

    def test_template_first_generation_draft_isolation_and_teacher_publish(self):
        # 1. Generate deterministic template remark as teacher
        self.client.force_authenticate(user=self.teacher_user)
        gen_res = self.client.post(
            "/tests/remarks/generate/",
            data={"student_id": self.student.id, "term_label": "Mid-Term", "polish_with_llm": False},
            format="json",
        )
        self.assertEqual(gen_res.status_code, status.HTTP_200_OK)
        item = gen_res.data["results"][0]
        self.assertEqual(item["status"], "DRAFT")
        self.assertEqual(item["generation_mode"], "TEMPLATE")
        self.assertIn("Aarav improved 12% in Mathematics", item["template_draft"])
        self.assertIn("needs consistent practice in Science", item["template_draft"])

        # 2. Student cannot see unpublished DRAFT remarks
        self.client.force_authenticate(user=self.student_user)
        stu_list_before = self.client.get("/tests/remarks/")
        self.assertEqual(stu_list_before.status_code, status.HTTP_200_OK)
        self.assertEqual(len(stu_list_before.data["results"]), 0)

        # Student cannot generate or approve remarks
        forbidden_gen = self.client.post(
            "/tests/remarks/generate/",
            data={"student_id": self.student.id},
            format="json",
        )
        self.assertEqual(forbidden_gen.status_code, status.HTTP_403_FORBIDDEN)

        # Unassigned teacher from another class cannot manage this student's remarks
        self.client.force_authenticate(user=self.other_teacher_user)
        unauth_res = self.client.post(
            f"/tests/remarks/{item['id']}/approve/",
            data={"action": "publish", "teacher_remark": "Unauthorized edit"},
            format="json",
        )
        self.assertEqual(unauth_res.status_code, status.HTTP_403_FORBIDDEN)

        # 3. Assigned teacher edits and publishes the remark
        self.client.force_authenticate(user=self.teacher_user)
        edited_text = "Aarav improved 12% in Mathematics through regular problem-solving, and should dedicate extra weekly practice to Science fundamentals."
        pub_res = self.client.post(
            f"/tests/remarks/{item['id']}/approve/",
            data={"action": "publish", "teacher_remark": edited_text},
            format="json",
        )
        self.assertEqual(pub_res.status_code, status.HTTP_200_OK)
        self.assertEqual(pub_res.data["status"], "PUBLISHED")
        self.assertEqual(pub_res.data["generation_mode"], "TEACHER_EDITED")

        # 4. Now Student sees the approved/published remark only
        self.client.force_authenticate(user=self.student_user)
        stu_list_after = self.client.get("/tests/remarks/")
        self.assertEqual(stu_list_after.status_code, status.HTTP_200_OK)
        self.assertEqual(len(stu_list_after.data["results"]), 1)
        self.assertEqual(stu_list_after.data["results"][0]["teacher_remark"], edited_text)
        self.assertNotIn("template_draft", stu_list_after.data["results"][0])

    @patch.dict("os.environ", {"OPENAI_API_KEY": "sk-test-fake"})
    @patch("Examinations.remarks_engine.urllib.request.urlopen")
    def test_optional_llm_polish_stays_in_draft_for_teacher_review(self, mock_urlopen):
        fake_response = MagicMock()
        fake_response.read.return_value = json.dumps({
            "choices": [{
                "message": {
                    "content": "Aarav achieved a 12% gain in Mathematics and will benefit from consistent practice in Science (52%)."
                }
            }]
        }).encode("utf-8")
        mock_urlopen.return_value.__enter__.return_value = fake_response

        self.client.force_authenticate(user=self.teacher_user)
        res = self.client.post(
            "/tests/remarks/generate/",
            data={"student_id": self.student.id, "polish_with_llm": True, "tone": "encouraging"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertTrue(res.data["llm"]["llm_used"])
        item = res.data["results"][0]
        self.assertEqual(item["generation_mode"], "LLM_POLISHED")
        # Strictly stays DRAFT until teacher approves/publishes!
        self.assertEqual(item["status"], "DRAFT")
        self.assertIn("Aarav improved 12% in Mathematics", item["template_draft"])
        self.assertIn("12% gain in Mathematics", item["ai_polished_draft"])


class RegressionBugFixesTests(TestCase):
    """Regression coverage for permissions, reopened attempts, result visibility, and assignment bugs."""

    def setUp(self):
        self.client = APIClient()
        today = timezone.now().date()
        self.class_sec = ClassSection.objects.create(standard="8th Grade", section="C")
        self.subject = Subject.objects.create(name="Chemistry", code="CHM8")

        self.principal_user = User.objects.create_user(
            username="principal_reg", password="pass", role="PRINCIPAL", is_active=True
        )
        self.teacher_user = User.objects.create_user(
            username="teacher_reg", password="pass", role="TEACHER", is_active=True
        )
        self.teacher = TeacherProfile.objects.create(
            user=self.teacher_user, employee_id="EMP-REG-1", qualification="M.Sc", joining_date=today
        )
        self.alloc = TeacherClassSubject.objects.create(
            teacher=self.teacher, class_section=self.class_sec, subject=self.subject
        )
        self.student_user = User.objects.create_user(
            username="student_reg", password="pass", role="STUDENT", is_active=True
        )
        self.student = StudentProfile.objects.create(
            user=self.student_user, admission_number="REG-801", class_section=self.class_sec
        )

    def test_management_tcs_detail_principal_submissions_and_manual_marks_preserved(self):
        from Examinations.models import StudentAnswer, TestAttempt

        # 1. TeacherClassSubjectDetailView GET (previously AttributeError 500)
        self.client.force_authenticate(user=self.principal_user)
        tcs_res = self.client.get(f"/management/teacher-class-subjects/{self.alloc.id}/")
        self.assertEqual(tcs_res.status_code, status.HTTP_200_OK)

        # 2. Principal can view submissions without 403 & manual marks are not overwritten
        test = Test.objects.create(
            title="Periodic Chem",
            class_section=self.class_sec,
            subject=self.subject,
            teacher=self.teacher,
            test_date=timezone.now().date(),
            start_time=time(0, 0),
            end_time=time(23, 59),
            total_marks=Decimal("10.00"),
            passing_marks=Decimal("4.00"),
            status="PUBLISHED",
            results_published=False,
            can_review_answers=True,
        )
        q = TestQuestion.objects.create(
            test=test, order=1, question_type="MCQ_SINGLE", content="Q1", marks=Decimal("10.00")
        )
        opt_ok = QuestionOption.objects.create(question=q, order=1, text="A", is_correct=True)
        att = TestAttempt.objects.create(
            test=test,
            student=self.student,
            status="EVALUATED",
            evaluation_status="COMPLETED",
            evaluated_by=self.teacher,
            deadline=timezone.now() + timedelta(minutes=30),
            total_marks_obtained=Decimal("7.50"),
            percentage=Decimal("75.00"),
            passed=True,
        )
        ans = StudentAnswer.objects.create(attempt=att, question=q, marks_awarded=Decimal("7.50"))
        ans.selected_options.add(opt_ok)

        # Student cannot view unpublished result or IN_PROGRESS explanations
        self.client.force_authenticate(user=self.student_user)
        stu_res = self.client.get(f"/tests/attempts/{att.id}/result/")
        self.assertEqual(stu_res.status_code, status.HTTP_200_OK)
        self.assertIsNone(stu_res.data["score"])
        self.assertEqual(stu_res.data["questions"], [])

        # Principal inspects submissions list -> manual mark 7.50 preserved & status stays COMPLETED
        self.client.force_authenticate(user=self.principal_user)
        sub_list = self.client.get(f"/tests/{test.id}/submissions/")
        self.assertEqual(sub_list.status_code, status.HTTP_200_OK)
        att.refresh_from_db()
        self.assertEqual(att.total_marks_obtained, Decimal("7.50"))
        self.assertEqual(att.evaluation_status, "COMPLETED")

    def test_reopened_attempt_works_after_original_due_date_and_general_assignment_visible(self):
        from Examinations.models import TestAttempt
        from Student.models import AssignmentSubmission
        from Teacher.models import Assignment

        yesterday = timezone.now().date() - timedelta(days=1)
        expired_test = Test.objects.create(
            title="Reopenable Quiz",
            class_section=self.class_sec,
            subject=self.subject,
            teacher=self.teacher,
            test_date=yesterday,
            start_time=time(9, 0),
            end_time=time(10, 0),
            status="COMPLETED",
        )
        q = TestQuestion.objects.create(
            test=expired_test, order=1, question_type="SHORT_ANSWER", content="Explain", marks=Decimal("5.00")
        )
        att = TestAttempt.objects.create(
            test=expired_test,
            student=self.student,
            status="SUBMITTED",
            deadline=timezone.now() - timedelta(hours=1),
        )

        self.client.force_authenticate(user=self.teacher_user)
        reopen_res = self.client.post(f"/tests/{expired_test.id}/submissions/{att.id}/reopen/", {"extra_minutes": 45})
        self.assertEqual(reopen_res.status_code, status.HTTP_200_OK)

        self.client.force_authenticate(user=self.student_user)
        save_res = self.client.patch(
            f"/tests/attempts/{att.id}/answers/",
            {"question_id": q.id, "text_response": "Reopened answer"},
            format="json",
        )
        self.assertEqual(save_res.status_code, status.HTTP_200_OK)

        # General assignment (class_section=None) visible to student & delete guard
        assign = Assignment.objects.create(
            teacher=self.teacher,
            subject=self.subject,
            class_section=None,
            title="All School Project",
            description="General task",
            due_date=timezone.now() + timedelta(days=2),
        )
        stu_assign = self.client.get("/student/assignments/")
        self.assertEqual(stu_assign.status_code, status.HTTP_200_OK)
        self.assertTrue(any(a["id"] == assign.id for a in stu_assign.data))

        AssignmentSubmission.objects.create(assignment=assign, student=self.student, notes="Done")
        self.client.force_authenticate(user=self.teacher_user)
        del_res = self.client.delete(f"/teacher/assignments/{assign.id}/")
        self.assertEqual(del_res.status_code, status.HTTP_400_BAD_REQUEST)
