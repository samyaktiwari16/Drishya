from io import StringIO

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from Library.models import Book, LibrarianProfile
from Management.models import ClassSection, ManagementProfile, Notice, Subject
from Principal.models import PrincipalProfile
from Student.models import StudentProfile
from Teacher.models import TeacherProfile

User = get_user_model()


class PrincipalAppTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        today = timezone.localdate()

        out = StringIO()
        call_command(
            "create_principal",
            "--username", "prin_shell",
            "--email", "prin_shell@drishya.edu",
            "--password", "PrinSecure#2026",
            "--noinput",
            stdout=out,
        )
        self.principal = User.objects.get(username="prin_shell")

        self.admin = User.objects.create_superuser(
            username="private_db_admin",
            email="dbadmin@drishya.local",
            password="AdminPassword#2026",
            role="MANAGEMENT",
        )

        self.head_user = User.objects.create_user(
            username="head_mgr", email="head@drishya.edu", password="Password123!", role="MANAGEMENT"
        )
        self.head_profile = ManagementProfile.objects.create(
            user=self.head_user, employee_id="M-HEAD-1", management_level="HEAD", qualification="MBA", joining_date=today
        )

        self.staff_user = User.objects.create_user(
            username="staff_mgr", email="staff@drishya.edu", password="Password123!", role="MANAGEMENT"
        )
        self.staff_profile = ManagementProfile.objects.create(
            user=self.staff_user, employee_id="M-STAFF-1", management_level="STAFF", qualification="BBA", joining_date=today
        )

        self.teacher_user = User.objects.create_user(
            username="teach_p", email="teach@drishya.edu", password="Password123!", role="TEACHER"
        )
        self.teacher_profile = TeacherProfile.objects.create(
            user=self.teacher_user, employee_id="T-P-1", qualification="M.Sc", joining_date=today
        )

        self.librarian_user = User.objects.create_user(
            username="lib_p", email="lib@drishya.edu", password="Password123!", role="LIBRARIAN"
        )
        self.librarian_profile = LibrarianProfile.objects.create(
            user=self.librarian_user, employee_id="L-P-1", qualification="M.Lib", joining_date=today
        )

        self.class_sec = ClassSection.objects.create(standard="10", section="A", class_teacher=self.teacher_profile)
        self.subject = Subject.objects.create(name="Mathematics", code="MATH-P1")
        self.student_user = User.objects.create_user(
            username="stud_p", email="stud@drishya.edu", password="Password123!", role="STUDENT"
        )
        self.student_profile = StudentProfile.objects.create(
            user=self.student_user, admission_number="ADM-P1", class_section=self.class_sec, admission_date=today
        )

        Notice.objects.create(title="School Assembly", description="Tomorrow 8 AM", created_by=self.head_profile)
        Book.objects.create(title="Physics Vol 1", author="HC Verma", total_copies=10, available_copies=7)

    def test_create_principal_shell_command_creates_normal_account(self):
        self.assertEqual(self.principal.role, "PRINCIPAL")
        self.assertFalse(self.principal.is_superuser)
        self.assertFalse(self.principal.is_staff)
        self.assertTrue(PrincipalProfile.objects.filter(user=self.principal).exists())

    def test_principal_can_view_dashboard_overview_and_all_users(self):
        self.client.force_authenticate(user=self.principal)

        dash = self.client.get("/principal/dashboard/")
        self.assertEqual(dash.status_code, status.HTTP_200_OK)
        self.assertEqual(dash.data["users"]["management_head"]["total"], 1)
        self.assertEqual(dash.data["users"]["management_staff"]["total"], 1)
        self.assertEqual(dash.data["users"]["teachers"]["total"], 1)
        self.assertEqual(dash.data["users"]["librarians"]["total"], 1)
        self.assertEqual(dash.data["users"]["students"]["total"], 1)
        self.assertEqual(dash.data["library"]["total_copies"], 10)
        self.assertEqual(dash.data["library"]["issued_copies"], 3)

        users_res = self.client.get("/principal/users/")
        self.assertEqual(users_res.status_code, status.HTTP_200_OK)
        usernames = {u["username"] for u in users_res.data["results"]}
        self.assertEqual(usernames, {"head_mgr", "staff_mgr", "teach_p", "lib_p", "stud_p"})
        self.assertNotIn("private_db_admin", usernames)

        overview = self.client.get("/principal/overview/")
        self.assertEqual(overview.status_code, status.HTTP_200_OK)
        self.assertEqual(len(overview.data["classes"]), 1)
        self.assertEqual(len(overview.data["subjects"]), 1)
        self.assertEqual(len(overview.data["notices"]), 1)
        self.assertEqual(len(overview.data["library_books"]), 1)

    def test_principal_can_activate_and_deactivate_all_non_admin_users(self):
        self.client.force_authenticate(user=self.principal)
        targets = [
            (self.head_user, self.head_profile),
            (self.staff_user, self.staff_profile),
            (self.teacher_user, self.teacher_profile),
            (self.librarian_user, self.librarian_profile),
            (self.student_user, self.student_profile),
        ]
        for target_user, target_profile in targets:
            res_off = self.client.post(f"/principal/users/{target_user.id}/toggle-active/", {"is_active": False})
            self.assertEqual(res_off.status_code, status.HTTP_200_OK)
            target_user.refresh_from_db()
            target_profile.refresh_from_db()
            self.assertFalse(target_user.is_active)
            self.assertFalse(target_profile.is_active)

            res_on = self.client.post(f"/principal/users/{target_user.id}/toggle-active/", {"is_active": True})
            self.assertEqual(res_on.status_code, status.HTTP_200_OK)
            target_user.refresh_from_db()
            target_profile.refresh_from_db()
            self.assertTrue(target_user.is_active)
            self.assertTrue(target_profile.is_active)

        # Cannot deactivate self or private superuser
        self.assertEqual(
            self.client.post(f"/principal/users/{self.principal.id}/toggle-active/", {"is_active": False}).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.post(f"/principal/users/{self.admin.id}/toggle-active/", {"is_active": False}).status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_non_principal_blocked_from_principal_app(self):
        for non_prin in (self.head_user, self.staff_user, self.teacher_user, self.librarian_user, self.student_user):
            self.client.force_authenticate(user=non_prin)
            self.assertEqual(self.client.get("/principal/dashboard/").status_code, status.HTTP_403_FORBIDDEN)
            self.assertEqual(self.client.get("/principal/users/").status_code, status.HTTP_403_FORBIDDEN)

    def test_principal_password_cannot_be_changed(self):
        self.client.force_authenticate(user=self.principal)
        res_change = self.client.post("/users/change-password/", {
            "current_password": "PrinSecure#2026",
            "new_password": "NewPassword#9999",
            "confirm_password": "NewPassword#9999",
        })
        self.assertEqual(res_change.status_code, status.HTTP_403_FORBIDDEN)

        self.client.force_authenticate(user=None)
        res_forgot = self.client.post("/users/forgot-password/", {"email": "prin_shell@drishya.edu"})
        self.assertEqual(res_forgot.status_code, status.HTTP_403_FORBIDDEN)
