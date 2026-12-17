
from django.urls import path
from .views import (
    TeacherProfileView,
    TeacherMySubjectsView,
    AssignmentListView, 
    AssignmentCreateView, 
    AssignmentDetailView,
    AssignmentSubmissionsView,
    AssignmentGradeView,
    TeacherTestListCreateView,
    TestMarksCreateView,
    StudentMarksListView, 
    GetTimeTableView,
    TeacherClassesView,
    TeacherStudentListView,
)
from Users.views import CommonTimetableView, CommonNoticeView, MarkNoticesReadView

urlpatterns = [
    path(
        "myprofile/", 
        TeacherProfileView.as_view(), 
        name="teacher-my-profile"
    ),

    path(
        "profile/", 
        TeacherProfileView.as_view(), 
        name="teacher-profile"
    ),

    path(
        "students/", 
        TeacherStudentListView.as_view(), 
        name="teacher-student-list"
    ),

    path(
        "my-subjects/", 
        TeacherMySubjectsView.as_view(), 
        name="teacher-my-subjects"
    ),

    path(
        "my-timetable/", 
        GetTimeTableView.as_view(), 
        name="teacher-my-timetable"
    ),

    path("my-marks/", 
        StudentMarksListView.as_view(), 
        name="teacher-my-marks"
    ),

    path(
        "classes/", 
        TeacherClassesView.as_view(), 
        name="teacher-classes"),
    
    path(
        "assignments/",
        AssignmentListView.as_view(),
        name="assignment-list"
    ),

    path(
        'assignments/create/', 
        AssignmentCreateView.as_view(),
        name='assignment-create'
    ),

    path(
        "assignments/<int:pk>/",
        AssignmentDetailView.as_view(),
        name="assignment-detail"
    ),

    path(
        "assignments/<int:pk>/submissions/",
        AssignmentSubmissionsView.as_view(),
        name="assignment-submissions"
    ),

    path(
        "assignments/grade/",
        AssignmentGradeView.as_view(),
        name="assignment-grade"
    ),

    path(
        "tests/",
        TeacherTestListCreateView.as_view(),
        name="teacher-tests"
    ),

    path(
        'testmarks/create/', 
        TestMarksCreateView.as_view(), 
        name='testmarks-create'
    ),
    path(
        'testmarks/<int:pk>/',
        TestMarksCreateView.as_view(),
        name='testmarks-detail'
    ),

    path(
        "marks/",
        StudentMarksListView.as_view(),
        name="student-marks-list"
    ),

    path(
        "timetable/", 
        GetTimeTableView.as_view(),
        name="teacher-timetable"
    ),

    path(
        "class-timetable/",
        CommonTimetableView.as_view(),
        name="teacher-class-timetable"
    ),

    path(
        "notices/", 
        CommonNoticeView.as_view(),
        name="teacher-notices"
    ),
    path(
        "notices/mark-read/",
        MarkNoticesReadView.as_view(),
        name="teacher-notices-mark-read",
    ),
]