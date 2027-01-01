from django.urls import path
from .views import (
    IceServersView,
    LiveKitModerateView,
    LiveKitTokenView,
    MeetingOptionsView,
    VideoRoomListCreateView,
    JoinRoomByCodeView,
    RoomDetailView,
    RoomSyncView,
    RoomChatView,
    LeaveRoomView,
    EndRoomView,
)

urlpatterns = [
    path("token/", LiveKitTokenView.as_view(), name="meetings-livekit-token"),
    path("moderate/", LiveKitModerateView.as_view(), name="meetings-livekit-moderate"),
    path("ice-servers/", IceServersView.as_view(), name="meetings-ice-servers"),
    path("options/", MeetingOptionsView.as_view(), name="meetings-options"),
    path("rooms/", VideoRoomListCreateView.as_view(), name="meetings-room-list-create"),
    path("rooms/join/", JoinRoomByCodeView.as_view(), name="meetings-room-join"),
    path("rooms/<str:room_code>/", RoomDetailView.as_view(), name="meetings-room-detail"),
    path("rooms/<str:room_code>/sync/", RoomSyncView.as_view(), name="meetings-room-sync"),
    path("rooms/<str:room_code>/chat/", RoomChatView.as_view(), name="meetings-room-chat"),
    path("rooms/<str:room_code>/leave/", LeaveRoomView.as_view(), name="meetings-room-leave"),
    path("rooms/<str:room_code>/end/", EndRoomView.as_view(), name="meetings-room-end"),
]
