from datetime import timedelta, date, time
from django.test import TestCase
from django.utils import timezone
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from Management.models import ClassSection, Subject
from Teacher.models import TeacherProfile, Assignment
from Student.models import StudentProfile
from Examinations.models import Test
from Library.models import Book
from Meetings.models import VideoRoom

User = get_user_model()


class MeetingsAndEnforcementTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()

        self.principal = User.objects.create_user(username="prin", password="Password123!", role="PRINCIPAL")
        self.mgmt = User.objects.create_user(username="mgmt", password="Password123!", role="MANAGEMENT")
        self.teacher_user = User.objects.create_user(username="teach", password="Password123!", role="TEACHER")
        self.teacher_profile = TeacherProfile.objects.create(
            user=self.teacher_user,
            employee_id="EMP001",
            joining_date=timezone.now().date(),
        )
        self.student_user = User.objects.create_user(username="stud", password="Password123!", role="STUDENT")
        self.librarian_user = User.objects.create_user(username="lib", password="Password123!", role="LIBRARIAN")

        self.class_sec = ClassSection.objects.create(standard="10", section="A")
        self.subject = Subject.objects.create(name="Mathematics", code="MATH10")
        self.student_profile = StudentProfile.objects.create(
            user=self.student_user,
            admission_number="ADM100",
            class_section=self.class_sec,
        )

    def test_teacher_conducts_class_and_student_joins_by_code(self):
        # Teacher creates a live class
        self.client.force_authenticate(user=self.teacher_user)
        res = self.client.post("/meetings/rooms/", {
            "title": "Algebra Live Session",
            "room_type": "CLASS",
            "class_section": self.class_sec.id,
            "subject": self.subject.id,
        })
        self.assertEqual(res.status_code, 201)
        room_code = res.data["room_code"]
        self.assertTrue(room_code.startswith("CLS-"))

        # Student joins using generated code
        self.client.force_authenticate(user=self.student_user)
        join_res = self.client.post("/meetings/rooms/join/", {"room_code": room_code})
        self.assertEqual(join_res.status_code, 200)
        self.assertEqual(join_res.data["room"]["room_code"], room_code)

        # Student cannot create a class
        create_fail = self.client.post("/meetings/rooms/", {"title": "Unauthorized", "room_type": "CLASS"})
        self.assertEqual(create_fail.status_code, 403)

    def test_principal_conducts_meeting_for_principal_management_and_teacher(self):
        self.client.force_authenticate(user=self.principal)
        res = self.client.post("/meetings/rooms/", {
            "title": "Executive Academic Review",
            "room_type": "MEETING",
        })
        self.assertEqual(res.status_code, 201)
        code = res.data["room_code"]
        self.assertTrue(code.startswith("MTG-"))

        # Management joins
        self.client.force_authenticate(user=self.mgmt)
        self.assertEqual(self.client.post("/meetings/rooms/join/", {"room_code": code}).status_code, 200)

        # Teacher joins
        self.client.force_authenticate(user=self.teacher_user)
        self.assertEqual(self.client.post("/meetings/rooms/join/", {"room_code": code}).status_code, 200)

        # Student is blocked from Principal/Management/Teacher meeting
        self.client.force_authenticate(user=self.student_user)
        self.assertEqual(self.client.post("/meetings/rooms/join/", {"room_code": code}).status_code, 403)

        # Librarian is blocked from Staff Meeting
        self.client.force_authenticate(user=self.librarian_user)
        self.assertEqual(self.client.post("/meetings/rooms/join/", {"room_code": code}).status_code, 403)

    def test_assignment_upload_blocked_after_due_date(self):
        past_assignment = Assignment.objects.create(
            title="Past Due Homework",
            description="Submit before due date",
            teacher=self.teacher_profile,
            class_section=self.class_sec,
            subject=self.subject,
            due_date=timezone.now() - timedelta(hours=2),
        )
        active_assignment = Assignment.objects.create(
            title="Active Homework",
            description="Submit before due date",
            teacher=self.teacher_profile,
            class_section=self.class_sec,
            subject=self.subject,
            due_date=timezone.now() + timedelta(days=2),
        )
        self.client.force_authenticate(user=self.student_user)
        res_past = self.client.post("/student/assignments/upload/", {
            "assignment": past_assignment.id,
            "notes": "Late submission",
        })
        self.assertEqual(res_past.status_code, 400)

        res_ok = self.client.post("/student/assignments/upload/", {
            "assignment": active_assignment.id,
            "notes": "On-time submission",
        })
        self.assertEqual(res_ok.status_code, 201)

    def test_test_attempt_blocked_after_due_date(self):
        yesterday = (timezone.now() - timedelta(days=1)).date()
        expired_test = Test.objects.create(
            title="Expired Quiz",
            class_section=self.class_sec,
            subject=self.subject,
            teacher=self.teacher_profile,
            test_date=yesterday,
            start_time=time(9, 0),
            end_time=time(10, 0),
            duration_minutes=30,
            status="PUBLISHED",
        )
        self.client.force_authenticate(user=self.student_user)
        res = self.client.post(f"/tests/{expired_test.id}/attempts/")
        self.assertEqual(res.status_code, 400)
        res_stu = self.client.post(f"/student/tests/{expired_test.id}/attempt/")
        self.assertEqual(res_stu.status_code, 400)

    def test_room_sync_chat_and_host_end(self):
        self.client.force_authenticate(user=self.principal)
        room = VideoRoom.objects.create(title="Sync Test", room_type="MEETING", host=self.principal, status="LIVE")

        self.client.force_authenticate(user=self.mgmt)
        self.client.post("/meetings/rooms/join/", {"room_code": room.room_code})
        chat_res = self.client.post(f"/meetings/rooms/{room.room_code}/chat/", {"content": "Hello Principal"})
        self.assertEqual(chat_res.status_code, 201)

        sync_res = self.client.post(f"/meetings/rooms/{room.room_code}/sync/", {"is_muted": True})
        self.assertEqual(sync_res.status_code, 200)
        self.assertEqual(len(sync_res.data["messages"]), 1)

        # Non-host cannot end room
        self.assertEqual(self.client.post(f"/meetings/rooms/{room.room_code}/end/").status_code, 403)

        # Host ends room
        self.client.force_authenticate(user=self.principal)
        self.assertEqual(self.client.post(f"/meetings/rooms/{room.room_code}/end/").status_code, 200)
        # Cannot join ended room
        self.client.force_authenticate(user=self.mgmt)
        self.assertEqual(self.client.post("/meetings/rooms/join/", {"room_code": room.room_code}).status_code, 400)

    def test_management_and_principal_can_see_library_books_and_quantities(self):
        Book.objects.create(
            title="Linear Algebra",
            author="Gilbert Strang",
            isbn="9780980232776",
            category="Mathematics",
            total_copies=12,
            available_copies=9,
            shelf_number="A-04",
        )
        for user in (self.mgmt, self.principal):
            self.client.force_authenticate(user=user)
            res = self.client.get("/library/books/")
            self.assertEqual(res.status_code, 200)
            books = res.data["results"]
            self.assertEqual(len(books), 1)
            self.assertEqual(books[0]["total_copies"], 12)
            self.assertEqual(books[0]["available_copies"], 9)
            self.assertEqual(books[0]["issued_copies"], 3)

    def test_signaling_relay_cursor_and_rejoin_cleanup(self):
        # Host creates a scheduled class; joining it promotes to LIVE
        self.client.force_authenticate(user=self.teacher_user)
        create_res = self.client.post("/meetings/rooms/", {
            "title": "Physics Live",
            "room_type": "CLASS",
            "status": "SCHEDULED",
        })
        self.assertEqual(create_res.status_code, 201)
        code = create_res.data["room_code"]
        self.assertEqual(create_res.data["status"], "SCHEDULED")

        host_join = self.client.post("/meetings/rooms/join/", {"room_code": code})
        self.assertEqual(host_join.status_code, 200)
        self.assertEqual(host_join.data["room"]["status"], "LIVE")
        self.assertIn("latest_signal_id", host_join.data)

        # Student joins
        self.client.force_authenticate(user=self.student_user)
        stud_join = self.client.post("/meetings/rooms/join/", {"room_code": code})
        self.assertEqual(stud_join.status_code, 200)
        stud_cursor = stud_join.data["latest_signal_id"]

        # Student sends an SDP offer to teacher
        stud_sync = self.client.post(f"/meetings/rooms/{code}/sync/", {
            "since_signal_id": stud_cursor,
            "outgoing_signals": [
                {
                    "recipient_id": self.teacher_user.id,
                    "signal_type": "offer",
                    "payload": {"type": "offer", "sdp": "v=0..."},
                }
            ],
        }, format="json")
        self.assertEqual(stud_sync.status_code, 200)

        # Teacher syncs and receives the offer
        self.client.force_authenticate(user=self.teacher_user)
        teach_sync = self.client.post(f"/meetings/rooms/{code}/sync/", {
            "since_signal_id": host_join.data["latest_signal_id"],
            "outgoing_signals": [
                {
                    "recipient_id": self.student_user.id,
                    "signal_type": "answer",
                    "payload": {"type": "answer", "sdp": "v=0-ans..."},
                }
            ],
        }, format="json")
        self.assertEqual(teach_sync.status_code, 200)
        self.assertEqual(len(teach_sync.data["signals"]), 1)
        self.assertEqual(teach_sync.data["signals"][0]["signal_type"], "offer")
        self.assertEqual(teach_sync.data["signals"][0]["sender_id"], self.student_user.id)

        # Student leaves and rejoins; stale signals for student are cleared
        self.client.force_authenticate(user=self.student_user)
        self.assertEqual(self.client.post(f"/meetings/rooms/{code}/leave/").status_code, 200)
        rejoin_res = self.client.post("/meetings/rooms/join/", {"room_code": code})
        self.assertEqual(rejoin_res.status_code, 200)
        rejoin_sync = self.client.post(f"/meetings/rooms/{code}/sync/", {
            "since_signal_id": 0,
        }, format="json")
        self.assertEqual(rejoin_sync.status_code, 200)
        self.assertEqual(len(rejoin_sync.data["signals"]), 0)

    def test_live_class_started_sends_celery_email_to_students(self):
        from django.core import mail
        from django.test import override_settings

        self.student_user.email = "class_student@school.edu"
        self.student_user.save(update_fields=["email"])

        with override_settings(
            EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
            CELERY_TASK_ALWAYS_EAGER=True,
        ):
            mail.outbox.clear()
            self.client.force_authenticate(user=self.teacher_user)

            # 1) Immediate LIVE class start dispatches email to enrolled students
            res = self.client.post("/meetings/rooms/", {
                "title": "Calculus Live",
                "room_type": "CLASS",
                "class_section": self.class_sec.id,
                "subject": self.subject.id,
                "status": "LIVE",
            })
            self.assertEqual(res.status_code, 201)
            self.assertEqual(len(mail.outbox), 1)
            self.assertIn("Live Class Started: Calculus Live", mail.outbox[0].subject)
            self.assertIn("class_student@school.edu", mail.outbox[0].to)

            # 2) Scheduled -> LIVE promotion by host also dispatches email
            mail.outbox.clear()
            sched_res = self.client.post("/meetings/rooms/", {
                "title": "Geometry Workshop",
                "room_type": "CLASS",
                "class_section": self.class_sec.id,
                "subject": self.subject.id,
                "status": "SCHEDULED",
            })
            self.assertEqual(sched_res.status_code, 201)
            self.assertEqual(len(mail.outbox), 0)

            join_res = self.client.post("/meetings/rooms/join/", {"room_code": sched_res.data["room_code"]})
            self.assertEqual(join_res.status_code, 200)
            self.assertEqual(len(mail.outbox), 1)
            self.assertIn("Live Class Started: Geometry Workshop", mail.outbox[0].subject)
            self.assertIn("class_student@school.edu", mail.outbox[0].to)
