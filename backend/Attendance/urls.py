from django.urls import path
from .views import (
    # Management
    ManagementAttendanceSettingsView,
    ManagementPeriodConfigView,
    ManagementTeacherPermissionsView,
    ManagementAttendanceSummaryView,
    ManagementAttendanceReportsView,
    ManagementStudentsAttendanceView,
    ManagementStudentHistoryView,
    ManagementSessionsView,
    ManagementSessionReopenView,
    ManagementRecordCorrectionView,
    ManagementAttendanceExportView,

    # Principal
    PrincipalAttendanceSummaryView,
    PrincipalStudentsAttendanceView,
    PrincipalStudentHistoryView,
    PrincipalAttendanceReportsView,
    PrincipalSessionsView,
    PrincipalSessionReopenView,
    PrincipalRecordCorrectionView,
    PrincipalAuditLogsView,
    PrincipalAttendanceExportView,

    # Teacher
    TeacherClassesView,
    TeacherStudentsAttendanceView,
    TeacherStudentHistoryView,
    TeacherSessionsView,
    TeacherSessionDetailView,
    TeacherGenerateCodeView,
    TeacherCloseCodeView,
    TeacherManualRecordsView,
    TeacherFinalizeSessionView,
    TeacherAttendanceReportsView,
    TeacherAttendanceExportView,

    # Student
    StudentAttendanceSummaryView,
    StudentAttendanceHistoryView,
    StudentSubmitCodeView,
)

urlpatterns = [
    # ─── Management Endpoints ───────────────────────────────────────────────
    path("management/settings/", ManagementAttendanceSettingsView.as_view(), name="attendance-management-settings"),
    path("management/periods/", ManagementPeriodConfigView.as_view(), name="attendance-management-periods"),
    path("management/periods/<int:pk>/", ManagementPeriodConfigView.as_view(), name="attendance-management-period-detail"),
    path("management/teacher-permissions/", ManagementTeacherPermissionsView.as_view(), name="attendance-management-teacher-permissions"),
    path("management/teacher-permissions/<int:teacher_id>/", ManagementTeacherPermissionsView.as_view(), name="attendance-management-teacher-permission-detail"),
    path("management/summary/", ManagementAttendanceSummaryView.as_view(), name="attendance-management-summary"),
    path("management/reports/", ManagementAttendanceReportsView.as_view(), name="attendance-management-reports"),
    path("management/students/", ManagementStudentsAttendanceView.as_view(), name="attendance-management-students"),
    path("management/students/<int:student_id>/history/", ManagementStudentHistoryView.as_view(), name="attendance-management-student-history"),
    path("management/sessions/", ManagementSessionsView.as_view(), name="attendance-management-sessions"),
    path("management/sessions/<int:session_id>/reopen/", ManagementSessionReopenView.as_view(), name="attendance-management-session-reopen"),
    path("management/records/<int:record_id>/", ManagementRecordCorrectionView.as_view(), name="attendance-management-record-correction"),
    path("management/export/", ManagementAttendanceExportView.as_view(), name="attendance-management-export"),

    # ─── Principal Endpoints ────────────────────────────────────────────────
    path("principal/summary/", PrincipalAttendanceSummaryView.as_view(), name="attendance-principal-summary"),
    path("principal/students/", PrincipalStudentsAttendanceView.as_view(), name="attendance-principal-students"),
    path("principal/students/<int:student_id>/history/", PrincipalStudentHistoryView.as_view(), name="attendance-principal-student-history"),
    path("principal/reports/", PrincipalAttendanceReportsView.as_view(), name="attendance-principal-reports"),
    path("principal/sessions/", PrincipalSessionsView.as_view(), name="attendance-principal-sessions"),
    path("principal/sessions/<int:session_id>/reopen/", PrincipalSessionReopenView.as_view(), name="attendance-principal-session-reopen"),
    path("principal/records/<int:record_id>/", PrincipalRecordCorrectionView.as_view(), name="attendance-principal-record-correction"),
    path("principal/audit-logs/", PrincipalAuditLogsView.as_view(), name="attendance-principal-audit-logs"),
    path("principal/export/", PrincipalAttendanceExportView.as_view(), name="attendance-principal-export"),

    # ─── Teacher Endpoints ──────────────────────────────────────────────────
    path("teacher/classes/", TeacherClassesView.as_view(), name="attendance-teacher-classes"),
    path("teacher/students/", TeacherStudentsAttendanceView.as_view(), name="attendance-teacher-students"),
    path("teacher/students/<int:student_id>/history/", TeacherStudentHistoryView.as_view(), name="attendance-teacher-student-history"),
    path("teacher/sessions/", TeacherSessionsView.as_view(), name="attendance-teacher-sessions"),
    path("teacher/sessions/<int:session_id>/", TeacherSessionDetailView.as_view(), name="attendance-teacher-session-detail"),
    path("teacher/sessions/<int:session_id>/generate-code/", TeacherGenerateCodeView.as_view(), name="attendance-teacher-generate-code"),
    path("teacher/sessions/<int:session_id>/close-code/", TeacherCloseCodeView.as_view(), name="attendance-teacher-close-code"),
    path("teacher/sessions/<int:session_id>/manual-records/", TeacherManualRecordsView.as_view(), name="attendance-teacher-manual-records"),
    path("teacher/records/<int:record_id>/", ManagementRecordCorrectionView.as_view(), name="attendance-teacher-record-correction"),
    path("teacher/sessions/<int:session_id>/finalize/", TeacherFinalizeSessionView.as_view(), name="attendance-teacher-finalize-session"),
    path("teacher/reports/", TeacherAttendanceReportsView.as_view(), name="attendance-teacher-reports"),
    path("teacher/export/", TeacherAttendanceExportView.as_view(), name="attendance-teacher-export"),

    # ─── Student Endpoints ──────────────────────────────────────────────────
    path("student/my-summary/", StudentAttendanceSummaryView.as_view(), name="attendance-student-my-summary"),
    path("student/my-history/", StudentAttendanceHistoryView.as_view(), name="attendance-student-my-history"),
    path("student/submit-code/", StudentSubmitCodeView.as_view(), name="attendance-student-submit-code"),
]
