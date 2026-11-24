
from django.urls import path
from .views import (
    StudentProfileView, 
    StudentAssignmentListView,
    AssignmentUploadView, 
    StudentAllTestMarksView,
    StudentTimetableView,
    StudentTestListView,
    StudentTestDetailView,
    StudentAttemptTestView,
    StudentCurrentAttemptView,
    StudentSaveAnswerView,
    StudentSubmitAttemptView,
    StudentTestResultView,
)

urlpatterns = [
    path('myprofile/', StudentProfileView.as_view(), name='my-profile'),
    path('profile/', StudentProfileView.as_view(), name='profile'),
    path('assignments/', StudentAssignmentListView.as_view(), name='student-assignments'),
    path('assignments/upload/', AssignmentUploadView.as_view(), name='assignment-upload'),
    path('my-marks/', StudentAllTestMarksView.as_view(), name='my-marks'),
    path('timetable/', StudentTimetableView.as_view(), name='student-timetable'),

    # Test Attempt URLs in Student App
    path('tests/', StudentTestListView.as_view(), name='student-tests-list'),
    path('tests/<int:pk>/', StudentTestDetailView.as_view(), name='student-test-detail'),
    path('tests/<int:pk>/attempt/', StudentAttemptTestView.as_view(), name='student-attempt-test'),
    path('tests/<int:pk>/attempts/', StudentAttemptTestView.as_view(), name='student-test-attempts'),
    path('tests/<int:pk>/current-attempt/', StudentCurrentAttemptView.as_view(), name='student-current-attempt'),
    path('tests/<int:pk>/attempts/current/', StudentCurrentAttemptView.as_view(), name='student-test-attempts-current'),
    path('tests/attempts/<int:attempt_id>/answers/', StudentSaveAnswerView.as_view(), name='student-save-answer'),
    path('tests/attempts/<int:attempt_id>/submit/', StudentSubmitAttemptView.as_view(), name='student-submit-attempt'),
    path('tests/attempts/<int:attempt_id>/result/', StudentTestResultView.as_view(), name='student-attempt-result'),

    # Examinations aliases
    path('examinations/', StudentTestListView.as_view(), name='student-examinations-list'),
    path('examinations/<int:pk>/', StudentTestDetailView.as_view(), name='student-examinations-detail'),
    path('examinations/<int:pk>/take/', StudentCurrentAttemptView.as_view(), name='student-examinations-take'),
]