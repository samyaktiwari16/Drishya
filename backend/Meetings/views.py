from datetime import timedelta
import json
from asgiref.sync import async_to_sync
from django.conf import settings
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework.views import APIView
from livekit import api as livekit_api

from Management.models import ClassSection, Subject
from Student.models import StudentProfile
from Users.tasks import dispatch_email
from .models import VideoRoom, RoomParticipant, RoomSignal, RoomChatMessage
from .serializers import (
    VideoRoomSerializer,
    RoomParticipantSerializer,
    RoomSignalSerializer,
    RoomChatMessageSerializer,
)


def _user_can_join_room(user, room):
    """
    Role authorization rules:
    - CLASS: Host teacher + authenticated Students (plus Teachers & Principal observers).
    - MEETING: Conducted by Principal for Principal, Management, and Teachers ONLY.
    """
    role = (user.role or "").upper()
    if room.room_type == VideoRoom.TYPE_CLASS:
        return role in ("TEACHER", "STUDENT", "PRINCIPAL")
    if room.room_type == VideoRoom.TYPE_MEETING:
        return role in ("PRINCIPAL", "MANAGEMENT", "TEACHER")
    return False


def _latest_signal_id(room):
    return room.signals.order_by("-id").values_list("id", flat=True).first() or 0


def _clear_user_signals(room, user):
    """Delete stale signaling records involving `user` so rejoins negotiate fresh ICE/SDP."""
    room.signals.filter(Q(sender=user) | Q(recipient=user)).delete()


class MeetingSyncThrottle(UserRateThrottle):
    """Dedicated high-ceiling throttle so active WebRTC calls never hit 429 mid-call."""
    scope = "meeting_sync"
    rate = "6000/hour"


HOST_ROLES = {"PRINCIPAL", "MANAGEMENT", "TEACHER"}


def _user_can_join_livekit_room(user, room):
    """
    Strict DB-backed authorization for minting LiveKit room tokens:
    - MEETING: Principal, Management, and Teachers only.
    - CLASS: Host teacher, Teachers, Principal, and Students enrolled in the
      room's class_section (when class_section is set; open to any active student otherwise).
    """
    role = (user.role or "").upper()
    if room.room_type == VideoRoom.TYPE_MEETING:
        return role in ("PRINCIPAL", "MANAGEMENT", "TEACHER")
    if room.room_type == VideoRoom.TYPE_CLASS:
        if room.host_id == user.id or role in ("TEACHER", "PRINCIPAL"):
            return True
        if role == "STUDENT":
            if room.class_section_id is None:
                return True
            student = getattr(user, "student_profile", None)
            return bool(
                student
                and student.is_active
                and student.class_section_id == room.class_section_id
            )
    return False


class LiveKitTokenView(APIView):
    """
    POST /meetings/token/
    Body: { "meeting_id": <VideoRoom.id> }
    Mints a 2-hour TTL LiveKit Cloud access token for an authorized user.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        raw_meeting_id = request.data.get("meeting_id")
        if raw_meeting_id in (None, ""):
            return Response(
                {"detail": "meeting_id is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            meeting_id = int(raw_meeting_id)
            if meeting_id <= 0 or isinstance(raw_meeting_id, bool):
                raise ValueError("Invalid meeting_id")
        except (TypeError, ValueError):
            return Response(
                {"detail": "meeting_id must be a valid positive integer."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        room = (
            VideoRoom.objects.select_related("host", "class_section", "subject")
            .filter(pk=meeting_id)
            .first()
        )
        if not room:
            return Response(
                {"detail": "Meeting not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if room.status == VideoRoom.STATUS_ENDED:
            return Response(
                {"detail": "This class or meeting has already ended."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = request.user
        if not _user_can_join_livekit_room(user, room):
            if room.room_type == VideoRoom.TYPE_MEETING:
                return Response(
                    {"detail": "Only Principal, Management, and Teachers are permitted in Leadership Meetings."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            return Response(
                {"detail": "You do not have permission to join this meeting."},
                status=status.HTTP_403_FORBIDDEN,
            )

        livekit_url = (getattr(settings, "LIVEKIT_URL", "") or "").strip()
        api_key = (getattr(settings, "LIVEKIT_API_KEY", "") or "").strip()
        api_secret = (getattr(settings, "LIVEKIT_API_SECRET", "") or "").strip()
        if not livekit_url or not api_key or not api_secret:
            return Response(
                {"detail": "LiveKit is not configured on the server."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        if room.status == VideoRoom.STATUS_SCHEDULED and room.host_id == user.id:
            room.status = VideoRoom.STATUS_LIVE
            room.started_at = room.started_at or timezone.now()
            room.save(update_fields=["status", "started_at"])
            _notify_live_class_started(room)

        role = (user.role or "").upper()
        is_host = role in HOST_ROLES
        is_lecture_mode = bool(getattr(room, "is_lecture_mode", False))
        can_publish = is_host or not is_lecture_mode

        room_name = f"drishya-meeting-{room.id}"
        identity = f"user-{user.id}"
        display_name = (user.get_full_name() or "").strip() or user.username

        grants = livekit_api.VideoGrants(
            room_join=True,
            room=room_name,
            can_subscribe=True,
            can_publish=can_publish,
            can_publish_data=True,
            room_admin=is_host,
        )

        token = (
            livekit_api.AccessToken(api_key, api_secret)
            .with_identity(identity)
            .with_name(display_name)
            .with_ttl(timedelta(hours=2))
            .with_grants(grants)
            .to_jwt()
        )

        RoomParticipant.objects.update_or_create(
            room=room,
            user=user,
            defaults={"is_active": True, "joined_at": timezone.now()},
        )

        return Response({
            "token": token,
            "url": livekit_url,
            "room": room_name,
            "is_host": is_host,
            "is_room_host": room.host_id == user.id,
            "can_publish": can_publish,
        })


def _livekit_http_url(url):
    raw = (url or "").strip()
    if raw.startswith("wss://"):
        return "https://" + raw[6:]
    if raw.startswith("ws://"):
        return "http://" + raw[5:]
    return raw


class LiveKitModerateView(APIView):
    """
    POST /meetings/moderate/
    Body: {
      "meeting_id": <VideoRoom.id>,
      "action": "mute" | "unmute",
      "target_identity": "all" | "user-<id>"   (optional; defaults to "all")
    }
    Strictly restricted to the meeting conductor (room.host_id == request.user.id).
    Uses LiveKit Server API to mute/unmute published microphone tracks and sends
    a trusted server-originated data packet so clients sync their UI cleanly.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        raw_meeting_id = request.data.get("meeting_id")
        if raw_meeting_id in (None, ""):
            return Response(
                {"detail": "meeting_id is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            meeting_id = int(raw_meeting_id)
            if meeting_id <= 0 or isinstance(raw_meeting_id, bool):
                raise ValueError("Invalid meeting_id")
        except (TypeError, ValueError):
            return Response(
                {"detail": "meeting_id must be a valid positive integer."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        action = str(request.data.get("action") or "").strip().lower()
        if action not in ("mute", "unmute"):
            return Response(
                {"detail": "action must be either 'mute' or 'unmute'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        room = VideoRoom.objects.filter(pk=meeting_id).first()
        if not room:
            return Response(
                {"detail": "Meeting not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if room.status == VideoRoom.STATUS_ENDED:
            return Response(
                {"detail": "This class or meeting has already ended."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if room.host_id != request.user.id:
            return Response(
                {"detail": "Only the host who conducts this meeting can mute or unmute participants."},
                status=status.HTTP_403_FORBIDDEN,
            )

        raw_target = request.data.get("target_identity")
        target_identity = str(raw_target).strip() if raw_target not in (None, "") else "all"
        is_all = target_identity.lower() == "all"
        host_identity = f"user-{room.host_id}"

        if not is_all and target_identity == host_identity:
            return Response(
                {"detail": "Use your own microphone button to mute or unmute yourself."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        livekit_url = (getattr(settings, "LIVEKIT_URL", "") or "").strip()
        api_key = (getattr(settings, "LIVEKIT_API_KEY", "") or "").strip()
        api_secret = (getattr(settings, "LIVEKIT_API_SECRET", "") or "").strip()
        if not livekit_url or not api_key or not api_secret:
            return Response(
                {"detail": "LiveKit is not configured on the server."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        room_name = f"drishya-meeting-{room.id}"
        host_name = (request.user.get_full_name() or "").strip() or request.user.username
        muted = action == "mute"
        http_url = _livekit_http_url(livekit_url)
        control_payload = json.dumps({
            "type": "host_mic_control",
            "action": action,
            "by": host_name,
        }).encode("utf-8")

        async def _execute_moderation():
            affected_identities = []
            affected_tracks = 0
            failed = []

            async with livekit_api.LiveKitAPI(
                url=http_url,
                api_key=api_key,
                api_secret=api_secret,
            ) as lkapi:
                participants_resp = await lkapi.room.list_participants(
                    livekit_api.ListParticipantsRequest(room=room_name)
                )
                targets = [
                    p
                    for p in participants_resp.participants
                    if p.identity != host_identity and (is_all or p.identity == target_identity)
                ]

                for participant in targets:
                    affected_identities.append(participant.identity)
                    mic_tracks = [
                        t
                        for t in participant.tracks
                        if t.source == livekit_api.TrackSource.MICROPHONE
                    ]
                    for track in mic_tracks:
                        try:
                            await lkapi.room.mute_published_track(
                                livekit_api.MuteRoomTrackRequest(
                                    room=room_name,
                                    identity=participant.identity,
                                    track_sid=track.sid,
                                    muted=muted,
                                )
                            )
                            affected_tracks += 1
                        except Exception as track_exc:
                            failed.append({
                                "identity": participant.identity,
                                "track_sid": track.sid,
                                "error": str(track_exc),
                            })

                if affected_identities:
                    try:
                        await lkapi.room.send_data(
                            livekit_api.SendDataRequest(
                                room=room_name,
                                data=control_payload,
                                kind=livekit_api.DataPacket.Kind.RELIABLE,
                                destination_identities=affected_identities,
                                topic="drishya-moderation",
                            )
                        )
                    except Exception as data_exc:
                        failed.append({
                            "identity": "data_channel",
                            "error": str(data_exc),
                        })

            return affected_identities, affected_tracks, failed

        try:
            affected_identities, affected_tracks, failed = async_to_sync(_execute_moderation)()
        except Exception as exc:
            return Response(
                {"detail": f"LiveKit moderation request failed: {exc}"},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        return Response({
            "status": "ok",
            "action": action,
            "room": room_name,
            "target": "all" if is_all else target_identity,
            "affected_identities": affected_identities,
            "affected_tracks": affected_tracks,
            "failed": failed,
        })


class IceServersView(APIView):
    """GET /meetings/ice-servers/ -> Returns STUN + optional TURN relay config for WebRTC."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        servers = [
            {"urls": "stun:stun.l.google.com:19302"},
            {"urls": "stun:stun1.l.google.com:19302"},
            {"urls": "stun:stun2.l.google.com:19302"},
            {"urls": "stun:stun3.l.google.com:19302"},
            {"urls": "stun:stun4.l.google.com:19302"},
        ]
        turn_urls_raw = getattr(settings, "TURN_URLS", "") or ""
        turn_urls = [u.strip() for u in turn_urls_raw.split(",") if u.strip()]
        turn_username = getattr(settings, "TURN_USERNAME", "") or ""
        turn_credential = getattr(settings, "TURN_CREDENTIAL", "") or ""
        turn_configured = False
        if turn_urls:
            entry = {"urls": turn_urls if len(turn_urls) > 1 else turn_urls[0]}
            if turn_username:
                entry["username"] = turn_username
            if turn_credential:
                entry["credential"] = turn_credential
            servers.append(entry)
            turn_configured = True

        return Response({
            "iceServers": servers,
            "turn_configured": turn_configured,
        })


def _notify_live_class_started(room):
    """Notify eligible students via Celery email when a teacher starts a live class."""
    if room.room_type != VideoRoom.TYPE_CLASS or room.status != VideoRoom.STATUS_LIVE:
        return

    qs = (
        StudentProfile.objects.filter(is_active=True, user__is_active=True)
        .exclude(user__email="")
    )
    if room.class_section_id:
        qs = qs.filter(class_section_id=room.class_section_id)

    student_emails = list(qs.values_list("user__email", flat=True))
    if not student_emails:
        return

    host_name = (room.host.get_full_name() or room.host.username) if room.host else "Teacher"
    subject_name = room.subject.name if room.subject else "General Session"
    class_label = str(room.class_section) if room.class_section else "All Classes"
    join_url = f"{settings.FRONTEND_URL}/meet/{room.room_code}"

    dispatch_email(
        subject=f"Live Class Started: {room.title}",
        body_lines=[
            f"{host_name} has started a live class: '{room.title}'.",
            f"Subject: {subject_name} | Class: {class_label}",
            f"Class Join Code: {room.room_code}",
            f"Join directly: {join_url}",
        ],
        recipient_list=student_emails,
        badge="Live Class",
    )


class MeetingOptionsView(APIView):
    """Returns class sections & subjects options for creating online classes."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        classes = ClassSection.objects.all().order_by("standard", "section")
        subjects = Subject.objects.all().order_by("name")
        return Response({
            "class_sections": [
                {"id": c.id, "label": f"{c.standard} - {c.section}"}
                for c in classes
            ],
            "subjects": [
                {"id": s.id, "name": s.name, "code": getattr(s, "code", "")}
                for s in subjects
            ],
        })


class VideoRoomListCreateView(APIView):
    """
    GET  /meetings/rooms/  -> Lists rooms relevant to the authenticated user's role.
    POST /meetings/rooms/  -> Teacher creates CLASS; Principal creates MEETING.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        role = (user.role or "").upper()

        rooms = VideoRoom.objects.select_related(
            "host", "class_section", "subject"
        ).prefetch_related("participants")

        if role == "STUDENT":
            student = getattr(user, "student_profile", None)
            if student and student.class_section_id:
                rooms = rooms.filter(
                    room_type=VideoRoom.TYPE_CLASS
                ).filter(
                    Q(class_section=student.class_section) | Q(class_section__isnull=True)
                )
            else:
                rooms = rooms.filter(room_type=VideoRoom.TYPE_CLASS, class_section__isnull=True)
        elif role == "TEACHER":
            rooms = rooms.filter(
                Q(room_type=VideoRoom.TYPE_CLASS, host=user) | Q(room_type=VideoRoom.TYPE_MEETING)
            )
        elif role == "MANAGEMENT":
            rooms = rooms.filter(room_type=VideoRoom.TYPE_MEETING)
        elif role == "PRINCIPAL":
            rooms = rooms.filter(
                Q(room_type=VideoRoom.TYPE_MEETING) | Q(room_type=VideoRoom.TYPE_CLASS, status=VideoRoom.STATUS_LIVE)
            )
        else:
            rooms = VideoRoom.objects.none()

        room_type_filter = request.query_params.get("room_type", "").upper()
        if room_type_filter in (VideoRoom.TYPE_CLASS, VideoRoom.TYPE_MEETING):
            rooms = rooms.filter(room_type=room_type_filter)

        status_filter = request.query_params.get("status", "").upper()
        if status_filter in (VideoRoom.STATUS_SCHEDULED, VideoRoom.STATUS_LIVE, VideoRoom.STATUS_ENDED):
            rooms = rooms.filter(status=status_filter)

        serializer = VideoRoomSerializer(rooms[:50], many=True)
        return Response(serializer.data)

    def post(self, request):
        user = request.user
        role = (user.role or "").upper()

        requested_type = (request.data.get("room_type") or "").upper()
        if not requested_type:
            requested_type = VideoRoom.TYPE_CLASS if role == "TEACHER" else VideoRoom.TYPE_MEETING

        if requested_type == VideoRoom.TYPE_CLASS and role != "TEACHER":
            return Response(
                {"detail": "Only teachers can create and conduct online classes."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if requested_type == VideoRoom.TYPE_MEETING and role != "PRINCIPAL":
            return Response(
                {"detail": "Only the Principal can create and conduct leadership/faculty meetings."},
                status=status.HTTP_403_FORBIDDEN,
            )

        title = (request.data.get("title") or "").strip()
        if not title:
            return Response({"title": ["Title is required."]}, status=status.HTTP_400_BAD_REQUEST)

        initial_status = (request.data.get("status") or VideoRoom.STATUS_LIVE).upper()
        if initial_status not in (VideoRoom.STATUS_LIVE, VideoRoom.STATUS_SCHEDULED):
            initial_status = VideoRoom.STATUS_LIVE

        class_section = None
        subject = None
        if requested_type == VideoRoom.TYPE_CLASS:
            cs_id = request.data.get("class_section")
            sub_id = request.data.get("subject")
            if cs_id:
                class_section = get_object_or_404(ClassSection, pk=cs_id)
            if sub_id:
                subject = get_object_or_404(Subject, pk=sub_id)

        room = VideoRoom.objects.create(
            title=title,
            description=(request.data.get("description") or "").strip(),
            room_type=requested_type,
            host=user,
            class_section=class_section,
            subject=subject,
            status=initial_status,
            scheduled_for=request.data.get("scheduled_for") or None,
            started_at=timezone.now() if initial_status == VideoRoom.STATUS_LIVE else None,
        )

        # Host joins as initial participant when starting live
        RoomParticipant.objects.update_or_create(
            room=room,
            user=user,
            defaults={"is_active": initial_status == VideoRoom.STATUS_LIVE},
        )

        if room.room_type == VideoRoom.TYPE_CLASS and room.status == VideoRoom.STATUS_LIVE:
            _notify_live_class_started(room)

        return Response(VideoRoomSerializer(room).data, status=status.HTTP_201_CREATED)


class JoinRoomByCodeView(APIView):
    """
    POST /meetings/rooms/join/
    Body: { "room_code": "CLS-ABC-123" }
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        raw_code = (request.data.get("room_code") or "").strip().upper()
        if not raw_code:
            return Response({"detail": "Please enter a meeting or class code."}, status=status.HTTP_400_BAD_REQUEST)

        room = VideoRoom.objects.select_related("host", "class_section", "subject").filter(room_code=raw_code).first()
        if not room:
            return Response(
                {"detail": f"No active class or meeting found for code '{raw_code}'."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if room.status == VideoRoom.STATUS_ENDED:
            return Response(
                {"detail": "This class or meeting has already ended."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not _user_can_join_room(request.user, room):
            if room.room_type == VideoRoom.TYPE_MEETING:
                return Response(
                    {"detail": "Only Principal, Management, and Teachers are permitted in Leadership Meetings."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            return Response(
                {"detail": "You do not have permission to join this room."},
                status=status.HTTP_403_FORBIDDEN,
            )

        # If host joins a scheduled room, mark it LIVE automatically
        if room.status == VideoRoom.STATUS_SCHEDULED and room.host_id == request.user.id:
            room.status = VideoRoom.STATUS_LIVE
            room.started_at = room.started_at or timezone.now()
            room.save(update_fields=["status", "started_at"])
            _notify_live_class_started(room)

        # Clear stale signals involving this user before returning active state
        _clear_user_signals(room, request.user)

        RoomParticipant.objects.update_or_create(
            room=room,
            user=request.user,
            defaults={"is_active": True, "joined_at": timezone.now()},
        )

        participants = room.participants.filter(is_active=True).select_related("user")
        return Response({
            "room": VideoRoomSerializer(room).data,
            "participants": RoomParticipantSerializer(participants, many=True).data,
            "current_user_id": request.user.id,
            "latest_signal_id": _latest_signal_id(room),
        })


class RoomDetailView(APIView):
    """GET /meetings/rooms/<room_code>/ -> Fetch room details & check join access."""
    permission_classes = [IsAuthenticated]

    def get(self, request, room_code):
        code = room_code.strip().upper()
        room = get_object_or_404(VideoRoom.objects.select_related("host", "class_section", "subject"), room_code=code)

        if not _user_can_join_room(request.user, room):
            return Response({"detail": "You are not authorized for this meeting/class."}, status=status.HTTP_403_FORBIDDEN)

        participants = room.participants.filter(is_active=True).select_related("user")
        messages = room.messages.select_related("sender").all()[:100]
        return Response({
            "room": VideoRoomSerializer(room).data,
            "participants": RoomParticipantSerializer(participants, many=True).data,
            "messages": RoomChatMessageSerializer(messages, many=True).data,
            "current_user_id": request.user.id,
            "latest_signal_id": _latest_signal_id(room),
        })


class RoomSyncView(APIView):
    """
    POST /meetings/rooms/<room_code>/sync/
    Combined heartbeat, participant media flags update, WebRTC signaling relay, and chat fetch.
    """
    permission_classes = [IsAuthenticated]
    throttle_classes = [MeetingSyncThrottle]

    def post(self, request, room_code):
        code = room_code.strip().upper()
        room = get_object_or_404(VideoRoom, room_code=code)

        if not _user_can_join_room(request.user, room):
            return Response({"detail": "Access denied."}, status=status.HTTP_403_FORBIDDEN)

        if room.status == VideoRoom.STATUS_ENDED:
            return Response({
                "room": VideoRoomSerializer(room).data,
                "participants": [],
                "signals": [],
                "messages": [],
                "ended": True,
            })

        if room.status == VideoRoom.STATUS_SCHEDULED and room.host_id == request.user.id:
            room.status = VideoRoom.STATUS_LIVE
            room.started_at = room.started_at or timezone.now()
            room.save(update_fields=["status", "started_at"])
            _notify_live_class_started(room)

        # Update own participant heartbeat & media state
        participant, _ = RoomParticipant.objects.get_or_create(room=room, user=request.user)
        participant.is_active = True
        if "is_muted" in request.data:
            participant.is_muted = bool(request.data.get("is_muted"))
        if "is_camera_off" in request.data:
            participant.is_camera_off = bool(request.data.get("is_camera_off"))
        if "is_hand_raised" in request.data:
            participant.is_hand_raised = bool(request.data.get("is_hand_raised"))
        if "is_screen_sharing" in request.data:
            participant.is_screen_sharing = bool(request.data.get("is_screen_sharing"))
        participant.save()

        # Expire stale participants who haven't synced in 25 seconds
        stale_cutoff = timezone.now() - timedelta(seconds=25)
        room.participants.filter(is_active=True, last_seen__lt=stale_cutoff).exclude(user=request.user).update(is_active=False)

        # Relay any outgoing WebRTC signals to active room participants
        active_user_ids = set(
            room.participants.filter(is_active=True).values_list("user_id", flat=True)
        )
        outgoing = request.data.get("outgoing_signals") or []
        for sig in outgoing:
            if not isinstance(sig, dict):
                continue
            try:
                recipient_id = int(sig.get("recipient_id"))
            except (TypeError, ValueError):
                continue
            sig_type = sig.get("signal_type")
            payload = sig.get("payload")
            if (
                recipient_id in active_user_ids
                and recipient_id != request.user.id
                and sig_type in ("offer", "answer", "ice")
                and payload is not None
            ):
                RoomSignal.objects.create(
                    room=room,
                    sender=request.user,
                    recipient_id=recipient_id,
                    signal_type=sig_type,
                    payload=payload,
                )

        # Fetch new incoming signals for request.user
        try:
            since_signal_id = int(request.data.get("since_signal_id") or 0)
        except (TypeError, ValueError):
            since_signal_id = 0
        incoming_signals = room.signals.filter(
            recipient=request.user,
            id__gt=since_signal_id,
        ).order_by("id")

        # Fetch new chat messages
        try:
            since_msg_id = int(request.data.get("since_msg_id") or 0)
        except (TypeError, ValueError):
            since_msg_id = 0
        new_messages = room.messages.filter(id__gt=since_msg_id).select_related("sender").order_by("id")

        participants = room.participants.filter(is_active=True).select_related("user")

        return Response({
            "room": VideoRoomSerializer(room).data,
            "participants": RoomParticipantSerializer(participants, many=True).data,
            "signals": RoomSignalSerializer(incoming_signals, many=True).data,
            "messages": RoomChatMessageSerializer(new_messages, many=True).data,
            "ended": False,
        })


class RoomChatView(APIView):
    """POST /meetings/rooms/<room_code>/chat/"""
    permission_classes = [IsAuthenticated]

    def post(self, request, room_code):
        code = room_code.strip().upper()
        room = get_object_or_404(VideoRoom, room_code=code)

        if not _user_can_join_room(request.user, room):
            return Response({"detail": "Access denied."}, status=status.HTTP_403_FORBIDDEN)

        if room.status == VideoRoom.STATUS_ENDED:
            return Response({"detail": "This session has ended."}, status=status.HTTP_400_BAD_REQUEST)

        content = (request.data.get("content") or "").strip()
        if not content:
            return Response({"content": ["Message cannot be empty."]}, status=status.HTTP_400_BAD_REQUEST)

        msg = RoomChatMessage.objects.create(room=room, sender=request.user, content=content)
        return Response(RoomChatMessageSerializer(msg).data, status=status.HTTP_201_CREATED)


class LeaveRoomView(APIView):
    """POST /meetings/rooms/<room_code>/leave/"""
    permission_classes = [IsAuthenticated]
    throttle_classes = [MeetingSyncThrottle]

    def post(self, request, room_code):
        code = room_code.strip().upper()
        room = get_object_or_404(VideoRoom, room_code=code)
        RoomParticipant.objects.filter(room=room, user=request.user).update(
            is_active=False,
            is_screen_sharing=False,
            is_hand_raised=False,
        )
        _clear_user_signals(room, request.user)
        return Response({"status": "left"})


class EndRoomView(APIView):
    """POST /meetings/rooms/<room_code>/end/ -> Only host can end session for everyone."""
    permission_classes = [IsAuthenticated]

    def post(self, request, room_code):
        code = room_code.strip().upper()
        room = get_object_or_404(VideoRoom, room_code=code)

        if room.host_id != request.user.id:
            return Response(
                {"detail": "Only the host who started this session can end it for all participants."},
                status=status.HTTP_403_FORBIDDEN,
            )

        room.status = VideoRoom.STATUS_ENDED
        room.ended_at = timezone.now()
        room.save(update_fields=["status", "ended_at"])
        room.participants.update(is_active=False, is_screen_sharing=False)
        return Response({"status": "ended", "room": VideoRoomSerializer(room).data})
