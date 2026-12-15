from rest_framework import serializers
from rest_framework_simplejwt.serializers import (
    TokenObtainPairSerializer,
)

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError

User = get_user_model()

class CustomTokenObtainPairSerializer(
    TokenObtainPairSerializer
):
    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["username"] = user.username
        token["role"] = user.role
        if user.role == "MANAGEMENT" and hasattr(user, "management_profile"):
            token["management_level"] = user.management_profile.management_level
        elif user.role == "PRINCIPAL":
            token["management_level"] = "HEAD"
        return token

    def validate(self, attrs):
        data = super().validate(attrs)

        data["username"] = self.user.username
        data["role"] = self.user.role
        if self.user.role == "MANAGEMENT" and hasattr(self.user, "management_profile"):
            data["management_level"] = self.user.management_profile.management_level
        elif self.user.role == "PRINCIPAL":
            data["management_level"] = "HEAD"

        return data


class ForgotPasswordSerializer(serializers.Serializer):
    email = serializers.CharField(required=False, allow_blank=True)
    identifier = serializers.CharField(required=False, allow_blank=True)

    def validate(self, attrs):
        raw = (attrs.get("identifier") or attrs.get("email") or "").strip()
        if not raw:
            raise serializers.ValidationError({
                "email": "Please provide your registered email or username."
            })
        attrs["lookup"] = raw
        return attrs


class ResetPasswordSerializer(serializers.Serializer):
    uid = serializers.CharField(required=False, allow_blank=True)
    token = serializers.CharField(required=False, allow_blank=True)
    email = serializers.CharField(required=False, allow_blank=True)
    otp = serializers.CharField(required=False, allow_blank=True)
    new_password = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
    )
    confirm_password = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
    )

    def validate(self, attrs):
        has_link = bool((attrs.get("uid") or "").strip() and (attrs.get("token") or "").strip())
        has_otp = bool((attrs.get("email") or "").strip() and (attrs.get("otp") or "").strip())
        if not has_link and not has_otp:
            raise serializers.ValidationError({
                "detail": "Provide either reset link parameters (uid & token) or email/username with OTP."
            })

        if attrs["new_password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({
                "confirm_password": "Passwords do not match."
            })

        try:
            validate_password(attrs["new_password"])
        except DjangoValidationError as exc:
            raise serializers.ValidationError({
                "new_password": list(exc.messages)
            })

        return attrs


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)
    confirm_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate(self, attrs):
        if attrs["new_password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({
                "confirm_password": "New passwords do not match."
            })
        try:
            validate_password(attrs["new_password"])
        except DjangoValidationError as exc:
            raise serializers.ValidationError({
                "new_password": list(exc.messages)
            })
        return attrs