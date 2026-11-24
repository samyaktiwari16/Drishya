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

    def test_principal_cannot_toggle_others_active(self):
        # Principal only deactivates management head
        self.client.force_authenticate(user=self.principal_user)
        res_staff = self.client.post(f"/users/staff/{self.staff_user.id}/toggle-active/")
        self.assertEqual(res_staff.status_code, status.HTTP_403_FORBIDDEN)

        res_teacher = self.client.post(f"/users/staff/{self.teacher_user.id}/toggle-active/")
        self.assertEqual(res_teacher.status_code, status.HTTP_403_FORBIDDEN)

        res_librarian = self.client.post(f"/users/staff/{self.librarian_user.id}/toggle-active/")
        self.assertEqual(res_librarian.status_code, status.HTTP_403_FORBIDDEN)

        res_student = self.client.post(f"/users/staff/{self.student_user.id}/toggle-active/")
        self.assertEqual(res_student.status_code, status.HTTP_403_FORBIDDEN)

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
