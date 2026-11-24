from datetime import timedelta, date
from decimal import Decimal
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from Users.models import User
from Management.models import ClassSection, Subject, TeacherClassSubject
from Teacher.models import TeacherProfile
from Student.models import StudentProfile
from Attendance.models import (
    AttendanceSettings,
    AttendancePeriodConfig,
    TeacherAttendancePermission,
    AttendanceSession,
    AttendanceRecord,
    AttendanceAuditLog,
    StudentCodeAttempt,
)


class AttendanceAppTests(TestCase):
    def setUp(self):
        self.client = APIClient()

        # 1. Create ClassSections
        self.class1 = ClassSection.objects.create(standard="10th Grade", section="A")
        self.class2 = ClassSection.objects.create(standard="10th Grade", section="B")

        # 2. Create Principal
        self.principal_user = User.objects.create_user(
            username="principal_test",
            password="Password123!",
            role="PRINCIPAL",
            first_name="Principal",
            last_name="User"
        )

        # 3. Create Management
        self.management_user = User.objects.create_user(
            username="mgmt_test",
            password="Password123!",
            role="MANAGEMENT",
            first_name="Management",
            last_name="User"
        )

        # 4. Create Teachers
        self.teacher1_user = User.objects.create_user(
            username="teacher1_test",
            password="Password123!",
            role="TEACHER",
            first_name="Alice",
            last_name="Teacher"
        )
        self.teacher1_profile = TeacherProfile.objects.create(
            user=self.teacher1_user,
            employee_id="T001",
            qualification="M.Sc B.Ed",
            joining_date=date(2020, 1, 1)
        )
        # Assign teacher 1 as class teacher of class1
        self.class1.class_teacher = self.teacher1_profile
        self.class1.save()

        self.teacher2_user = User.objects.create_user(
            username="teacher2_test",
            password="Password123!",
            role="TEACHER",
            first_name="Bob",
            last_name="Teacher"
        )
        self.teacher2_profile = TeacherProfile.objects.create(
            user=self.teacher2_user,
            employee_id="T002",
            qualification="M.A B.Ed",
            joining_date=date(2021, 1, 1)
        )
        # Teacher 2 is class teacher of class2
        self.class2.class_teacher = self.teacher2_profile
        self.class2.save()

        # 5. Create Students
        self.student1_user = User.objects.create_user(
            username="student1_test",
            password="Password123!",
            role="STUDENT",
            first_name="Charlie",
            last_name="Student"
        )
        self.student1_profile = StudentProfile.objects.create(
            user=self.student1_user,
            admission_number="ADM001",
            class_section=self.class1
        )

        self.student2_user = User.objects.create_user(
            username="student2_test",
            password="Password123!",
            role="STUDENT",
            first_name="Diana",
            last_name="Student"
        )
        self.student2_profile = StudentProfile.objects.create(
            user=self.student2_user,
            admission_number="ADM002",
            class_section=self.class2
        )

        # 6. Initialize default AttendanceSettings
        self.settings = AttendanceSettings.get_settings()
        self.settings.attendance_mode = "CLASS_TEACHER"
        self.settings.code_validity_minutes = 10
        self.settings.allow_student_checkin = True
        self.settings.low_attendance_threshold = Decimal("75.00")
        self.settings.save()

    # -------------------------------------------------------------------------
    # Settings & Configuration Tests
    # -------------------------------------------------------------------------
    def test_management_can_view_and_update_settings(self):
        self.client.force_authenticate(user=self.management_user)
        res = self.client.get("/attendance/management/settings/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["attendance_mode"], "CLASS_TEACHER")

        # Update to EVERY_PERIOD
        patch_res = self.client.patch("/attendance/management/settings/", {
            "attendance_mode": "EVERY_PERIOD",
            "low_attendance_threshold": "80.00"
        })
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.data["attendance_mode"], "EVERY_PERIOD")
        self.assertEqual(patch_res.data["low_attendance_threshold"], "80.00")

    def test_teacher_cannot_update_settings(self):
        self.client.force_authenticate(user=self.teacher1_user)
        res = self.client.patch("/attendance/management/settings/", {"attendance_mode": "EVERY_PERIOD"})
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_student_cannot_access_management_endpoints(self):
        self.client.force_authenticate(user=self.student1_user)
        res = self.client.get("/attendance/management/settings/")
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    # -------------------------------------------------------------------------
    # Mode B: Class-Teacher Attendance Session Creation & Restrictions
    # -------------------------------------------------------------------------
    def test_class_teacher_can_create_session(self):
        self.client.force_authenticate(user=self.teacher1_user)
        res = self.client.post("/attendance/teacher/sessions/", {
            "class_section": self.class1.id,
            "enable_code": True
        })
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data["class_section"], self.class1.id)
        self.assertEqual(res.data["status"], "OPEN")
        self.assertTrue(len(res.data["code"]) > 0)

    def test_unauthorized_teacher_denied_session_creation(self):
        # Teacher 2 is NOT class teacher of class1
        self.client.force_authenticate(user=self.teacher2_user)
        res = self.client.post("/attendance/teacher/sessions/", {
            "class_section": self.class1.id,
            "enable_code": True
        })
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_duplicate_session_prevention(self):
        self.client.force_authenticate(user=self.teacher1_user)
        res1 = self.client.post("/attendance/teacher/sessions/", {
            "class_section": self.class1.id,
            "date": "2026-10-25"
        })
        self.assertEqual(res1.status_code, status.HTTP_201_CREATED)

        # Second attempt for same class and date
        res2 = self.client.post("/attendance/teacher/sessions/", {
            "class_section": self.class1.id,
            "date": "2026-10-25"
        })
        self.assertEqual(res2.status_code, status.HTTP_409_CONFLICT)

    # -------------------------------------------------------------------------
    # Mode A: Every-Period Attendance Tests
    # -------------------------------------------------------------------------
    def test_every_period_session_creation_and_uniqueness(self):
        self.settings.attendance_mode = "EVERY_PERIOD"
        self.settings.save()

        self.client.force_authenticate(user=self.teacher1_user)
        # Create session for period 1
        res1 = self.client.post("/attendance/teacher/sessions/", {
            "class_section": self.class1.id,
            "date": "2026-10-25",
            "period": 1
        })
        self.assertEqual(res1.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res1.data["period"], 1)

        # Duplicate for same period rejected
        res_dup = self.client.post("/attendance/teacher/sessions/", {
            "class_section": self.class1.id,
            "date": "2026-10-25",
            "period": 1
        })
        self.assertEqual(res_dup.status_code, status.HTTP_409_CONFLICT)

        # Period 2 succeeds
        res2 = self.client.post("/attendance/teacher/sessions/", {
            "class_section": self.class1.id,
            "date": "2026-10-25",
            "period": 2
        })
        self.assertEqual(res2.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res2.data["period"], 2)

    # -------------------------------------------------------------------------
    # Student Code-Based Self-Check-in Tests
    # -------------------------------------------------------------------------
    def test_student_code_submission_success(self):
        self.client.force_authenticate(user=self.teacher1_user)
        session_res = self.client.post("/attendance/teacher/sessions/", {
            "class_section": self.class1.id,
            "enable_code": True
        })
        code = session_res.data["code"]

        # Student 1 (in class1) submits code
        self.client.force_authenticate(user=self.student1_user)
        submit_res = self.client.post("/attendance/student/submit-code/", {"code": code})
        self.assertEqual(submit_res.status_code, status.HTTP_200_OK)
        self.assertIn("successfully", submit_res.data["message"].lower())

        # Verify AttendanceRecord created
        record = AttendanceRecord.objects.get(session_id=session_res.data["id"], student=self.student1_profile)
        self.assertEqual(record.status, "PRESENT")
        self.assertEqual(record.source, "STUDENT_CODE")

    def test_student_from_different_class_cannot_use_code(self):
        self.client.force_authenticate(user=self.teacher1_user)
        session_res = self.client.post("/attendance/teacher/sessions/", {
            "class_section": self.class1.id,
            "enable_code": True
        })
        code = session_res.data["code"]

        # Student 2 is in class 2, should be rejected
        self.client.force_authenticate(user=self.student2_user)
        submit_res = self.client.post("/attendance/student/submit-code/", {"code": code})
        self.assertEqual(submit_res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_expired_code_submission_rejected(self):
        session = AttendanceSession.objects.create(
            class_section=self.class1,
            date=timezone.now().date(),
            session_type="CLASS_TEACHER",
            created_by=self.teacher1_user,
            code="EXPIRE",
            code_expires_at=timezone.now() - timedelta(minutes=5),
            status="OPEN"
        )
        self.client.force_authenticate(user=self.student1_user)
        res = self.client.post("/attendance/student/submit-code/", {"code": "EXPIRE"})
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_rate_limiting_on_repeated_failed_attempts(self):
        self.client.force_authenticate(user=self.student1_user)
        for _ in range(5):
            self.client.post("/attendance/student/submit-code/", {"code": "WRONG1"})

        # 6th attempt should trigger rate limiting error
        res = self.client.post("/attendance/student/submit-code/", {"code": "WRONG1"})
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("too many failed attempts", res.data["error"].lower())

    # -------------------------------------------------------------------------
    # Manual Attendance & Finalization
    # -------------------------------------------------------------------------
    def test_manual_attendance_and_finalization(self):
        session = AttendanceSession.objects.create(
            class_section=self.class1,
            date=timezone.now().date(),
            session_type="CLASS_TEACHER",
            created_by=self.teacher1_user,
            status="OPEN"
        )

        self.client.force_authenticate(user=self.teacher1_user)
        res = self.client.post(f"/attendance/teacher/sessions/{session.id}/manual-records/", {
            "records": [
                {"student_id": self.student1_profile.id, "status": "LATE", "correction_reason": "Bus delayed"}
            ],
            "finalize": True
        }, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        session.refresh_from_db()
        self.assertEqual(session.status, "FINALIZED")
        record = AttendanceRecord.objects.get(session=session, student=self.student1_profile)
        self.assertEqual(record.status, "LATE")

    # -------------------------------------------------------------------------
    # Session Reopening & Audit Logs
    # -------------------------------------------------------------------------
    def test_management_can_reopen_finalized_session(self):
        session = AttendanceSession.objects.create(
            class_section=self.class1,
            date=timezone.now().date(),
            session_type="CLASS_TEACHER",
            created_by=self.teacher1_user,
            status="FINALIZED"
        )
        self.client.force_authenticate(user=self.management_user)
        res = self.client.post(f"/attendance/management/sessions/{session.id}/reopen/", {
            "reason": "Need to correct medical absence certificate"
        })
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        session.refresh_from_db()
        self.assertEqual(session.status, "OPEN")
        self.assertEqual(session.reopen_reason, "Need to correct medical absence certificate")

        # Verify audit log was created
        log = AttendanceAuditLog.objects.filter(session=session, action="SESSION_REOPENED").first()
        self.assertIsNotNone(log)
        self.assertEqual(log.actor, self.management_user)

    # -------------------------------------------------------------------------
    # Principal & Management School-Wide Visibility
    # -------------------------------------------------------------------------
    def test_principal_has_school_wide_search_and_history(self):
        self.client.force_authenticate(user=self.principal_user)

        # Search any student without knowing class
        res = self.client.get("/attendance/principal/students/?search=Charlie")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 1)
        self.assertEqual(res.data[0]["admission_number"], "ADM001")

        # Student history
        history_res = self.client.get(f"/attendance/principal/students/{self.student1_profile.id}/history/")
        self.assertEqual(history_res.status_code, status.HTTP_200_OK)
        self.assertEqual(history_res.data["student"]["admission_number"], "ADM001")

    # -------------------------------------------------------------------------
    # Teacher Scoped Access vs School-Wide Read Access
    # -------------------------------------------------------------------------
    def test_teacher_scoped_to_assigned_classes_by_default(self):
        self.client.force_authenticate(user=self.teacher1_user)

        # Student 2 is in class 2 (not taught by teacher 1)
        res = self.client.get(f"/attendance/teacher/students/{self.student2_profile.id}/history/")
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_teacher_granted_school_wide_read_access(self):
        # Grant teacher 1 school-wide read access
        perm, _ = TeacherAttendancePermission.objects.get_or_create(teacher=self.teacher1_profile)
        perm.has_school_wide_read_access = True
        perm.save()

        self.client.force_authenticate(user=self.teacher1_user)
        res = self.client.get(f"/attendance/teacher/students/{self.student2_profile.id}/history/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["student"]["admission_number"], "ADM002")

    # -------------------------------------------------------------------------
    # Student Isolation & Privacy
    # -------------------------------------------------------------------------
    def test_student_can_only_view_own_summary(self):
        self.client.force_authenticate(user=self.student1_user)
        res = self.client.get("/attendance/student/my-summary/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["admission_number"], "ADM001")

    # -------------------------------------------------------------------------
    # Attendance Percentage Calculation Formula
    # -------------------------------------------------------------------------
    def test_attendance_percentage_calculation(self):
        # 10 sessions: 7 Present, 2 Late, 1 Absent
        # If Late weight is 100%, 7 + 2 = 9 / 10 = 90%
        # If Late weight is 50%, 7 + 1 = 8 / 10 = 80%
        self.settings.late_credit_percentage = Decimal("50.00")
        self.settings.save()

        for i in range(10):
            sess = AttendanceSession.objects.create(
                class_section=self.class1,
                date=date(2026, 10, i + 1),
                session_type="CLASS_TEACHER",
                created_by=self.teacher1_user,
                status="FINALIZED"
            )
            if i < 7:
                st = "PRESENT"
            elif i < 9:
                st = "LATE"
            else:
                st = "ABSENT"

            AttendanceRecord.objects.create(
                session=sess,
                student=self.student1_profile,
                status=st
            )

        self.client.force_authenticate(user=self.student1_user)
        res = self.client.get("/attendance/student/my-summary/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["stats"]["total_applicable_sessions"], 10)
        self.assertEqual(res.data["stats"]["present_count"], 7)
        self.assertEqual(res.data["stats"]["late_count"], 2)
        self.assertEqual(res.data["stats"]["absent_count"], 1)
        self.assertEqual(res.data["stats"]["attendance_percentage"], 80.0)

    # -------------------------------------------------------------------------
    # CSV Export Permissions
    # -------------------------------------------------------------------------
    def test_export_permissions(self):
        # Principal can export
        self.client.force_authenticate(user=self.principal_user)
        p_res = self.client.get("/attendance/principal/export/")
        self.assertEqual(p_res.status_code, status.HTTP_200_OK)
        self.assertEqual(p_res["Content-Type"], "text/csv; charset=utf-8")

        # Teacher without export permission gets 403
        self.client.force_authenticate(user=self.teacher1_user)
        t_res = self.client.get("/attendance/teacher/export/")
        self.assertEqual(t_res.status_code, status.HTTP_403_FORBIDDEN)

        # Grant teacher export permission
        perm, _ = TeacherAttendancePermission.objects.get_or_create(teacher=self.teacher1_profile)
        perm.can_export_attendance = True
        perm.save()

        t_res2 = self.client.get("/attendance/teacher/export/")
        self.assertEqual(t_res2.status_code, status.HTTP_200_OK)
        self.assertEqual(t_res2["Content-Type"], "text/csv; charset=utf-8")
