from django.urls import path
from .views import (
    TeacherAssignmentsView,
    TeacherTimetableView,
    CheckTestConflictsView,
    TeacherTestListCreateView,
    TeacherTestDetailView,
    TestStatusUpdateView,
    TestImageUploadView,
    TestSubmissionsListView,
    SubmissionDetailView,
    EvaluateSubmissionView,
    ReopenSubmissionView,
    AutoGradeTestView,
    PublishResultsView,
    ExportTestResultsCSVView,
    StudentTestsListView,
    StudentTestDetailView,
    StartOrResumeAttemptView,
    CurrentAttemptView,
    SaveAnswerView,
    SubmitAttemptView,
    StudentTestResultView,
    ManagementTestListView,
    ManagementTestAnalyticsView,
    ManagementStudentAcademicDetailView,
    ReportCardRemarkListView,
    GenerateReportCardRemarksView,
    ApproveReportCardRemarkView,
    BulkPublishReportCardRemarksView,
)

urlpatterns = [
    # Teacher APIs
    path("teacher/assignments/", TeacherAssignmentsView.as_view(), name="teacher-assignments"),
    path("teacher/timetable/", TeacherTimetableView.as_view(), name="teacher-timetable"),
    path("teacher/check-conflicts/", CheckTestConflictsView.as_view(), name="test-conflicts"),
    path("teacher/", TeacherTestListCreateView.as_view(), name="teacher-test-list-create"),
    path("upload-image/", TestImageUploadView.as_view(), name="test-upload-image"),

    path("<int:pk>/", TeacherTestDetailView.as_view(), name="test-detail"),
    path("<int:pk>/submissions/", TestSubmissionsListView.as_view(), name="test-submissions"),
    path("<int:pk>/submissions/<int:submission_id>/", SubmissionDetailView.as_view(), name="submission-detail"),
    path("<int:pk>/submissions/<int:submission_id>/evaluate/", EvaluateSubmissionView.as_view(), name="submission-evaluate"),
    path("<int:pk>/submissions/<int:submission_id>/reopen/", ReopenSubmissionView.as_view(), name="submission-reopen"),
    path("<int:pk>/auto-grade/", AutoGradeTestView.as_view(), name="test-auto-grade"),
    path("<int:pk>/results/publish/", PublishResultsView.as_view(), name="publish-results"),
    path("<int:pk>/results/export/", ExportTestResultsCSVView.as_view(), name="export-results-csv"),

    # Student APIs
    path("student/", StudentTestsListView.as_view(), name="student-tests-list"),
    path("student/<int:pk>/", StudentTestDetailView.as_view(), name="student-test-detail"),
    path("<int:pk>/attempts/", StartOrResumeAttemptView.as_view(), name="start-attempt"),
    path("<int:pk>/attempts/current/", CurrentAttemptView.as_view(), name="current-attempt"),
    path("attempts/<int:attempt_id>/answers/", SaveAnswerView.as_view(), name="save-answer"),
    path("attempts/<int:attempt_id>/submit/", SubmitAttemptView.as_view(), name="submit-attempt"),
    path("attempts/<int:attempt_id>/result/", StudentTestResultView.as_view(), name="attempt-result"),

    # Catch-all test status action (publish, complete, schedule, archive) - must come AFTER specific <int:pk>/<subpath>/ routes
    path("<int:pk>/<str:action_type>/", TestStatusUpdateView.as_view(), name="test-status-update"),

    # Auto-generated Report-Card Remarks APIs (Template-First + Optional LLM Polish + Teacher Approve/Publish)
    path("remarks/", ReportCardRemarkListView.as_view(), name="report-card-remarks-list"),
    path("remarks/generate/", GenerateReportCardRemarksView.as_view(), name="report-card-remarks-generate"),
    path("remarks/publish-bulk/", BulkPublishReportCardRemarksView.as_view(), name="report-card-remarks-publish-bulk"),
    path("remarks/<int:remark_id>/approve/", ApproveReportCardRemarkView.as_view(), name="report-card-remarks-approve"),

    # Management & Principal APIs
    path("management/", ManagementTestListView.as_view(), name="management-tests-list"),
    path("management/analytics/", ManagementTestAnalyticsView.as_view(), name="management-analytics"),
    path("management/student-analytics/<int:student_id>/", ManagementStudentAcademicDetailView.as_view(), name="management-student-analytics"),
]
