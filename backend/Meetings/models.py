import secrets
from django.conf import settings
from django.db import models

SAFE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def generate_room_code(room_type="CLASS"):
    prefix = "CLS" if room_type == "CLASS" else "MTG"
    part1 = "".join(secrets.choice(SAFE_ALPHABET) for _ in range(3))
    part2 = "".join(secrets.choice(SAFE_ALPHABET) for _ in range(3))
    return f"{prefix}-{part1}-{part2}"


class VideoRoom(models.Model):
    TYPE_CLASS = "CLASS"
    TYPE_MEETING = "MEETING"
    TYPE_CHOICES = (
        (TYPE_CLASS, "Online Class"),
        (TYPE_MEETING, "Principal / Staff Meeting"),
    )

    STATUS_SCHEDULED = "SCHEDULED"
    STATUS_LIVE = "LIVE"
    STATUS_ENDED = "ENDED"
    STATUS_CHOICES = (
        (STATUS_SCHEDULED, "Scheduled"),
        (STATUS_LIVE, "Live"),
        (STATUS_ENDED, "Ended"),
    )

    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, default="")
    room_code = models.CharField(max_length=20, unique=True, db_index=True)
    room_type = models.CharField(max_length=15, choices=TYPE_CHOICES, default=TYPE_CLASS)

    host = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="hosted_video_rooms",
    )

    class_section = models.ForeignKey(
        "Management.ClassSection",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="live_classes",
    )
    subject = models.ForeignKey(
        "Management.Subject",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="live_classes",
    )

    status = models.CharField(max_length=15, choices=STATUS_CHOICES, default=STATUS_LIVE)
    scheduled_for = models.DateTimeField(null=True, blank=True)
    started_at = models.DateTimeField(null=True, blank=True)
    ended_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        if not self.room_code:
            code = generate_room_code(self.room_type)
            while VideoRoom.objects.filter(room_code=code).exists():
                code = generate_room_code(self.room_type)
            self.room_code = code
        else:
            self.room_code = self.room_code.strip().upper()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.title} [{self.room_code}] ({self.room_type})"


class RoomParticipant(models.Model):
    room = models.ForeignKey(VideoRoom, on_delete=models.CASCADE, related_name="participants")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="video_room_participations",
    )
    is_active = models.BooleanField(default=True)
    is_muted = models.BooleanField(default=False)
    is_camera_off = models.BooleanField(default=False)
    is_hand_raised = models.BooleanField(default=False)
    is_screen_sharing = models.BooleanField(default=False)
    joined_at = models.DateTimeField(auto_now_add=True)
    last_seen = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("room", "user")
        ordering = ["-is_active", "joined_at"]

    def __str__(self):
        return f"{self.user.username} in {self.room.room_code}"


class RoomSignal(models.Model):
    SIGNAL_OFFER = "offer"
    SIGNAL_ANSWER = "answer"
    SIGNAL_ICE = "ice"
    SIGNAL_CHOICES = (
        (SIGNAL_OFFER, "SDP Offer"),
        (SIGNAL_ANSWER, "SDP Answer"),
        (SIGNAL_ICE, "ICE Candidate"),
    )

    room = models.ForeignKey(VideoRoom, on_delete=models.CASCADE, related_name="signals")
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="sent_video_signals",
    )
    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="received_video_signals",
    )
    signal_type = models.CharField(max_length=20, choices=SIGNAL_CHOICES)
    payload = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]


class RoomChatMessage(models.Model):
    room = models.ForeignKey(VideoRoom, on_delete=models.CASCADE, related_name="messages")
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="video_chat_messages",
    )
    content = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]
