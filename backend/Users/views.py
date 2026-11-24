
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
)
from Management.serializers import (
    TimetableSerializer,
    NoticeSerializer,
)

from django.conf import settings
from django.contrib.auth import get_user_model
from django.shortcuts import get_object_or_404
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.utils.encoding import force_bytes, force_str
from django.utils.http import (
    urlsafe_base64_encode,
    urlsafe_base64_decode,
)

from Management.models import Timetable, Notice


User = get_user_model()


class LoginView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer


class RefreshTokenView(TokenRefreshView):
    pass


class CommonTimetableView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        timetable = Timetable.objects.select_related(
            "class_section",
            "subject",
            "teacher__user"
        ).all()

        # Filter by class section ID
        class_id = request.query_params.get("class_section") or request.query_params.get("class")
        if class_id:
            timetable = timetable.filter(class_section_id=class_id)

        # Filter by class standard
        standard = request.query_params.get("standard")
        if standard:
            timetable = timetable.filter(
                class_section__standard=standard
            )

        # Filter by section
        section = request.query_params.get("section")
        if section:
            timetable = timetable.filter(
                class_section__section=section
            )

        # Filter by day
        day = request.query_params.get("day")
        if day and day.upper() != "ALL":
            timetable = timetable.filter(day=day.upper())

        serializer = TimetableSerializer(
            timetable,
            many=True
        )

        return Response(serializer.data)


class CommonNoticeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        notices = Notice.objects.select_related(
            "created_by__user"
        ).filter(is_active=True).order_by("-created_at")

        # Filter by date
        notice_date = request.query_params.get("date")
        if notice_date:
            notices = notices.filter(
                created_at__date=notice_date
            )

        serializer = NoticeSerializer(
            notices,
            many=True
        )

        return Response(serializer.data)


class ForgotPasswordView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = ForgotPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        email = serializer.validated_data["email"].strip()

        # Avoid revealing whether an email exists.
        users = User.objects.filter(
            email__iexact=email,
            is_active=True,
        )

        # Email should identify exactly one account.
        if users.count() == 1:
            user = users.first()

            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = default_token_generator.make_token(user)

            reset_link = (
                f"{settings.FRONTEND_URL}/reset-password"
                f"?uid={uid}&token={token}"
            )

            send_mail(
                subject="Reset your Drishya password",
                message=(
                    "We received a request to reset your password.\n\n"
                    f"Open this link to continue:\n{reset_link}\n\n"
                    "If you did not request this, ignore this email."
                ),
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[user.email],
                fail_silently=False,
            )

        return Response(
            {
                "message": (
                    "If an eligible account exists for this email, "
                    "a password reset link has been sent."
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

        try:
            uid = force_str(urlsafe_base64_decode(data["uid"]))
            user = User.objects.get(pk=uid, is_active=True)
        except (TypeError, ValueError, OverflowError, User.DoesNotExist):
            return Response(
                {"message": "Invalid or expired reset link."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        token = data["token"]

        if not default_token_generator.check_token(user, token):
            return Response(
                {"message": "Invalid or expired reset link."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user.set_password(data["new_password"])
        user.save(update_fields=["password"])

        return Response(
            {"message": "Password reset successful. Please log in."},
            status=status.HTTP_200_OK,
        )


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