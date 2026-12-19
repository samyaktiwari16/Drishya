from django.urls import path
from .views import (
    PrincipalProfileView,
    PrincipalDashboardView,
    PrincipalAllUsersView,
    PrincipalManagementListView,
    PrincipalTeachersListView,
    PrincipalLibrariansListView,
    PrincipalStudentsListView,
    PrincipalUserDetailView,
    PrincipalToggleUserActiveView,
    PrincipalOverviewView,
)

urlpatterns = [
    path("profile/", PrincipalProfileView.as_view(), name="principal-profile"),
    path("dashboard/", PrincipalDashboardView.as_view(), name="principal-dashboard"),
    path("overview/", PrincipalOverviewView.as_view(), name="principal-overview"),
    path("users/", PrincipalAllUsersView.as_view(), name="principal-all-users"),
    path("users/<int:user_id>/", PrincipalUserDetailView.as_view(), name="principal-user-detail"),
    path(
        "users/<int:user_id>/toggle-active/",
        PrincipalToggleUserActiveView.as_view(),
        name="principal-user-toggle-active",
    ),
    path("management/", PrincipalManagementListView.as_view(), name="principal-management-list"),
    path("teachers/", PrincipalTeachersListView.as_view(), name="principal-teachers-list"),
    path("librarians/", PrincipalLibrariansListView.as_view(), name="principal-librarians-list"),
    path("students/", PrincipalStudentsListView.as_view(), name="principal-students-list"),
]
