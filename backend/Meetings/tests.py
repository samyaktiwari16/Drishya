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

    def test_ice_servers_endpoint_and_turn_configuration(self):
        from django.test import override_settings

        self.client.force_authenticate(user=self.student_user)
        res = self.client.get("/meetings/ice-servers/")
        self.assertEqual(res.status_code, 200)
        self.assertFalse(res.data["turn_configured"])
        self.assertTrue(len(res.data["iceServers"]) >= 2)

        with override_settings(
            TURN_URLS="turn:relay.example.com:3478,turns:relay.example.com:443",
            TURN_USERNAME="demo_user",
            TURN_CREDENTIAL="demo_pass",
        ):
            res_turn = self.client.get("/meetings/ice-servers/")
            self.assertEqual(res_turn.status_code, 200)
            self.assertTrue(res_turn.data["turn_configured"])
            turn_entry = res_turn.data["iceServers"][-1]
            self.assertEqual(turn_entry["username"], "demo_user")
            self.assertEqual(turn_entry["credential"], "demo_pass")

    def test_rejoin_bumps_joined_at_and_sync_uses_high_throttle(self):
        import time as pytime
        from Meetings.views import RoomSyncView, MeetingSyncThrottle

        self.assertEqual(RoomSyncView.throttle_classes, [MeetingSyncThrottle])

        room = VideoRoom.objects.create(title="Rejoin Test", room_type="CLASS", host=self.teacher_user, status="LIVE")
        self.client.force_authenticate(user=self.student_user)
        j1 = self.client.post("/meetings/rooms/join/", {"room_code": room.room_code})
        self.assertEqual(j1.status_code, 200)
        t1 = j1.data["participants"][0]["joined_at"]

        pytime.sleep(0.05)
        j2 = self.client.post("/meetings/rooms/join/", {"room_code": room.room_code})
        self.assertEqual(j2.status_code, 200)
        t2 = j2.data["participants"][0]["joined_at"]
        self.assertNotEqual(t1, t2)


class LiveKitTokenEndpointTests(TestCase):
    TEST_LK_SETTINGS = {
        "LIVEKIT_URL": "wss://drishya-test.livekit.cloud",
        "LIVEKIT_API_KEY": "APIkeyTest1234567890",
        "LIVEKIT_API_SECRET": "SecretKeyTest1234567890SuperLongSecretValue",
    }

    def setUp(self):
        self.client = APIClient()

        self.principal = User.objects.create_user(
            username="lk_prin", first_name="Priya", last_name="Sharma", password="Password123!", role="PRINCIPAL"
        )
        self.mgmt = User.objects.create_user(
            username="lk_mgmt", first_name="Ravi", last_name="Verma", password="Password123!", role="MANAGEMENT"
        )
        self.teacher_user = User.objects.create_user(
            username="lk_teach", first_name="Anita", last_name="Rao", password="Password123!", role="TEACHER"
        )
        self.class_a = ClassSection.objects.create(standard="10", section="A")
        self.class_b = ClassSection.objects.create(standard="10", section="B")
        self.subject = Subject.objects.create(name="Physics", code="PHY10")

        self.student_a = User.objects.create_user(
            username="lk_stud_a", first_name="Aarav", last_name="Patel", password="Password123!", role="STUDENT"
        )
        StudentProfile.objects.create(
            user=self.student_a, admission_number="LKADM001", class_section=self.class_a
        )
        self.student_b = User.objects.create_user(
            username="lk_stud_b", first_name="Diya", last_name="Nair", password="Password123!", role="STUDENT"
        )
        StudentProfile.objects.create(
            user=self.student_b, admission_number="LKADM002", class_section=self.class_b
        )
        self.librarian = User.objects.create_user(
            username="lk_lib", password="Password123!", role="LIBRARIAN"
        )

        self.class_room = VideoRoom.objects.create(
            title="10-A Physics Live",
            room_type=VideoRoom.TYPE_CLASS,
            host=self.teacher_user,
            class_section=self.class_a,
            subject=self.subject,
            status=VideoRoom.STATUS_LIVE,
        )
        self.staff_meeting = VideoRoom.objects.create(
            title="Leadership Sync",
            room_type=VideoRoom.TYPE_MEETING,
            host=self.principal,
            status=VideoRoom.STATUS_LIVE,
        )

    def test_unauthenticated_returns_401(self):
        res = self.client.post("/meetings/token/", {"meeting_id": self.class_room.id}, format="json")
        self.assertEqual(res.status_code, 401)

    def test_missing_or_invalid_meeting_id_returns_400(self):
        self.client.force_authenticate(user=self.teacher_user)
        self.assertEqual(self.client.post("/meetings/token/", {}, format="json").status_code, 400)
        self.assertEqual(
            self.client.post("/meetings/token/", {"meeting_id": "abc"}, format="json").status_code, 400
        )
        self.assertEqual(
            self.client.post("/meetings/token/", {"meeting_id": 0}, format="json").status_code, 400
        )
        self.assertEqual(
            self.client.post("/meetings/token/", {"meeting_id": True}, format="json").status_code, 400
        )

    def test_unauthorized_users_return_403(self):
        from django.test import override_settings

        with override_settings(**self.TEST_LK_SETTINGS):
            # Student in another class section cannot join 10-A class
            self.client.force_authenticate(user=self.student_b)
            self.assertEqual(
                self.client.post("/meetings/token/", {"meeting_id": self.class_room.id}, format="json").status_code,
                403,
            )
            # Student and Librarian cannot join Principal/Staff meeting
            self.client.force_authenticate(user=self.student_a)
            self.assertEqual(
                self.client.post("/meetings/token/", {"meeting_id": self.staff_meeting.id}, format="json").status_code,
                403,
            )
            self.client.force_authenticate(user=self.librarian)
            self.assertEqual(
                self.client.post("/meetings/token/", {"meeting_id": self.staff_meeting.id}, format="json").status_code,
                403,
            )

    def test_authorized_host_and_student_receive_valid_decoded_jwt(self):
        import jwt
        from django.test import override_settings

        with override_settings(**self.TEST_LK_SETTINGS):
            # Host teacher tries spoofing user_id/role; server must ignore them
            self.client.force_authenticate(user=self.teacher_user)
            host_res = self.client.post(
                "/meetings/token/",
                {"meeting_id": self.class_room.id, "user_id": self.student_a.id, "role": "STUDENT"},
                format="json",
            )
            self.assertEqual(host_res.status_code, 200)
            self.assertEqual(host_res.data["url"], self.TEST_LK_SETTINGS["LIVEKIT_URL"])
            self.assertEqual(host_res.data["room"], f"drishya-meeting-{self.class_room.id}")
            self.assertTrue(host_res.data["is_host"])

            host_payload = jwt.decode(
                host_res.data["token"],
                self.TEST_LK_SETTINGS["LIVEKIT_API_SECRET"],
                algorithms=["HS256"],
            )
            self.assertEqual(host_payload["sub"], f"user-{self.teacher_user.id}")
            self.assertEqual(host_payload["name"], "Anita Rao")
            self.assertTrue(host_payload["video"]["roomJoin"])
            self.assertEqual(host_payload["video"]["room"], f"drishya-meeting-{self.class_room.id}")
            self.assertTrue(host_payload["video"]["roomAdmin"])
            self.assertTrue(host_payload["video"]["canSubscribe"])
            self.assertTrue(host_payload["video"]["canPublish"])
            self.assertTrue(host_payload["video"]["canPublishData"])
            # 2-hour TTL (allow minor clock skew)
            ttl = host_payload["exp"] - host_payload["nbf"]
            self.assertGreaterEqual(ttl, 7190)
            self.assertLessEqual(ttl, 7210)

            # Student enrolled in 10-A tries spoofing host role; server must grant roomAdmin=False
            self.client.force_authenticate(user=self.student_a)
            stud_res = self.client.post(
                "/meetings/token/",
                {"meeting_id": self.class_room.id, "role": "PRINCIPAL", "is_host": True},
                format="json",
            )
            self.assertEqual(stud_res.status_code, 200)
            self.assertFalse(stud_res.data["is_host"])

            stud_payload = jwt.decode(
                stud_res.data["token"],
                self.TEST_LK_SETTINGS["LIVEKIT_API_SECRET"],
                algorithms=["HS256"],
            )
            self.assertEqual(stud_payload["sub"], f"user-{self.student_a.id}")
            self.assertEqual(stud_payload["name"], "Aarav Patel")
            self.assertFalse(stud_payload["video"].get("roomAdmin", False))
            self.assertTrue(stud_payload["video"]["canSubscribe"])
            self.assertTrue(stud_payload["video"]["canPublish"])
            self.assertTrue(stud_payload["video"]["canPublishData"])

            # Management user joining staff meeting gets is_host=True / roomAdmin=True
            self.client.force_authenticate(user=self.mgmt)
            mgmt_res = self.client.post(
                "/meetings/token/",
                {"meeting_id": self.staff_meeting.id},
                format="json",
            )
            self.assertEqual(mgmt_res.status_code, 200)
            self.assertTrue(mgmt_res.data["is_host"])

    def test_missing_livekit_env_returns_503(self):
        from django.test import override_settings

        with override_settings(LIVEKIT_URL="", LIVEKIT_API_KEY="", LIVEKIT_API_SECRET=""):
            self.client.force_authenticate(user=self.teacher_user)
            res = self.client.post("/meetings/token/", {"meeting_id": self.class_room.id}, format="json")
            self.assertEqual(res.status_code, 503)


class LiveKitModerateEndpointTests(TestCase):
    TEST_LK_SETTINGS = {
        "LIVEKIT_URL": "wss://drishya-test.livekit.cloud",
        "LIVEKIT_API_KEY": "APIkeyTest1234567890",
        "LIVEKIT_API_SECRET": "SecretKeyTest1234567890SuperLongSecretValue",
    }

    def setUp(self):
        self.client = APIClient()
        self.teacher_host = User.objects.create_user(
            username="mod_host", first_name="Anita", last_name="Rao", password="Password123!", role="TEACHER"
        )
        self.other_teacher = User.objects.create_user(
            username="mod_other_teach", first_name="Vikram", last_name="Sen", password="Password123!", role="TEACHER"
        )
        self.student_1 = User.objects.create_user(
            username="mod_stud1", first_name="Aarav", last_name="Patel", password="Password123!", role="STUDENT"
        )
        self.student_2 = User.objects.create_user(
            username="mod_stud2", first_name="Diya", last_name="Nair", password="Password123!", role="STUDENT"
        )
        self.mgmt = User.objects.create_user(
            username="mod_mgmt", password="Password123!", role="MANAGEMENT"
        )
        self.class_room = VideoRoom.objects.create(
            title="Moderation Test Class",
            room_type=VideoRoom.TYPE_CLASS,
            host=self.teacher_host,
            status=VideoRoom.STATUS_LIVE,
        )

    def _build_fake_lkapi(self):
        from types import SimpleNamespace
        from unittest.mock import AsyncMock, MagicMock
        from livekit import api as livekit_api

        fake_participants = [
            SimpleNamespace(
                identity=f"user-{self.teacher_host.id}",
                tracks=[SimpleNamespace(sid="TR_HOST", source=livekit_api.TrackSource.MICROPHONE)],
            ),
            SimpleNamespace(
                identity=f"user-{self.student_1.id}",
                tracks=[
                    SimpleNamespace(sid="TR_S1_MIC", source=livekit_api.TrackSource.MICROPHONE),
                    SimpleNamespace(sid="TR_S1_CAM", source=livekit_api.TrackSource.CAMERA),
                ],
            ),
            SimpleNamespace(
                identity=f"user-{self.student_2.id}",
                tracks=[SimpleNamespace(sid="TR_S2_MIC", source=livekit_api.TrackSource.MICROPHONE)],
            ),
        ]

        fake_room_svc = MagicMock()
        fake_room_svc.list_participants = AsyncMock(return_value=SimpleNamespace(participants=fake_participants))
        fake_room_svc.mute_published_track = AsyncMock(return_value=None)
        fake_room_svc.send_data = AsyncMock(return_value=None)

        fake_lk = MagicMock()
        fake_lk.room = fake_room_svc
        fake_lk.__aenter__ = AsyncMock(return_value=fake_lk)
        fake_lk.__aexit__ = AsyncMock(return_value=False)
        return fake_lk, fake_room_svc

    def test_unauthenticated_and_validation(self):
        self.assertEqual(
            self.client.post("/meetings/moderate/", {"meeting_id": self.class_room.id, "action": "mute"}, format="json").status_code,
            401,
        )
        self.client.force_authenticate(user=self.teacher_host)
        self.assertEqual(
            self.client.post("/meetings/moderate/", {"action": "mute"}, format="json").status_code,
            400,
        )
        self.assertEqual(
            self.client.post("/meetings/moderate/", {"meeting_id": self.class_room.id, "action": "kick"}, format="json").status_code,
            400,
        )
        # Host cannot mute self via moderate endpoint
        self.assertEqual(
            self.client.post(
                "/meetings/moderate/",
                {"meeting_id": self.class_room.id, "action": "mute", "target_identity": f"user-{self.teacher_host.id}"},
                format="json",
            ).status_code,
            400,
        )

    def test_only_room_conductor_can_moderate(self):
        from django.test import override_settings

        with override_settings(**self.TEST_LK_SETTINGS):
            for non_host in (self.student_1, self.mgmt, self.other_teacher):
                self.client.force_authenticate(user=non_host)
                res = self.client.post(
                    "/meetings/moderate/",
                    {"meeting_id": self.class_room.id, "action": "mute", "target_identity": "all"},
                    format="json",
                )
                self.assertEqual(res.status_code, 403)

    def test_host_mute_all_and_unmute_single_participant(self):
        import json
        from unittest.mock import patch
        from django.test import override_settings

        fake_lk, fake_room_svc = self._build_fake_lkapi()

        with override_settings(**self.TEST_LK_SETTINGS), patch(
            "Meetings.views.livekit_api.LiveKitAPI", return_value=fake_lk
        ):
            self.client.force_authenticate(user=self.teacher_host)

            # 1) Mute All skips host and mutes only MICROPHONE tracks on both students
            res_all = self.client.post(
                "/meetings/moderate/",
                {"meeting_id": self.class_room.id, "action": "mute", "target_identity": "all"},
                format="json",
            )
            self.assertEqual(res_all.status_code, 200)
            self.assertEqual(res_all.data["affected_tracks"], 2)
            self.assertEqual(
                res_all.data["affected_identities"],
                [f"user-{self.student_1.id}", f"user-{self.student_2.id}"],
            )
            muted_sids = [c.args[0].track_sid for c in fake_room_svc.mute_published_track.call_args_list]
            self.assertEqual(muted_sids, ["TR_S1_MIC", "TR_S2_MIC"])
            self.assertTrue(all(c.args[0].muted for c in fake_room_svc.mute_published_track.call_args_list))

            data_req = fake_room_svc.send_data.call_args.args[0]
            self.assertEqual(data_req.topic, "drishya-moderation")
            self.assertEqual(json.loads(data_req.data.decode("utf-8"))["action"], "mute")

            # 2) Unmute single student targets only that student
            fake_room_svc.mute_published_track.reset_mock()
            fake_room_svc.send_data.reset_mock()

            res_one = self.client.post(
                "/meetings/moderate/",
                {
                    "meeting_id": self.class_room.id,
                    "action": "unmute",
                    "target_identity": f"user-{self.student_1.id}",
                },
                format="json",
            )
            self.assertEqual(res_one.status_code, 200)
            self.assertEqual(res_one.data["affected_identities"], [f"user-{self.student_1.id}"])
            self.assertEqual(res_one.data["affected_tracks"], 1)
            unmute_req = fake_room_svc.mute_published_track.call_args.args[0]
            self.assertEqual(unmute_req.track_sid, "TR_S1_MIC")
            self.assertFalse(unmute_req.muted)

            unmute_data_req = fake_room_svc.send_data.call_args.args[0]
            self.assertEqual(list(unmute_data_req.destination_identities), [f"user-{self.student_1.id}"])
            self.assertEqual(json.loads(unmute_data_req.data.decode("utf-8"))["action"], "unmute")

    def test_token_endpoint_returns_is_room_host_flag(self):
        from django.test import override_settings

        with override_settings(**self.TEST_LK_SETTINGS):
            self.client.force_authenticate(user=self.teacher_host)
            host_res = self.client.post("/meetings/token/", {"meeting_id": self.class_room.id}, format="json")
            self.assertEqual(host_res.status_code, 200)
            self.assertTrue(host_res.data["is_room_host"])

            # Another teacher joining the same class is NOT the room conductor
            self.client.force_authenticate(user=self.other_teacher)
            other_res = self.client.post("/meetings/token/", {"meeting_id": self.class_room.id}, format="json")
            self.assertEqual(other_res.status_code, 200)
            self.assertFalse(other_res.data["is_room_host"])
