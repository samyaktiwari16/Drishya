
import json
import secrets
import urllib.error
import urllib.parse
import urllib.request

from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import (
    TokenObtainPairView,
    TokenRefreshView,
)
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny
from .permission import can_edit_staff
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework import status


from .serializers import (
    CustomTokenObtainPairSerializer,
    ForgotPasswordSerializer,
    ResetPasswordSerializer,
    ChangePasswordSerializer,
)
from Management.serializers import (
    TimetableSerializer,
    NoticeSerializer,
)

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.contrib.auth.tokens import default_token_generator
from django.utils.encoding import force_bytes, force_str
from django.utils.http import (
    urlsafe_base64_encode,
    urlsafe_base64_decode,
)

from Management.models import Timetable, Notice, NoticeRead
from Drishya.cache_utils import cache_get_or_set
from .tasks import dispatch_email


User = get_user_model()


class LoginView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer


class RefreshTokenView(TokenRefreshView):
    pass


class CommonTimetableView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        class_id = request.query_params.get("class_section") or request.query_params.get("class")
        standard = request.query_params.get("standard")
        section = request.query_params.get("section")
        day = request.query_params.get("day")

        def build():
            timetable = Timetable.objects.select_related(
                "class_section",
                "subject",
                "teacher__user"
            ).all()

            if class_id:
                timetable = timetable.filter(class_section_id=class_id)
            if standard:
                timetable = timetable.filter(class_section__standard=standard)
            if section:
                timetable = timetable.filter(class_section__section=section)
            if day and day.upper() != "ALL":
                timetable = timetable.filter(day=day.upper())

            return TimetableSerializer(timetable, many=True).data

        data, _hit = cache_get_or_set(
            "timetable",
            [class_id or "", standard or "", section or "", (day or "").upper()],
            build,
            timeout=120,
        )
        return Response(data)


class CommonNoticeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        notice_date = request.query_params.get("date")

        def build():
            notices = Notice.objects.select_related(
                "created_by__user"
            ).filter(is_active=True).order_by("-created_at")

            if notice_date:
                notices = notices.filter(created_at__date=notice_date)

            return NoticeSerializer(notices, many=True).data

        data, _hit = cache_get_or_set(
            "notices",
            [notice_date or ""],
            build,
            timeout=120,
        )

        read_ids = set(
            NoticeRead.objects.filter(user=request.user).values_list("notice_id", flat=True)
        )
        enriched = [
            {**item, "is_read": item.get("id") in read_ids}
            for item in data
        ]
        return Response(enriched)


class MarkNoticesReadView(APIView):
    """Marks specific or all active notices as read for the authenticated user."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        notice_ids = request.data.get("notice_ids")
        single_id = request.data.get("notice_id")
        mark_all = bool(request.data.get("mark_all"))

        active_qs = Notice.objects.filter(is_active=True)

        target_ids = []
        if single_id is not None:
            try:
                target_ids.append(int(single_id))
            except (TypeError, ValueError):
                pass
        if isinstance(notice_ids, list):
            for nid in notice_ids:
                try:
                    target_ids.append(int(nid))
                except (TypeError, ValueError):
                    pass

        if target_ids and not mark_all:
            qs = active_qs.filter(id__in=target_ids)
        else:
            qs = active_qs

        valid_ids = list(qs.values_list("id", flat=True))
        if valid_ids:
            already_read = set(
                NoticeRead.objects.filter(
                    user=request.user,
                    notice_id__in=valid_ids,
                ).values_list("notice_id", flat=True)
            )
            to_create = [
                NoticeRead(notice_id=nid, user=request.user)
                for nid in valid_ids
                if nid not in already_read
            ]
            if to_create:
                NoticeRead.objects.bulk_create(to_create, ignore_conflicts=True)

        total_active = active_qs.count()
        total_read = NoticeRead.objects.filter(
            user=request.user,
            notice__is_active=True,
        ).count()

        return Response(
            {
                "marked_count": len(valid_ids),
                "unread_count": max(0, total_active - total_read),
            },
            status=status.HTTP_200_OK,
        )


def _otp_cache_key(user_id: int) -> str:
    return f"drishya:pw_otp:{user_id}"


def _issue_jwt_for_user(user) -> dict:
    refresh = CustomTokenObtainPairSerializer.get_token(user)
    payload = {
        "refresh": str(refresh),
        "access": str(refresh.access_token),
        "username": user.username,
        "role": user.role,
    }
    if user.role == "MANAGEMENT" and hasattr(user, "management_profile"):
        payload["management_level"] = user.management_profile.management_level
    elif user.role == "PRINCIPAL":
        payload["management_level"] = "HEAD"
    return payload


class ForgotPasswordView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = ForgotPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        lookup = serializer.validated_data["lookup"]

        users = User.objects.filter(
            Q(email__iexact=lookup) | Q(username__iexact=lookup),
            is_active=True,
        ).exclude(email="")

        if users.count() == 1:
            user = users.first()
            if (user.role or "").upper() == "PRINCIPAL":
                return Response(
                    {"detail": "Principal account password cannot be changed or reset."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = default_token_generator.make_token(user)
            otp = f"{secrets.randbelow(900000) + 100000}"
            cache.set(_otp_cache_key(user.pk), otp, timeout=settings.PASSWORD_RESET_TIMEOUT)

            reset_link = (
                f"{settings.FRONTEND_URL}/reset-password"
                f"?uid={uid}&token={token}"
            )

            dispatch_email(
                subject="Reset your Drishya password",
                body_lines=[
                    f"Hello {user.get_full_name() or user.username},",
                    "We received a request to reset your Drishya account password.",
                    f"Your 6-digit verification code (valid for 10 minutes): {otp}",
                    f"Or open this secure reset link: {reset_link}",
                    "If you did not request this, you can safely ignore this email.",
                ],
                recipient_list=[user.email],
                badge="Account Security",
            )

        return Response(
            {
                "message": (
                    "If an eligible account exists for this email or username, "
                    "a password reset link and 6-digit verification code have been sent."
                )
            },
            status=status.HTTP_200_OK,
        )


class ResetPasswordView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        user = None
        uid_val = (data.get("uid") or "").strip()
        token_val = (data.get("token") or "").strip()
        email_or_user = (data.get("email") or "").strip()
        otp_val = (data.get("otp") or "").strip()

        if uid_val and token_val:
            try:
                uid = force_str(urlsafe_base64_decode(uid_val))
                candidate = User.objects.get(pk=uid, is_active=True)
            except (TypeError, ValueError, OverflowError, User.DoesNotExist):
                return Response(
                    {"message": "Invalid or expired reset link."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if not default_token_generator.check_token(candidate, token_val):
                return Response(
                    {"message": "Invalid or expired reset link."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            user = candidate
        else:
            users = User.objects.filter(
                Q(email__iexact=email_or_user) | Q(username__iexact=email_or_user),
                is_active=True,
            )
            candidate = users.first() if users.count() == 1 else None
            cached_otp = cache.get(_otp_cache_key(candidate.pk)) if candidate else None
            if not candidate or not cached_otp or not secrets.compare_digest(str(cached_otp), otp_val):
                return Response(
                    {"message": "Invalid or expired verification code."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            user = candidate
            cache.delete(_otp_cache_key(user.pk))

        if (user.role or "").upper() == "PRINCIPAL":
            return Response(
                {"message": "Principal account password cannot be changed or reset."},
                status=status.HTTP_403_FORBIDDEN,
            )

        user.set_password(data["new_password"])
        user.save(update_fields=["password"])

        if user.email:
            dispatch_email(
                subject="Your Drishya password was reset",
                body_lines=[
                    f"Hello {user.get_full_name() or user.username},",
                    "Your Drishya account password has been reset successfully.",
                    "If you did not perform this change, please contact administration immediately.",
                ],
                recipient_list=[user.email],
                badge="Account Security",
            )

        return Response(
            {"message": "Password reset successful. Please log in."},
            status=status.HTTP_200_OK,
        )


class ChangePasswordView(APIView):
    """POST /users/change-password/ -> Authenticated user changes own password & receives mail."""
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        user = request.user
        if (user.role or "").upper() == "PRINCIPAL":
            return Response(
                {"detail": "Principal account password cannot be changed."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if not user.check_password(data["current_password"]):
            return Response(
                {"current_password": ["Current password is incorrect."]},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user.set_password(data["new_password"])
        user.save(update_fields=["password"])

        if user.email:
            dispatch_email(
                subject="Password Changed - Drishya SMS",
                body_lines=[
                    f"Hello {user.get_full_name() or user.username},",
                    "Your Drishya account password was updated from your profile settings.",
                    "If you did not perform this change, contact campus administration immediately.",
                ],
                recipient_list=[user.email],
                badge="Account Security",
            )

        return Response(
            {"message": "Password updated successfully."},
            status=status.HTTP_200_OK,
        )


class AuthProvidersView(APIView):
    """GET /users/auth/providers/ -> Reports configured OAuth providers to Login UI."""
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        return Response({
            "google_enabled": bool(getattr(settings, "GOOGLE_CLIENT_ID", "")),
            "google_client_id": getattr(settings, "GOOGLE_CLIENT_ID", ""),
            "github_enabled": bool(
                getattr(settings, "GITHUB_CLIENT_ID", "")
                and getattr(settings, "GITHUB_CLIENT_SECRET", "")
            ),
            "github_client_id": getattr(settings, "GITHUB_CLIENT_ID", ""),
        })


class GoogleOAuthLoginView(APIView):
    """
    POST /users/auth/google/
    Accepts { credential } (ID token) or { access_token } verified with Google OAuth APIs.
    """
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        client_id = getattr(settings, "GOOGLE_CLIENT_ID", "")
        if not client_id:
            return Response(
                {"detail": "Google Sign-In is not configured on the server (missing GOOGLE_CLIENT_ID)."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        id_token = (request.data.get("credential") or request.data.get("id_token") or "").strip()
        access_token = (request.data.get("access_token") or "").strip()
        if not id_token and not access_token:
            return Response(
                {"detail": "Google credential or access_token is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            if id_token:
                url = "https://oauth2.googleapis.com/tokeninfo?" + urllib.parse.urlencode({"id_token": id_token})
                req = urllib.request.Request(url, method="GET")
                with urllib.request.urlopen(req, timeout=8) as resp:
                    info = json.loads(resp.read().decode("utf-8"))
                if info.get("aud") != client_id:
                    return Response({"detail": "Google token audience mismatch."}, status=status.HTTP_401_UNAUTHORIZED)
            else:
                ti_url = "https://oauth2.googleapis.com/tokeninfo?" + urllib.parse.urlencode({"access_token": access_token})
                with urllib.request.urlopen(urllib.request.Request(ti_url), timeout=8) as resp:
                    ti_info = json.loads(resp.read().decode("utf-8"))
                if ti_info.get("aud") != client_id:
                    return Response({"detail": "Google access token audience mismatch."}, status=status.HTTP_401_UNAUTHORIZED)
                ui_req = urllib.request.Request(
                    "https://www.googleapis.com/oauth2/v3/userinfo",
                    headers={"Authorization": f"Bearer {access_token}"},
                )
                with urllib.request.urlopen(ui_req, timeout=8) as resp:
                    info = json.loads(resp.read().decode("utf-8"))
        except (urllib.error.URLError, ValueError, KeyError):
            return Response({"detail": "Unable to verify Google token."}, status=status.HTTP_401_UNAUTHORIZED)

        email = (info.get("email") or "").strip().lower()
        email_verified = info.get("email_verified") in (True, "true", "True")
        if not email or not email_verified:
            return Response({"detail": "Google account does not have a verified email."}, status=status.HTTP_400_BAD_REQUEST)

        users = User.objects.filter(email__iexact=email, is_active=True)
        if users.count() != 1:
            return Response(
                {"detail": f"No unique active Drishya account matches email '{email}'. Contact administration."},
                status=status.HTTP_403_FORBIDDEN,
            )

        user = users.first()
        dispatch_email(
            subject="New Sign-In via Google - Drishya SMS",
            body_lines=[
                f"Hello {user.get_full_name() or user.username},",
                "You successfully signed in to Drishya using Google OAuth.",
            ],
            recipient_list=[user.email],
            badge="Account Sign-In",
        )
        return Response(_issue_jwt_for_user(user), status=status.HTTP_200_OK)


class GitHubOAuthLoginView(APIView):
    """
    POST /users/auth/github/
    Accepts { code, redirect_uri } and exchanges it with GitHub OAuth APIs.
    """
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        client_id = getattr(settings, "GITHUB_CLIENT_ID", "")
        client_secret = getattr(settings, "GITHUB_CLIENT_SECRET", "")
        if not client_id or not client_secret:
            return Response(
                {"detail": "GitHub Sign-In is not configured on the server (missing GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET)."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        code = (request.data.get("code") or "").strip()
        redirect_uri = (request.data.get("redirect_uri") or "").strip()
        if not code:
            return Response({"detail": "GitHub OAuth code is required."}, status=status.HTTP_400_BAD_REQUEST)

        token_payload = {"client_id": client_id, "client_secret": client_secret, "code": code}
        if redirect_uri:
            token_payload["redirect_uri"] = redirect_uri

        try:
            req = urllib.request.Request(
                "https://github.com/login/oauth/access_token",
                data=urllib.parse.urlencode(token_payload).encode("utf-8"),
                headers={"Accept": "application/json", "Content-Type": "application/x-www-form-urlencoded"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=8) as resp:
                token_data = json.loads(resp.read().decode("utf-8"))

            gh_token = token_data.get("access_token")
            if not gh_token:
                return Response({"detail": "Invalid or expired GitHub authorization code."}, status=status.HTTP_401_UNAUTHORIZED)

            emails_req = urllib.request.Request(
                "https://api.github.com/user/emails",
                headers={
                    "Authorization": f"Bearer {gh_token}",
                    "Accept": "application/vnd.github+json",
                    "User-Agent": "Drishya-SMS",
                },
            )
            with urllib.request.urlopen(emails_req, timeout=8) as resp:
                emails_data = json.loads(resp.read().decode("utf-8"))
        except (urllib.error.URLError, ValueError, KeyError):
            return Response({"detail": "Unable to complete GitHub OAuth verification."}, status=status.HTTP_401_UNAUTHORIZED)

        verified_emails = [
            e.get("email", "").strip().lower()
            for e in (emails_data or [])
            if isinstance(e, dict) and e.get("verified")
        ]
        primary_emails = [
            e.get("email", "").strip().lower()
            for e in (emails_data or [])
            if isinstance(e, dict) and e.get("verified") and e.get("primary")
        ]
        email = (primary_emails or verified_emails or [""])[0]
        if not email:
            return Response({"detail": "GitHub account has no verified email address."}, status=status.HTTP_400_BAD_REQUEST)

        users = User.objects.filter(email__iexact=email, is_active=True)
        if users.count() != 1:
            return Response(
                {"detail": f"No unique active Drishya account matches email '{email}'. Contact administration."},
                status=status.HTTP_403_FORBIDDEN,
            )

        user = users.first()
        dispatch_email(
            subject="New Sign-In via GitHub - Drishya SMS",
            body_lines=[
                f"Hello {user.get_full_name() or user.username},",
                "You successfully signed in to Drishya using GitHub OAuth.",
            ],
            recipient_list=[user.email],
            badge="Account Sign-In",
        )
        return Response(_issue_jwt_for_user(user), status=status.HTTP_200_OK)


class UserProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        role = user.role
        data = {
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "role": role,
            "full_name": user.get_full_name() or user.username,
        }

        profile_obj = None
        if role == "TEACHER" and hasattr(user, "teacher_profile"):
            prof = user.teacher_profile
            profile_obj = prof
            data.update({
                "profile_id": prof.id,
                "employee_id": prof.employee_id,
                "qualification": prof.qualification,
                "year_of_experience": prof.year_of_experience,
                "joining_date": prof.joining_date,
                "assigned_subjects": [
                    {"id": s.id, "name": s.name, "code": s.code}
                    for s in prof.assigned_subjects.all()
                ],
                "class_section": (
                    f"{prof.class_section.first().standard} - {prof.class_section.first().section}"
                    if hasattr(prof, "class_section") and prof.class_section.exists()
                    else None
                ),
            })
        elif role == "STUDENT" and hasattr(user, "student_profile"):
            prof = user.student_profile
            profile_obj = prof
            class_teacher_name = "Unassigned"
            if prof.class_section:
                ct = getattr(prof.class_section, "class_teacher", None)
                if ct and ct.user:
                    class_teacher_name = ct.user.get_full_name() or ct.user.username
                else:
                    try:
                        from Management.models import TeacherClassSubject
                        tcs = TeacherClassSubject.objects.filter(
                            class_section=prof.class_section
                        ).select_related("teacher__user").first()
                        if tcs and tcs.teacher and tcs.teacher.user:
                            class_teacher_name = tcs.teacher.user.get_full_name() or tcs.teacher.user.username
                    except Exception:
                        pass

            data.update({
                "profile_id": prof.id,
                "admission_number": prof.admission_number,
                "admission_date": prof.admission_date,
                "emergency_contact_number": prof.emergency_contact_number,
                "class_section_id": prof.class_section_id,
                "class_section_name": str(prof.class_section) if prof.class_section else "Unassigned",
                "class_teacher_name": class_teacher_name,
            })
        elif role == "MANAGEMENT" and hasattr(user, "management_profile"):
            prof = user.management_profile
            profile_obj = prof
            data.update({
                "profile_id": prof.id,
                "employee_id": prof.employee_id,
                "management_level": prof.management_level,
                "qualification": prof.qualification,
                "year_of_experience": prof.year_of_experience,
                "joining_date": prof.joining_date,
            })
        elif role == "LIBRARIAN" and hasattr(user, "librarian_profile"):
            prof = user.librarian_profile
            profile_obj = prof
            data.update({
                "profile_id": prof.id,
                "employee_id": prof.employee_id,
                "qualification": prof.qualification,
                "year_of_experience": prof.year_of_experience,
                "joining_date": prof.joining_date,
            })
        elif role == "PRINCIPAL" and hasattr(user, "principal_profile"):
            prof = user.principal_profile
            profile_obj = prof
            data.update({
                "profile_id": prof.id,
                "employee_id": prof.employee_id,
                "qualification": prof.qualification,
                "year_of_experience": prof.year_of_experience,
                "joining_date": prof.joining_date,
            })
        elif role == "PRINCIPAL" and hasattr(user, "management_profile"):
            prof = user.management_profile
            profile_obj = prof
            data.update({
                "profile_id": prof.id,
                "employee_id": prof.employee_id,
                "management_level": "HEAD",
                "qualification": prof.qualification,
                "year_of_experience": prof.year_of_experience,
                "joining_date": prof.joining_date,
            })

        if profile_obj:
            data.update({
                "contact_number": profile_obj.contact_number or "",
                "blood_group": profile_obj.blood_group or "",
                "gender": profile_obj.gender or "",
                "dob": str(profile_obj.dob) if profile_obj.dob else None,
                "father_name": profile_obj.father_name or "",
                "mother_name": profile_obj.mother_name or "",
                "address": profile_obj.address or "",
                "profile_picture": (
                    request.build_absolute_uri(profile_obj.profile_picture.url)
                    if getattr(profile_obj, "profile_picture", None)
                    else None
                ),
            })

        return Response(data)

    def patch(self, request):
        raise PermissionDenied(
            "You cannot edit your own profile. Contact authorized management."
        )

    def put(self, request):
        raise PermissionDenied(
            "You cannot edit your own profile. Contact authorized management."
        )

def _parse_bool(val):
    if isinstance(val, bool):
        return val
    if isinstance(val, str):
        return val.strip().lower() in ("true", "1", "yes", "t")
    return bool(val)


class ProfileUpdateAPIView(APIView):
    permission_classes = [IsAuthenticated]

    # Fields editable by authorized managers.
    COMMON_FIELDS = {
        "first_name",
        "last_name",
        "email",
        "contact_number",
        "blood_group",
        "gender",
        "father_name",
        "mother_name",
        "address",
        "dob",
    }

    STAFF_FIELDS = {
        "qualification",
        "year_of_experience",
    }

    def _resolve_profile(self, target):
        if target.role == "STUDENT":
            return getattr(target, "student_profile", None)
        elif target.role == "TEACHER":
            return getattr(target, "teacher_profile", None)
        elif target.role == "LIBRARIAN":
            return getattr(target, "librarian_profile", None)
        elif target.role == "MANAGEMENT":
            return getattr(target, "management_profile", None)
        elif target.role == "PRINCIPAL":
            return getattr(target, "principal_profile", None) or getattr(target, "management_profile", None)
        return None

    def get(self, request, user_id):
        target = get_object_or_404(User, pk=user_id)

        if not can_edit_staff(request.user, target):
            raise PermissionDenied(
                "You are not authorized to view or manage this profile."
            )

        profile = self._resolve_profile(target)
        if profile is None:
            raise ValidationError(
                {"detail": "The target profile was not found."}
            )

        data = {
            "id": target.id,
            "user_id": target.id,
            "username": target.username,
            "email": target.email,
            "first_name": target.first_name,
            "last_name": target.last_name,
            "full_name": target.get_full_name() or target.username,
            "role": target.role,
            "is_active": target.is_active,
            "contact_number": getattr(profile, "contact_number", "") or "",
            "blood_group": getattr(profile, "blood_group", "") or "",
            "gender": getattr(profile, "gender", "") or "",
            "dob": str(profile.dob) if getattr(profile, "dob", None) else None,
            "father_name": getattr(profile, "father_name", "") or "",
            "mother_name": getattr(profile, "mother_name", "") or "",
            "address": getattr(profile, "address", "") or "",
            "profile_picture": (
                request.build_absolute_uri(profile.profile_picture.url)
                if getattr(profile, "profile_picture", None)
                else None
            ),
        }

        if target.role == "STUDENT":
            data.update({
                "admission_number": getattr(profile, "admission_number", ""),
                "admission_date": str(profile.admission_date) if getattr(profile, "admission_date", None) else None,
                "emergency_contact_number": getattr(profile, "emergency_contact_number", "") or "",
                "class_section_id": getattr(profile, "class_section_id", None),
                "class_section_name": str(profile.class_section) if getattr(profile, "class_section", None) else "Unassigned",
            })
        elif target.role in ("TEACHER", "LIBRARIAN", "MANAGEMENT", "PRINCIPAL"):
            data.update({
                "employee_id": getattr(profile, "employee_id", ""),
                "qualification": getattr(profile, "qualification", "") or "",
                "year_of_experience": getattr(profile, "year_of_experience", 0),
                "joining_date": str(profile.joining_date) if getattr(profile, "joining_date", None) else None,
            })
            if target.role == "MANAGEMENT":
                data["management_level"] = getattr(profile, "management_level", "STAFF")

        return Response(data, status=status.HTTP_200_OK)

    def patch(self, request, user_id):
        target = get_object_or_404(User, pk=user_id)

        # Check hierarchy before making changes.
        if not can_edit_staff(request.user, target):
            raise PermissionDenied(
                "You are not authorized to edit this user."
            )

        data = request.data
        profile = self._resolve_profile(target)

        if profile is None:
            raise ValidationError(
                {"detail": "The target profile was not found."}
            )

        user_fields = ("first_name", "last_name", "email")
        changed_user_fields = []

        # Update permitted User fields.
        for field in user_fields:
            if field not in data:
                continue

            value = str(data[field]).strip()

            if field == "email":
                value = value.lower()
                if not value:
                    raise ValidationError(
                        {"email": "Email cannot be empty."}
                    )

                if User.objects.filter(
                    email__iexact=value
                ).exclude(pk=target.pk).exists():
                    raise ValidationError(
                        {"email": "This email is already in use."}
                    )

            setattr(target, field, value)
            changed_user_fields.append(field)

        # Handle active status update if provided
        if "is_active" in data:
            new_active = _parse_bool(data["is_active"])
            target.is_active = new_active
            changed_user_fields.append("is_active")
            if hasattr(profile, "is_active"):
                profile.is_active = new_active

        if changed_user_fields:
            target.save(update_fields=list(set(changed_user_fields)))

        # Update permitted common profile fields.
        for field in self.COMMON_FIELDS:
            if field in data and hasattr(profile, field):
                setattr(profile, field, data[field])

        # Student specific fields
        if target.role == "STUDENT":
            if "emergency_contact_number" in data:
                profile.emergency_contact_number = str(data["emergency_contact_number"]).strip()

        # Qualification and experience are restricted to staff targets.
        if target.role in ("TEACHER", "LIBRARIAN", "MANAGEMENT"):
            if "qualification" in data:
                profile.qualification = str(
                    data["qualification"]
                ).strip()

            if "year_of_experience" in data:
                try:
                    experience = int(data["year_of_experience"])
                    if experience < 0:
                        raise ValueError
                except (ValueError, TypeError):
                    raise ValidationError({
                        "year_of_experience":
                            "Enter a non-negative whole number."
                    })

                profile.year_of_experience = experience

        profile.save()

        return Response({
            "detail": "Profile updated successfully.",
            "user_id": target.id,
            "is_active": target.is_active,
        }, status=status.HTTP_200_OK)


class UserStatusToggleAPIView(APIView):
    """
    Toggles or sets the active/inactive status (is_active) of an account
    based on the established hierarchy authority.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, user_id):
        target = get_object_or_404(User, pk=user_id)

        if not can_edit_staff(request.user, target):
            raise PermissionDenied(
                "You are not authorized to change the active status of this user."
            )

        if "is_active" in request.data:
            target.is_active = _parse_bool(request.data["is_active"])
        else:
            target.is_active = not target.is_active

        target.save(update_fields=["is_active"])

        # Sync profile is_active
        profile = None
        if target.role == "STUDENT":
            profile = getattr(target, "student_profile", None)
        elif target.role == "TEACHER":
            profile = getattr(target, "teacher_profile", None)
        elif target.role == "LIBRARIAN":
            profile = getattr(target, "librarian_profile", None)
        elif target.role == "MANAGEMENT":
            profile = getattr(target, "management_profile", None)

        if profile and hasattr(profile, "is_active"):
            profile.is_active = target.is_active
            profile.save(update_fields=["is_active"])

        action_str = "activated" if target.is_active else "deactivated"
        return Response({
            "message": f"User '{target.username}' has been {action_str} successfully.",
            "user_id": target.id,
            "username": target.username,
            "role": target.role,
            "is_active": target.is_active,
        }, status=status.HTTP_200_OK)

    def patch(self, request, user_id):
        return self.post(request, user_id)