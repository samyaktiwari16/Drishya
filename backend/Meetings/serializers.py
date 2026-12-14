from rest_framework import serializers
from .models import VideoRoom, RoomParticipant, RoomSignal, RoomChatMessage


class RoomParticipantSerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(source="user.id", read_only=True)
    username = serializers.CharField(source="user.username", read_only=True)
    full_name = serializers.SerializerMethodField()
    role = serializers.CharField(source="user.role", read_only=True)

    class Meta:
        model = RoomParticipant
        fields = [
            "id",
            "user_id",
            "username",
            "full_name",
            "role",
            "is_active",
            "is_muted",
            "is_camera_off",
            "is_hand_raised",
            "is_screen_sharing",
            "joined_at",
            "last_seen",
        ]

    def get_full_name(self, obj):
        return obj.user.get_full_name() or obj.user.username


class RoomChatMessageSerializer(serializers.ModelSerializer):
    sender_id = serializers.IntegerField(source="sender.id", read_only=True)
    sender_name = serializers.SerializerMethodField()
    sender_role = serializers.CharField(source="sender.role", read_only=True)

    class Meta:
        model = RoomChatMessage
        fields = [
            "id",
            "sender_id",
            "sender_name",
            "sender_role",
            "content",
            "created_at",
        ]

    def get_sender_name(self, obj):
        return obj.sender.get_full_name() or obj.sender.username


class RoomSignalSerializer(serializers.ModelSerializer):
    sender_id = serializers.IntegerField(source="sender.id", read_only=True)

    class Meta:
        model = RoomSignal
        fields = [
            "id",
            "sender_id",
            "signal_type",
            "payload",
            "created_at",
        ]


class VideoRoomSerializer(serializers.ModelSerializer):
    host_id = serializers.IntegerField(source="host.id", read_only=True)
    host_name = serializers.SerializerMethodField()
    host_role = serializers.CharField(source="host.role", read_only=True)
    class_section_name = serializers.SerializerMethodField()
    subject_name = serializers.CharField(source="subject.name", read_only=True, default=None)
    active_participants_count = serializers.SerializerMethodField()

    class Meta:
        model = VideoRoom
        fields = [
            "id",
            "title",
            "description",
            "room_code",
            "room_type",
            "host_id",
            "host_name",
            "host_role",
            "class_section",
            "class_section_name",
            "subject",
            "subject_name",
            "status",
            "scheduled_for",
            "started_at",
            "ended_at",
            "created_at",
            "active_participants_count",
        ]
        read_only_fields = ["id", "room_code", "host_id", "host_name", "host_role", "started_at", "ended_at", "created_at"]

    def get_host_name(self, obj):
        return obj.host.get_full_name() or obj.host.username

    def get_class_section_name(self, obj):
        if obj.class_section:
            return str(obj.class_section)
        return None

    def get_active_participants_count(self, obj):
        return obj.participants.filter(is_active=True).count()
