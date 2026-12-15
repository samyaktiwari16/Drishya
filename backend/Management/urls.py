
from django.urls import path
from Users.views import UserProfileView
from .views import (
    StudentRegisterView, 
    StaffRegisterView,
    ClassSectionListCreateView, 
    ClassSectionDetailView,
    DeactivateClassSectionView,
    SubjectListCreateView,
    SubjectDetailView,
    SubjectAssignTeachersView,
    TeacherClassSubjectListCreateView,
    TeacherClassSubjectDetailView,
    TimetableListCreateView,
    TimetableDetailView,
    AITimetableContextView,
    AITimetableParseView,
    AITimetableGenerateView,
    AITimetableEditView,
    AITimetablePublishView,
    TeacherListView,
    TeacherAssignSubjectsView,
    TeacherAssignClassesView,
    ClassSectionAssignTeachersView,
    NoticeListCreateView,
    NoticeDetailView,
    StudentListView,
    DashboardStatsView,
    ManagementStaffListView,
    LibrarianListView,
)

urlpatterns = [
    path(
        "profile/",
        UserProfileView.as_view(),
        name="management-profile"
    ),

    path(
        "staff/",
        ManagementStaffListView.as_view(),
        name="management-staff-list"
    ),

    path(
        "librarians/",
        LibrarianListView.as_view(),
        name="management-librarian-list"
    ),

    path(
        "students/",
        StudentListView.as_view(),
        name="management-student-list"
    ),

    path(
        "stats/",
        DashboardStatsView.as_view(),
        name="management-dashboard-stats"
    ),

    path(
        'register-student/',
        StudentRegisterView.as_view(),
        name='student-register'
    ),

    path(
        'register-staff/',
        StaffRegisterView.as_view(),
        name='staff-register'
    ),

    path(
        "class-sections/",
        ClassSectionListCreateView.as_view(),
        name="class-section-list-create"
    ),

    path(
        "class-sections/<int:pk>/",
        ClassSectionDetailView.as_view(),
        name="class-section-detail"
    ),

    path(
        "class-sections/<int:pk>/deactivate/",
        DeactivateClassSectionView.as_view(),
        name="deactivate-class-section"
    ),

    path(
        "subjects/",
        SubjectListCreateView.as_view(),
        name="subject-list-create"
    ),

    path(
        "subjects/<int:pk>/",
        SubjectDetailView.as_view(),
        name="subject-detail"
    ),

    path(
        "subjects/<int:pk>/assign-teachers/",
        SubjectAssignTeachersView.as_view(),
        name="subject-assign-teachers"
    ),

    path(
        "subjects/<int:pk>/teachers/",
        SubjectAssignTeachersView.as_view(),
        name="subject-teachers"
    ),

    path(
        "teachers/",
        TeacherListView.as_view(),
        name="management-teacher-list"
    ),

    path(
        "teachers/<int:pk>/assign-subjects/",
        TeacherAssignSubjectsView.as_view(),
        name="teacher-assign-subjects"
    ),

    path(
        "teachers/<int:pk>/assign-classes/",
        TeacherAssignClassesView.as_view(),
        name="teacher-assign-classes"
    ),

    path(
        "class-sections/<int:pk>/assign-teachers/",
        ClassSectionAssignTeachersView.as_view(),
        name="class-section-assign-teachers"
    ),

    path(
        "teacher-class-subjects/",
        TeacherClassSubjectListCreateView.as_view(),
        name="teacher-class-subject-list-create"
    ),

    path(
        "teacher-class-subjects/<int:pk>/",
        TeacherClassSubjectDetailView.as_view(),
        name="teacher-class-subject-detail"
    ),

    path(
        "timetable/",
        TimetableListCreateView.as_view(),
        name="timetable-list-create"
    ),

    path(
        "timetable/<int:pk>/",
        TimetableDetailView.as_view(),
        name="timetable-detail"
    ),

    path(
        "timetable/ai/context/",
        AITimetableContextView.as_view(),
        name="ai-timetable-context"
    ),
    path(
        "timetable/ai/parse/",
        AITimetableParseView.as_view(),
        name="ai-timetable-parse"
    ),
    path(
        "timetable/ai/generate/",
        AITimetableGenerateView.as_view(),
        name="ai-timetable-generate"
    ),
    path(
        "timetable/ai/edit/",
        AITimetableEditView.as_view(),
        name="ai-timetable-edit"
    ),
    path(
        "timetable/ai/publish/",
        AITimetablePublishView.as_view(),
        name="ai-timetable-publish"
    ),

    path(
        "notices/",
        NoticeListCreateView.as_view(),
        name="notice-list-create"
    ),

    path(
        "notices/<int:pk>/",
        NoticeDetailView.as_view(),
        name="notice-detail"
    ),
]

