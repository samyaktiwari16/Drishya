from django.contrib import admin
from .models import VideoRoom, RoomParticipant, RoomSignal, RoomChatMessage

admin.site.register(VideoRoom)
admin.site.register(RoomParticipant)
admin.site.register(RoomSignal)
admin.site.register(RoomChatMessage)
