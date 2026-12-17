
from django.urls import path


from .views import (
  LoginView, 
  RefreshTokenView, 
  CommonTimetableView, 
  CommonNoticeView,
  MarkNoticesReadView,
  ForgotPasswordView, 
  ResetPasswordView,
  ChangePasswordView,
  AuthProvidersView,
  GoogleOAuthLoginView,
  GitHubOAuthLoginView,
  UserProfileView,
  ProfileUpdateAPIView,
  UserStatusToggleAPIView,
)

urlpatterns = [
    
    path(
        "login/", 
        LoginView.as_view(), 
        name="login"
        ),

    path(
        "token/refresh/",
        RefreshTokenView.as_view(),
        name="token_refresh",
    ),

    path(
        "profile/",
        UserProfileView.as_view(),
        name="user-profile",
    ),

    path(
        "staff/<int:user_id>/profile/",
        ProfileUpdateAPIView.as_view(),
        name="staff-profile-update",
    ),
    path(
        "users/<int:user_id>/profile/",
        ProfileUpdateAPIView.as_view(),
        name="user-profile-update",
    ),

    path(
        "staff/<int:user_id>/toggle-active/",
        UserStatusToggleAPIView.as_view(),
        name="staff-toggle-active",
    ),
    path(
        "users/<int:user_id>/toggle-active/",
        UserStatusToggleAPIView.as_view(),
        name="user-toggle-active",
    ),

    path(
        "timetable/",
        CommonTimetableView.as_view(),
        name="common-timetable",
    ),

    path(
        "notices/",
        CommonNoticeView.as_view(),
        name="common-notices",
    ),
    path(
        "notices/mark-read/",
        MarkNoticesReadView.as_view(),
        name="common-notices-mark-read",
    ),

    path(
        "forgot-password/",
        ForgotPasswordView.as_view(),
        name="forgot-password",
    ),
    path(
        "reset-password/",
        ResetPasswordView.as_view(),
        name="reset-password",
    ),
    path(
        "change-password/",
        ChangePasswordView.as_view(),
        name="change-password",
    ),
    path(
        "auth/providers/",
        AuthProvidersView.as_view(),
        name="auth-providers",
    ),
    path(
        "auth/google/",
        GoogleOAuthLoginView.as_view(),
        name="auth-google",
    ),
    path(
        "auth/github/",
        GitHubOAuthLoginView.as_view(),
        name="auth-github",
    ),
]