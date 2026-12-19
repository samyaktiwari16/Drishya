
from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static

urlpatterns = [

    path('admin/', admin.site.urls),
    path('users/', include('Users.urls')),
    path('principal/', include('Principal.urls')),
    path('teacher/', include('Teacher.urls')),
    path('student/', include('Student.urls')),
    path('management/', include('Management.urls')),
    path('library/', include('Library.urls')),
    path('attendance/', include('Attendance.urls')),
    path('tests/', include('Examinations.urls')),
    path('examinations/', include('Examinations.urls')),
    path('meetings/', include('Meetings.urls')),

] + static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
