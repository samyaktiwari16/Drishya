from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework import status
from Management.models import ManagementProfile, ClassSection
from Teacher.models import TeacherProfile
from Student.models import StudentProfile
from Library.models import LibrarianProfile

User = get_user_model()

class HierarchyManagementTests(TestCase):
    def setUp(self):
        self.client = APIClient()

        # 1. Principal
        self.principal_user = User.objects.create_user(
            username="principal1",
            email="principal@school.edu",
            password="Password123!",
            role="PRINCIPAL",
            is_active=True
        )

        # 2. Head Management
        self.head_user = User.objects.create_user(
            username="head1",
            email="head@school.edu",
            password="Password123!",
            role="MANAGEMENT",
            is_active=True
        )
        self.head_profile = ManagementProfile.objects.create(
            user=self.head_user,
            employee_id="MGT-HEAD-01",
            management_level="HEAD",
            qualification="MBA",
            joining_date="2026-01-01"
        )

        # 3. Management Staff
        self.staff_user = User.objects.create_user(
            username="staff1",
            email="staff@school.edu",
            password="Password123!",
            role="MANAGEMENT",
            is_active=True
        )
        self.staff_profile = ManagementProfile.objects.create(
            user=self.staff_user,
            employee_id="MGT-STAFF-01",
            management_level="STAFF",
            qualification="B.Com",
            joining_date="2026-01-01"
        )

        # 4. Teacher
        self.teacher_user = User.objects.create_user(
            username="teacher1",
            email="teacher@school.edu",
            password="Password123!",
            role="TEACHER",
            is_active=True
        )
        self.teacher_profile = TeacherProfile.objects.create(
            user=self.teacher_user,
            employee_id="TCH-001",
            qualification="M.Sc Math",
            joining_date="2026-01-01"
        )

        # 5. Class & Student
        self.class_sec = ClassSection.objects.create(
            standard="10th Grade",
            section="A"
        )
        self.student_user = User.objects.create_user(
            username="student1",
            email="student@school.edu",
            password="Password123!",
            role="STUDENT",
            is_active=True
        )
        self.student_profile = StudentProfile.objects.create(
            user=self.student_user,
            admission_number="ADM-1001",
            class_section=self.class_sec,
            admission_date="2026-04-01"
        )

        # 6. Librarian
        self.librarian_user = User.objects.create_user(
            username="librarian1",
            email="librarian@school.edu",
            password="Password123!",
            role="LIBRARIAN",
            is_active=True
        )
        self.librarian_profile = LibrarianProfile.objects.create(
            user=self.librarian_user,
            employee_id="LIB-001",
            qualification="M.Lib.Sc",
            joining_date="2026-01-01"
        )

    def test_principal_can_toggle_head_management_active(self):
        self.client.force_authenticate(user=self.principal_user)
        # Deactivate Head
        res = self.client.post(f"/users/staff/{self.head_user.id}/toggle-active/", {"is_active": False})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.head_user.refresh_from_db()
        self.head_profile.refresh_from_db()
        self.assertFalse(self.head_user.is_active)
        self.assertFalse(self.head_profile.is_active)

        # Activate Head
        res = self.client.post(f"/users/staff/{self.head_user.id}/toggle-active/", {"is_active": True})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.head_user.refresh_from_db()
        self.assertTrue(self.head_user.is_active)

    def test_principal_can_toggle_all_roles_active(self):
        # Principal can activate/deactivate management head, management staff, teacher, librarian, and student
        self.client.force_authenticate(user=self.principal_user)
        for target_user in (self.staff_user, self.teacher_user, self.librarian_user, self.student_user):
            res_off = self.client.post(f"/users/staff/{target_user.id}/toggle-active/", {"is_active": False})
            self.assertEqual(res_off.status_code, status.HTTP_200_OK)
            target_user.refresh_from_db()
            self.assertFalse(target_user.is_active)

            res_on = self.client.post(f"/users/staff/{target_user.id}/toggle-active/", {"is_active": True})
            self.assertEqual(res_on.status_code, status.HTTP_200_OK)
            target_user.refresh_from_db()
            self.assertTrue(target_user.is_active)

    def test_head_management_can_toggle_staff_teacher_librarian_student_active(self):
        self.client.force_authenticate(user=self.head_user)
        # Toggle staff
        res = self.client.post(f"/users/staff/{self.staff_user.id}/toggle-active/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.staff_user.refresh_from_db()
        self.assertFalse(self.staff_user.is_active)

        # Toggle teacher
        res_t = self.client.post(f"/users/staff/{self.teacher_user.id}/toggle-active/")
        self.assertEqual(res_t.status_code, status.HTTP_200_OK)
        self.teacher_user.refresh_from_db()
        self.assertFalse(self.teacher_user.is_active)

        # Toggle librarian
        res_l = self.client.post(f"/users/staff/{self.librarian_user.id}/toggle-active/")
        self.assertEqual(res_l.status_code, status.HTTP_200_OK)
        self.librarian_user.refresh_from_db()
        self.assertFalse(self.librarian_user.is_active)

        # Toggle student
        res_s = self.client.post(f"/users/staff/{self.student_user.id}/toggle-active/", {"is_active": False})
        self.assertEqual(res_s.status_code, status.HTTP_200_OK)
        self.student_user.refresh_from_db()
        self.assertFalse(self.student_user.is_active)

    def test_management_staff_can_toggle_teacher_librarian_and_student_active(self):
        self.client.force_authenticate(user=self.staff_user)
        # Toggle teacher
        res1 = self.client.post(f"/users/staff/{self.teacher_user.id}/toggle-active/")
        self.assertEqual(res1.status_code, status.HTTP_200_OK)
        self.teacher_user.refresh_from_db()
        self.assertFalse(self.teacher_user.is_active)

        # Toggle librarian
        res_l = self.client.post(f"/users/staff/{self.librarian_user.id}/toggle-active/")
        self.assertEqual(res_l.status_code, status.HTTP_200_OK)
        self.librarian_user.refresh_from_db()
        self.assertFalse(self.librarian_user.is_active)

        # Toggle student
        res2 = self.client.post(f"/users/staff/{self.student_user.id}/toggle-active/", {"is_active": False})
        self.assertEqual(res2.status_code, status.HTTP_200_OK)
        self.student_user.refresh_from_db()
        self.assertFalse(self.student_user.is_active)

    def test_unauthorized_toggle_forbidden(self):
        # Staff cannot toggle Head Management
        self.client.force_authenticate(user=self.staff_user)
        res = self.client.post(f"/users/staff/{self.head_user.id}/toggle-active/")
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

        # Teacher cannot toggle anyone
        self.client.force_authenticate(user=self.teacher_user)
        res2 = self.client.post(f"/users/staff/{self.student_user.id}/toggle-active/")
        self.assertEqual(res2.status_code, status.HTTP_403_FORBIDDEN)

        # Nobody can toggle themselves
        self.client.force_authenticate(user=self.principal_user)
        res3 = self.client.post(f"/users/staff/{self.principal_user.id}/toggle-active/")
        self.assertEqual(res3.status_code, status.HTTP_403_FORBIDDEN)

    def test_hierarchy_profile_edit_and_get(self):
        # Head management edits staff profile
        self.client.force_authenticate(user=self.head_user)
        # GET staff profile
        res_get = self.client.get(f"/users/staff/{self.staff_user.id}/profile/")
        self.assertEqual(res_get.status_code, status.HTTP_200_OK)
        self.assertEqual(res_get.data["username"], "staff1")

        # PATCH staff profile
        res_patch = self.client.patch(f"/users/staff/{self.staff_user.id}/profile/", {
            "first_name": "UpdatedStaff",
            "qualification": "M.Com",
            "year_of_experience": 5
        })
        self.assertEqual(res_patch.status_code, status.HTTP_200_OK)
        self.staff_user.refresh_from_db()
        self.staff_profile.refresh_from_db()
        self.assertEqual(self.staff_user.first_name, "UpdatedStaff")
        self.assertEqual(self.staff_profile.qualification, "M.Com")
        self.assertEqual(self.staff_profile.year_of_experience, 5)

    def test_management_staff_list_endpoint(self):
        self.client.force_authenticate(user=self.principal_user)
        res = self.client.get("/management/staff/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertTrue(len(res.data) >= 2)

    def test_class_teacher_name_in_student_profile(self):
        # Assign teacher as class teacher of the section
        self.class_sec.class_teacher = self.teacher_profile
        self.class_sec.save()

        self.client.force_authenticate(user=self.student_user)
        res = self.client.get("/users/profile/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["class_teacher_name"], self.teacher_user.get_full_name() or self.teacher_user.username)

    def test_teacher_can_grade_assignment_and_student_sees_marks(self):
        from Management.models import Subject
        from Teacher.models import Assignment
        from Student.models import AssignmentSubmission

        subject = Subject.objects.create(name="Mathematics", code="MATH10")
        self.teacher_profile.assigned_subjects.add(subject)

        assignment = Assignment.objects.create(
            teacher=self.teacher_profile,
            subject=subject,
            class_section=self.class_sec,
            title="Algebra Homework 1",
            description="Complete exercises 1 to 10",
            due_date="2026-12-31T23:59:59Z",
            max_marks=100
        )

        submission = AssignmentSubmission.objects.create(
            assignment=assignment,
            student=self.student_profile,
            notes="Submitted solution sheet",
            max_marks=100
        )

        # 1. Teacher grades the assignment
        self.client.force_authenticate(user=self.teacher_user)
        res_grade = self.client.post(f"/teacher/assignments/{assignment.id}/submissions/", {
            "submission_id": submission.id,
            "marks_obtained": 95,
            "remarks": "Excellent work!"
        })
        self.assertEqual(res_grade.status_code, status.HTTP_200_OK)
        submission.refresh_from_db()
        self.assertEqual(float(submission.marks_obtained), 95.0)
        self.assertEqual(submission.remarks, "Excellent work!")
        self.assertEqual(submission.graded_by, self.teacher_profile)

        # 2. Student views assignments and marks
        self.client.force_authenticate(user=self.student_user)
        res_stud = self.client.get("/student/assignments/")
        self.assertEqual(res_stud.status_code, status.HTTP_200_OK)
        self.assertTrue(len(res_stud.data) >= 1)
        stud_assign = res_stud.data[0]
        self.assertEqual(stud_assign["status"], "GRADED")
        self.assertEqual(stud_assign["marks_obtained"], "95.00")
        self.assertEqual(stud_assign["remarks"], "Excellent work!")

        # 3. Teacher views all results listed by student
        self.client.force_authenticate(user=self.teacher_user)
        res_marks = self.client.get("/teacher/my-marks/")
        self.assertEqual(res_marks.status_code, status.HTTP_200_OK)
        self.assertTrue(len(res_marks.data["results"]) >= 1)
        teacher_stud = next(s for s in res_marks.data["results"] if s["student_id"] == self.student_profile.id)
        self.assertTrue(len(teacher_stud["assignments"]) >= 1)
        self.assertEqual(teacher_stud["assignments"][0]["marks_obtained"], "95.00")


class MailCacheAuthEnhancementTests(TestCase):
    def setUp(self):
        from Management.models import Subject
        self.client = APIClient()
        self.class_sec = ClassSection.objects.create(standard="9th Grade", section="B")
        self.subject = Subject.objects.create(name="Physics", code="PHY09")

        self.teacher_user = User.objects.create_user(
            username="teach_mail",
            email="teach_mail@school.edu",
            password="OldPassword123!",
            role="TEACHER",
            is_active=True,
        )
        self.teacher_profile = TeacherProfile.objects.create(
            user=self.teacher_user,
            employee_id="TCH-M01",
            joining_date="2026-01-01",
        )
        self.student_user = User.objects.create_user(
            username="stud_mail",
            email="stud_mail@school.edu",
            password="OldPassword123!",
            role="STUDENT",
            is_active=True,
        )
        self.student_profile = StudentProfile.objects.create(
            user=self.student_user,
            admission_number="ADM-M01",
            class_section=self.class_sec,
            admission_date="2026-01-01",
        )

    def test_forgot_reset_and_change_password_send_emails(self):
        from django.core import mail
        from django.core.cache import cache

        mail.outbox.clear()
        res_forgot = self.client.post("/users/forgot-password/", {"email": "stud_mail@school.edu"})
        self.assertEqual(res_forgot.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("Reset your Drishya password", mail.outbox[0].subject)

        otp = cache.get(f"drishya:pw_otp:{self.student_user.id}")
        self.assertIsNotNone(otp)

        res_reset = self.client.post("/users/reset-password/", {
            "email": "stud_mail@school.edu",
            "otp": otp,
            "new_password": "NewStrongPassword#99",
            "confirm_password": "NewStrongPassword#99",
        })
        self.assertEqual(res_reset.status_code, status.HTTP_200_OK)
        self.student_user.refresh_from_db()
        self.assertTrue(self.student_user.check_password("NewStrongPassword#99"))
        self.assertEqual(len(mail.outbox), 2)

        # Authenticated change password
        self.client.force_authenticate(user=self.student_user)
        res_bad = self.client.post("/users/change-password/", {
            "current_password": "WrongPassword!",
            "new_password": "AnotherPassword#101",
            "confirm_password": "AnotherPassword#101",
        })
        self.assertEqual(res_bad.status_code, status.HTTP_400_BAD_REQUEST)

        res_change = self.client.post("/users/change-password/", {
            "current_password": "NewStrongPassword#99",
            "new_password": "AnotherPassword#101",
            "confirm_password": "AnotherPassword#101",
        })
        self.assertEqual(res_change.status_code, status.HTTP_200_OK)
        self.student_user.refresh_from_db()
        self.assertTrue(self.student_user.check_password("AnotherPassword#101"))
        self.assertEqual(len(mail.outbox), 3)

    def test_assignment_upload_and_test_started_send_emails(self):
        from datetime import timedelta, time
        from django.core import mail
        from django.utils import timezone
        from Teacher.models import Assignment
        from Examinations.models import Test

        mail.outbox.clear()
        future_due = timezone.now() + timedelta(days=2)

        assignment = Assignment.objects.create(
            title="Optics Worksheet",
            description="Complete questions 1-5",
            teacher=self.teacher_profile,
            class_section=self.class_sec,
            subject=self.subject,
            due_date=future_due,
        )

        # Student uploads assignment -> emails both student and teacher
        self.client.force_authenticate(user=self.student_user)
        res_sub = self.client.post("/student/assignments/upload/", {
            "assignment": assignment.id,
            "notes": "Attached PDF",
        })
        self.assertEqual(res_sub.status_code, status.HTTP_201_CREATED)
        subjects = [m.subject for m in mail.outbox]
        self.assertTrue(any("Assignment Uploaded: Optics Worksheet" in s for s in subjects))
        self.assertTrue(any("New Assignment Submission: Optics Worksheet" in s for s in subjects))

        mail.outbox.clear()
        today = timezone.now().date()
        end_dt = timezone.now() + timedelta(hours=2)
        test = Test.objects.create(
            title="Optics Quiz",
            class_section=self.class_sec,
            subject=self.subject,
            teacher=self.teacher_profile,
            test_date=today,
            start_time=time(0, 0),
            end_time=end_dt.time(),
            duration_minutes=30,
            status="PUBLISHED",
        )
        res_start = self.client.post(f"/tests/{test.id}/attempts/")
        self.assertEqual(res_start.status_code, status.HTTP_200_OK)
        test_subjects = [m.subject for m in mail.outbox]
        self.assertTrue(any("Test Started: Optics Quiz" in s for s in test_subjects))

    def test_dashboard_stats_caching_and_vary_header(self):
        self.client.force_authenticate(user=self.teacher_user)
        res1 = self.client.get("/management/stats/")
        self.assertEqual(res1.status_code, status.HTTP_200_OK)
        self.assertIn("Vary", res1.headers)
        res2 = self.client.get("/management/stats/")
        self.assertEqual(res2.status_code, status.HTTP_200_OK)
        self.assertEqual(res1.data, res2.data)

    def test_teacher_assignment_given_sends_celery_email_to_students(self):
        from datetime import timedelta
        from django.core import mail
        from django.test import override_settings
        from django.utils import timezone

        self.teacher_profile.assigned_subjects.add(self.subject)
        with override_settings(
            EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
            CELERY_TASK_ALWAYS_EAGER=True,
        ):
            mail.outbox.clear()
            self.client.force_authenticate(user=self.teacher_user)
            res = self.client.post("/teacher/assignments/create/", {
                "title": "Laws of Motion HW",
                "description": "Solve Q1 to Q10",
                "subject": self.subject.id,
                "class_section": self.class_sec.id,
                "due_date": (timezone.now() + timedelta(days=3)).isoformat(),
            })
            self.assertEqual(res.status_code, status.HTTP_201_CREATED)
            self.assertTrue(
                any(
                    "New Assignment Posted: Laws of Motion HW" in m.subject
                    and self.student_user.email in m.to
                    for m in mail.outbox
                )
            )


class RoleBasedUserRateThrottleTests(TestCase):
    def setUp(self):
        from django.core.cache import cache

        cache.clear()
        self.client = APIClient()
        self.principal = User.objects.create_user(username="thr_prin", password="Password123!", role="PRINCIPAL")
        self.management = User.objects.create_user(username="thr_mgmt", password="Password123!", role="MANAGEMENT")
        self.teacher = User.objects.create_user(username="thr_teach", password="Password123!", role="TEACHER")
        self.librarian = User.objects.create_user(username="thr_lib", password="Password123!", role="LIBRARIAN")
        self.student = User.objects.create_user(username="thr_stud", password="Password123!", role="STUDENT")

    def tearDown(self):
        from django.core.cache import cache

        cache.clear()

    def _assert_limit(self, user, limit):
        self.client.force_authenticate(user=user)
        for idx in range(limit):
            res = self.client.get("/users/profile/")
            self.assertNotEqual(
                res.status_code,
                status.HTTP_429_TOO_MANY_REQUESTS,
                msg=f"{user.role} throttled early at request {idx + 1}/{limit}",
            )
        blocked = self.client.get("/users/profile/")
        self.assertEqual(blocked.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

    def test_role_hourly_throttle_limits(self):
        self._assert_limit(self.student, 50)
        self._assert_limit(self.teacher, 100)
        self._assert_limit(self.librarian, 100)
        self._assert_limit(self.management, 200)
        self._assert_limit(self.principal, 200)


class NoticeVisibilityAndReadStateTests(TestCase):
    def setUp(self):
        from django.core.cache import cache
        from Management.models import Notice

        cache.clear()
        self.client = APIClient()
        self.student3 = User.objects.create_user(username="student3_test", password="Password123!", role="STUDENT")
        self.teacher = User.objects.create_user(username="teacher_notice_test", password="Password123!", role="TEACHER")
        self.notice1 = Notice.objects.create(title="Holiday", description="Dussehra holiday tomorrow.", is_active=True)
        self.notice2 = Notice.objects.create(title="NCC", description="NCC selection tomorrow.", is_active=True)

    def tearDown(self):
        from django.core.cache import cache

        cache.clear()

    def test_student_sees_active_notices_and_per_user_mark_read(self):
        self.client.force_authenticate(user=self.student3)
        res = self.client.get("/users/notices/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 2)
        self.assertTrue(all(item["is_read"] is False for item in res.data))

        # Mark one notice read -> 1 unread remains
        mark_one = self.client.post("/users/notices/mark-read/", {"notice_id": self.notice1.id})
        self.assertEqual(mark_one.status_code, status.HTTP_200_OK)
        self.assertEqual(mark_one.data["unread_count"], 1)

        # Mark all read -> 0 unread remain for student3
        mark_all = self.client.post("/users/notices/mark-read/", {"mark_all": True})
        self.assertEqual(mark_all.status_code, status.HTTP_200_OK)
        self.assertEqual(mark_all.data["unread_count"], 0)

        res_after = self.client.get("/users/notices/")
        self.assertEqual(res_after.status_code, status.HTTP_200_OK)
        self.assertTrue(all(item["is_read"] is True for item in res_after.data))

        # Teacher still sees both notices as unread
        self.client.force_authenticate(user=self.teacher)
        res_teacher = self.client.get("/users/notices/")
        self.assertEqual(res_teacher.status_code, status.HTTP_200_OK)
        self.assertTrue(all(item["is_read"] is False for item in res_teacher.data))


class DemoPrincipalAndPasswordLockTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_init_demo_accounts_creates_separate_principal_and_private_superuser(self):
        import os
        from io import StringIO
        from unittest.mock import patch
        from django.core.management import call_command

        out = StringIO()
        with patch.dict(
            os.environ,
            {
                "DEMO_PRINCIPAL_USERNAME": "principal_demo",
                "DEMO_PRINCIPAL_EMAIL": "principal_demo@drishya.edu",
                "DEMO_PRINCIPAL_PASSWORD": "PrincipalPassword#123",
                "ADMIN_SUPERUSER_USERNAME": "private_admin",
                "ADMIN_SUPERUSER_EMAIL": "admin@drishya.local",
                "ADMIN_SUPERUSER_PASSWORD": "PrivateAdminPassword#123",
            },
        ):
            call_command("init_demo_accounts", stdout=out)

        principal = User.objects.get(username="principal_demo")
        self.assertEqual(principal.role, "PRINCIPAL")
        self.assertFalse(principal.is_superuser)
        self.assertFalse(principal.is_staff)
        self.assertTrue(principal.check_password("PrincipalPassword#123"))

        admin_user = User.objects.get(username="private_admin")
        self.assertEqual(admin_user.role, "MANAGEMENT")
        self.assertTrue(admin_user.is_superuser)
        self.assertTrue(admin_user.is_staff)

        # Principal account password cannot be changed via change-password, forgot-password, or reset-password
        self.client.force_authenticate(user=principal)
        res_change = self.client.post("/users/change-password/", {
            "current_password": "PrincipalPassword#123",
            "new_password": "AnotherStrongPassword#99",
            "confirm_password": "AnotherStrongPassword#99",
        })
        self.assertEqual(res_change.status_code, status.HTTP_403_FORBIDDEN)

        self.client.force_authenticate(user=None)
        res_forgot = self.client.post("/users/forgot-password/", {"email": "principal_demo@drishya.edu"})
        self.assertEqual(res_forgot.status_code, status.HTTP_403_FORBIDDEN)

        from django.contrib.auth.tokens import default_token_generator
        from django.utils.encoding import force_bytes
        from django.utils.http import urlsafe_base64_encode

        uid = urlsafe_base64_encode(force_bytes(principal.pk))
        token = default_token_generator.make_token(principal)
        res_reset = self.client.post("/users/reset-password/", {
            "uid": uid,
            "token": token,
            "new_password": "AnotherStrongPassword#99",
            "confirm_password": "AnotherStrongPassword#99",
        })
        self.assertEqual(res_reset.status_code, status.HTTP_403_FORBIDDEN)

        principal.refresh_from_db()
        self.assertTrue(principal.check_password("PrincipalPassword#123"))


class BaseUserRegistrationSerializerTests(TestCase):
    def setUp(self):
        from datetime import date
        self.today = date.today().isoformat()
        self.class_sec = ClassSection.objects.create(standard="10th Grade", section="Z")

    def _staff_payload(self, **overrides):
        data = {
            "role": "TEACHER",
            "username": "base_teacher_1",
            "email": "BaseTeacher1@Drishya.edu",
            "first_name": "Asha",
            "last_name": "Verma",
            "password1": "StrongPass#2026",
            "password2": "StrongPass#2026",
            "contact_number": "9876543210",
            "blood_group": "O+",
            "gender": "Female",
            "dob": "1995-05-10",
            "father_name": "Ramesh Verma",
            "mother_name": "Sunita Verma",
            "address": "12 Park Road",
            "joining_date": self.today,
            "employee_id": "EMP-BASE-01",
            "year_of_experience": 3,
            "qualification": "M.Sc",
        }
        data.update(overrides)
        return data

    def _student_payload(self, **overrides):
        data = {
            "username": "base_student_1",
            "email": "BaseStudent1@Drishya.edu",
            "first_name": "Rohan",
            "last_name": "Mehta",
            "password1": "StrongPass#2026",
            "password2": "StrongPass#2026",
            "contact_number": "9876500000",
            "blood_group": "A+",
            "gender": "Male",
            "dob": "2010-08-15",
            "father_name": "Vikram Mehta",
            "mother_name": "Priya Mehta",
            "address": "45 Lake View",
            "admission_number": "ADM-BASE-01",
            "class_section": self.class_sec.id,
        }
        data.update(overrides)
        return data

    def test_all_serializers_inherit_base_user_registration(self):
        from Users.serializers import BaseUserRegistrationSerializer
        from Management.serializers import StaffRegisterSerializer
        from Student.serializers import StudentRegisterSerializer
        from Teacher.serializers import TeacherRegisterSerializer
        from Library.serializers import LibrarianRegisterSerializer

        for cls in (
            StaffRegisterSerializer,
            StudentRegisterSerializer,
            TeacherRegisterSerializer,
            LibrarianRegisterSerializer,
        ):
            self.assertTrue(issubclass(cls, BaseUserRegistrationSerializer))

    def test_mandatory_fields_enforced_for_all_roles(self):
        from Management.serializers import StaffRegisterSerializer
        from Student.serializers import StudentRegisterSerializer
        from Teacher.serializers import TeacherRegisterSerializer
        from Library.serializers import LibrarianRegisterSerializer

        required_fields = ("username", "first_name", "last_name", "password1", "password2")
        configs = [
            (StaffRegisterSerializer, self._staff_payload(role="MANAGEMENT_STAFF", employee_id="EMP-M1")),
            (StaffRegisterSerializer, self._staff_payload(role="TEACHER", employee_id="EMP-T1")),
            (StaffRegisterSerializer, self._staff_payload(role="LIBRARIAN", employee_id="EMP-L1")),
            (TeacherRegisterSerializer, self._staff_payload(employee_id="EMP-T2")),
            (LibrarianRegisterSerializer, self._staff_payload(employee_id="EMP-L2")),
            (StudentRegisterSerializer, self._student_payload()),
        ]
        for ser_cls, base_data in configs:
            for field in required_fields:
                payload = dict(base_data)
                payload[field] = "   " if field.startswith("password") else ""
                ser = ser_cls(data=payload)
                self.assertFalse(ser.is_valid(), f"{ser_cls.__name__} allowed blank {field}")
                self.assertIn(field, ser.errors)

            # Password mismatch rejected under password2
            mismatch = dict(base_data, password2="Different#2026")
            ser = ser_cls(data=mismatch)
            self.assertFalse(ser.is_valid())
            self.assertIn("password2", ser.errors)

    def test_valid_creation_and_duplicate_checks(self):
        from Management.serializers import StaffRegisterSerializer
        from Student.serializers import StudentRegisterSerializer
        from Teacher.serializers import TeacherRegisterSerializer
        from Library.serializers import LibrarianRegisterSerializer

        # Student creation
        s_ser = StudentRegisterSerializer(data=self._student_payload())
        self.assertTrue(s_ser.is_valid(), s_ser.errors)
        student = s_ser.save()
        self.assertEqual(student.user.role, "STUDENT")
        self.assertEqual(student.user.first_name, "Rohan")
        self.assertEqual(student.user.last_name, "Mehta")
        self.assertEqual(student.user.email, "basestudent1@drishya.edu")
        self.assertTrue(student.user.check_password("StrongPass#2026"))

        # Case-insensitive duplicate username/email blocked
        dup_ser = StudentRegisterSerializer(
            data=self._student_payload(
                username="BASE_STUDENT_1",
                email="BASESTUDENT1@DRISHYA.EDU",
                admission_number="ADM-BASE-02",
            )
        )
        self.assertFalse(dup_ser.is_valid())
        self.assertIn("username", dup_ser.errors)
        self.assertIn("email", dup_ser.errors)

        # Management staff creation via StaffRegisterSerializer
        m_ser = StaffRegisterSerializer(
            data=self._staff_payload(
                role="MANAGEMENT_STAFF",
                username="base_mgmt_1",
                email="basemgmt1@drishya.edu",
                employee_id="EMP-BASE-M1",
            )
        )
        self.assertTrue(m_ser.is_valid(), m_ser.errors)
        mgmt = m_ser.save()
        self.assertEqual(mgmt["user"].role, "MANAGEMENT")
        self.assertEqual(mgmt["profile"].management_level, "STAFF")

        # Teacher creation via TeacherRegisterSerializer
        t_ser = TeacherRegisterSerializer(
            data=self._staff_payload(
                username="base_teacher_2",
                email="baseteacher2@drishya.edu",
                employee_id="EMP-BASE-T2",
            )
        )
        self.assertTrue(t_ser.is_valid(), t_ser.errors)
        teacher = t_ser.save()
        self.assertEqual(teacher.user.role, "TEACHER")

        # Librarian creation via LibrarianRegisterSerializer
        l_ser = LibrarianRegisterSerializer(
            data=self._staff_payload(
                username="base_lib_1",
                email="baselib1@drishya.edu",
                employee_id="EMP-BASE-L1",
            )
        )
        self.assertTrue(l_ser.is_valid(), l_ser.errors)
        librarian = l_ser.save()
        self.assertEqual(librarian.user.role, "LIBRARIAN")

    def test_management_head_can_register_staff_teacher_librarian_and_student(self):
        from Management.models import ManagementProfile

        head_user = User.objects.create_user(
            username="head_registrar",
            email="head_registrar@drishya.edu",
            first_name="Head",
            last_name="Admin",
            password="StrongPass#2026",
            role="MANAGEMENT",
            is_active=True,
        )
        ManagementProfile.objects.create(
            user=head_user,
            employee_id="EMP-HEAD-REG",
            joining_date=self.today,
            qualification="MBA",
            management_level="HEAD",
        )

        client = APIClient()
        client.force_authenticate(user=head_user)

        for idx, role in enumerate(("MANAGEMENT_STAFF", "TEACHER", "LIBRARIAN"), start=1):
            res = client.post(
                "/management/register-staff/",
                self._staff_payload(
                    role=role,
                    username=f"head_created_{idx}",
                    email=f"head_created_{idx}@drishya.edu",
                    employee_id=f"EMP-HC-{idx}",
                ),
            )
            self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)

        # Head Management still cannot appoint another Head Management
        res_head = client.post(
            "/management/register-staff/",
            self._staff_payload(
                role="MANAGEMENT_HEAD",
                username="head_blocked",
                email="head_blocked@drishya.edu",
                employee_id="EMP-HC-BLK",
            ),
        )
        self.assertEqual(res_head.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("role", res_head.data)

        # Head Management can register students
        res_student = client.post(
            "/management/register-student/",
            self._student_payload(
                username="head_student_1",
                email="head_student_1@drishya.edu",
                admission_number="ADM-HC-1",
            ),
        )
        self.assertEqual(res_student.status_code, status.HTTP_201_CREATED, res_student.data)

    def test_management_superuser_without_profile_can_register_staff_and_student(self):
        superuser = User.objects.create_superuser(
            username="mgmt_super",
            email="mgmt_super@drishya.edu",
            password="StrongPass#2026",
            role="MANAGEMENT",
        )
        client = APIClient()
        client.force_authenticate(user=superuser)

        for idx, role in enumerate(("MANAGEMENT_STAFF", "TEACHER", "LIBRARIAN"), start=1):
            res = client.post(
                "/management/register-staff/",
                self._staff_payload(
                    role=role,
                    username=f"super_created_{idx}",
                    email=f"super_created_{idx}@drishya.edu",
                    employee_id=f"EMP-SC-{idx}",
                ),
            )
            self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)

        # Still cannot register Head Management (Principal-only)
        res_head = client.post(
            "/management/register-staff/",
            self._staff_payload(
                role="MANAGEMENT_HEAD",
                username="super_blocked_head",
                email="super_blocked_head@drishya.edu",
                employee_id="EMP-SC-BLK",
            ),
        )
        self.assertEqual(res_head.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("role", res_head.data)

        res_student = client.post(
            "/management/register-student/",
            self._student_payload(
                username="super_student_1",
                email="super_student_1@drishya.edu",
                admission_number="ADM-SC-1",
            ),
        )
        self.assertEqual(res_student.status_code, status.HTTP_201_CREATED, res_student.data)

        # Non-superuser MANAGEMENT without a ManagementProfile stays blocked
        no_prof = User.objects.create_user(
            username="mgmt_noprof",
            email="mgmt_noprof@drishya.edu",
            password="StrongPass#2026",
            role="MANAGEMENT",
        )
        client.force_authenticate(user=no_prof)
        res_denied = client.post(
            "/management/register-staff/",
            self._staff_payload(
                role="TEACHER",
                username="noprof_blocked",
                email="noprof_blocked@drishya.edu",
                employee_id="EMP-NP-1",
            ),
        )
        self.assertEqual(res_denied.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("role", res_denied.data)

    def test_notice_posting_permissions_head_staff_superuser_and_principal(self):
        from Management.models import ManagementProfile

        head_user = User.objects.create_user(
            username="notice_head", email="notice_head@drishya.edu", password="StrongPass#2026", role="MANAGEMENT"
        )
        ManagementProfile.objects.create(
            user=head_user, employee_id="EMP-NH-1", joining_date=self.today, qualification="MBA", management_level="HEAD"
        )
        staff_user = User.objects.create_user(
            username="notice_staff", email="notice_staff@drishya.edu", password="StrongPass#2026", role="MANAGEMENT"
        )
        ManagementProfile.objects.create(
            user=staff_user, employee_id="EMP-NS-1", joining_date=self.today, qualification="BBA", management_level="STAFF"
        )
        super_user = User.objects.create_superuser(
            username="notice_super", email="notice_super@drishya.edu", password="StrongPass#2026", role="MANAGEMENT"
        )
        principal_user = User.objects.create_user(
            username="notice_prin", email="notice_prin@drishya.edu", password="StrongPass#2026", role="PRINCIPAL"
        )
        teacher_user = User.objects.create_user(
            username="notice_teacher", email="notice_teacher@drishya.edu", password="StrongPass#2026", role="TEACHER"
        )
        no_prof_user = User.objects.create_user(
            username="notice_noprof", email="notice_noprof@drishya.edu", password="StrongPass#2026", role="MANAGEMENT"
        )

        client = APIClient()
        for actor in (head_user, staff_user, super_user, principal_user):
            client.force_authenticate(user=actor)
            res = client.post(
                "/management/notices/",
                {"title": f"Notice by {actor.username}", "description": "Details", "is_active": True},
            )
            self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)

        for denied in (teacher_user, no_prof_user):
            client.force_authenticate(user=denied)
            res = client.post(
                "/management/notices/",
                {"title": "Blocked Notice", "description": "Details", "is_active": True},
            )
            self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_only_superuser_can_change_principal_password(self):
        from django.contrib import admin
        from django.core.exceptions import PermissionDenied
        from django.test import RequestFactory

        principal = User.objects.create_user(
            username="prin_pw_test",
            email="prin_pw@drishya.edu",
            password="Principal@123",
            role="PRINCIPAL",
        )
        superuser = User.objects.create_superuser(
            username="super_pw_test",
            email="super_pw@drishya.edu",
            password="SuperPass#2026",
            role="MANAGEMENT",
        )
        staff_admin = User.objects.create_user(
            username="staff_admin_pw",
            email="staff_admin_pw@drishya.edu",
            password="StaffPass#2026",
            role="MANAGEMENT",
            is_staff=True,
            is_superuser=False,
        )

        client = APIClient()
        payload = {
            "new_password": "UpdatedPrincipal#2027",
            "confirm_password": "UpdatedPrincipal#2027",
        }

        # Principal and non-superuser staff cannot change Principal's password via API
        for blocked in (principal, staff_admin):
            client.force_authenticate(user=blocked)
            res = client.post("/users/principal/change-password/", payload)
            self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

        # Principal cannot change own password via /users/change-password/
        client.force_authenticate(user=principal)
        res_self = client.post(
            "/users/change-password/",
            {"current_password": "Principal@123", **payload},
        )
        self.assertEqual(res_self.status_code, status.HTTP_403_FORBIDDEN)

        # Non-superuser is_staff admin is blocked in Django Admin password change view
        rf = RequestFactory()
        req = rf.get(f"/admin/Users/user/{principal.pk}/password/")
        req.user = staff_admin
        user_admin = admin.site._registry[User]
        with self.assertRaises(PermissionDenied):
            user_admin.user_change_password(req, str(principal.pk))

        # Superuser CAN change Principal's password via API
        client.force_authenticate(user=superuser)
        res_ok = client.post("/users/principal/change-password/", payload)
        self.assertEqual(res_ok.status_code, status.HTTP_200_OK, res_ok.data)
        principal.refresh_from_db()
        self.assertTrue(principal.check_password("UpdatedPrincipal#2027"))
