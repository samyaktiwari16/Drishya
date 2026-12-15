from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from Management.models import (
    ClassSection,
    ManagementProfile,
    Subject,
    TeacherClassSubject,
    Timetable,
)
from Teacher.models import TeacherProfile

User = get_user_model()


class HybridAITimetableAgentTests(TestCase):
    def setUp(self):
        self.client = APIClient()

        self.mgmt_user = User.objects.create_user(
            username="mgmt_tt",
            password="Password123!",
            role="MANAGEMENT",
            is_active=True,
        )
        ManagementProfile.objects.create(
            user=self.mgmt_user,
            employee_id="MGT-TT-01",
            management_level="STAFF",
            qualification="MBA",
            joining_date="2026-01-01",
        )

        self.teacher_user_1 = User.objects.create_user(
            username="rao",
            first_name="Arjun",
            last_name="Rao",
            password="Password123!",
            role="TEACHER",
            is_active=True,
        )
        self.teacher_1 = TeacherProfile.objects.create(
            user=self.teacher_user_1,
            employee_id="TCH-RAO",
            joining_date="2026-01-01",
        )

        self.teacher_user_2 = User.objects.create_user(
            username="sharma",
            first_name="Meera",
            last_name="Sharma",
            password="Password123!",
            role="TEACHER",
            is_active=True,
        )
        self.teacher_2 = TeacherProfile.objects.create(
            user=self.teacher_user_2,
            employee_id="TCH-SHARMA",
            joining_date="2026-01-01",
        )

        self.class_a = ClassSection.objects.create(standard="10th Grade", section="A")
        self.class_b = ClassSection.objects.create(standard="10th Grade", section="B")

        self.physics = Subject.objects.create(name="Physics", code="PHY10")
        self.math = Subject.objects.create(name="Mathematics", code="MTH10")

        self.teacher_1.assigned_subjects.add(self.physics)
        self.teacher_2.assigned_subjects.add(self.math)

        for cls in (self.class_a, self.class_b):
            TeacherClassSubject.objects.create(teacher=self.teacher_1, class_section=cls, subject=self.physics)
            TeacherClassSubject.objects.create(teacher=self.teacher_2, class_section=cls, subject=self.math)

    def test_permissions_and_hallucinated_teacher_rejection(self):
        self.client.force_authenticate(user=self.teacher_user_1)
        self.assertEqual(
            self.client.get("/management/timetable/ai/context/").status_code,
            status.HTTP_403_FORBIDDEN,
        )

        self.client.force_authenticate(user=self.mgmt_user)
        res_unknown = self.client.post(
            "/management/timetable/ai/parse/",
            {"prompt": "5 days, 5 periods for 10-A. Physics 3. Mr. FakeTeacher unavailable Fridays."},
            format="json",
        )
        self.assertEqual(res_unknown.status_code, status.HTTP_200_OK)
        self.assertFalse(res_unknown.data["validation"]["valid"])
        self.assertTrue(
            any("FakeTeacher" in err for err in res_unknown.data["validation"]["errors"])
        )

    def test_full_pipeline_generate_nl_edit_and_publish(self):
        self.client.force_authenticate(user=self.mgmt_user)

        prompt = (
            "5 days, 5 periods per day for 10th Grade - A and 10th Grade - B. "
            "Physics 4, Mathematics 4. "
            "Arjun Rao unavailable Friday, max 4 periods/day."
        )
        res_gen = self.client.post("/management/timetable/ai/generate/", {"prompt": prompt}, format="json")
        self.assertEqual(res_gen.status_code, status.HTTP_200_OK)
        self.assertTrue(res_gen.data["solver_result"]["feasible"])
        assignments = res_gen.data["solver_result"]["assignments"]
        self.assertEqual(len(assignments), 16)  # 2 classes * (4 Physics + 4 Math)

        # Verify zero teacher & class clashes, and Arjun Rao never on FRI
        seen_class_slots = set()
        seen_teacher_slots = set()
        for row in assignments:
            c_key = (row["class_id"], row["day"], row["period"])
            t_key = (row["teacher"], row["day"], row["period"])
            self.assertNotIn(c_key, seen_class_slots)
            self.assertNotIn(t_key, seen_teacher_slots)
            seen_class_slots.add(c_key)
            seen_teacher_slots.add(t_key)
            if "Rao" in row["teacher"]:
                self.assertNotEqual(row["day"], "FRI")

        # Natural-language targeted edit: block Meera Sharma Monday Period 1
        res_edit = self.client.post(
            "/management/timetable/ai/edit/",
            {
                "spec": res_gen.data["spec"],
                "assignments": assignments,
                "instruction": "Move Meera Sharma Monday period 1 elsewhere",
            },
            format="json",
        )
        self.assertEqual(res_edit.status_code, status.HTTP_200_OK)
        self.assertTrue(res_edit.data["solver_result"]["feasible"])
        edited_assignments = res_edit.data["solver_result"]["assignments"]
        for row in edited_assignments:
            if "Sharma" in row["teacher"]:
                self.assertFalse(row["day"] == "MON" and row["period"] == 1)

        # Publish atomically to Timetable table
        res_pub = self.client.post(
            "/management/timetable/ai/publish/",
            {"assignments": edited_assignments},
            format="json",
        )
        self.assertEqual(res_pub.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res_pub.data["saved_count"], 16)
        self.assertEqual(Timetable.objects.count(), 16)

    def test_infeasible_spec_diagnoses_minimal_conflicts(self):
        self.client.force_authenticate(user=self.mgmt_user)
        bad_spec = {
            "days": 2,
            "periodsPerDay": 2,
            "classes": [{"id": "10th Grade - A", "subjects": {"Physics": 4}}],
            "teachers": [
                {
                    "name": "Arjun Rao",
                    "subjects": ["Physics"],
                    "classes": ["10th Grade - A"],
                    "maxPerDay": 1,
                    "unavailable": [],
                }
            ],
        }
        res = self.client.post("/management/timetable/ai/generate/", {"spec": bad_spec}, format="json")
        self.assertEqual(res.status_code, status.HTTP_422_UNPROCESSABLE_ENTITY)
        self.assertFalse(res.data["solver_result"]["feasible"])
        self.assertTrue(len(res.data["solver_result"]["conflicts"]) >= 1)
