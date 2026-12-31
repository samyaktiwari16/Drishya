from rest_framework import serializers
from rest_framework_simplejwt.serializers import (
    TokenObtainPairSerializer,
)

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError

User = get_user_model()


class BaseUserRegistrationSerializer(serializers.Serializer):
    """
    Reusable base serializer enforcing mandatory account credentials
    (username, email, first_name, last_name, password1, password2)
    across Management, Teacher, Librarian, and Student registrations.
    """

    USER_FIELDS = (
        "username",
        "email",
        "password1",
        "password2",
        "first_name",
        "last_name",
    )

    username = serializers.CharField(
        write_only=True,
        required=True,
        allow_blank=False,
        trim_whitespace=True,
    )
    email = serializers.EmailField(
        write_only=True,
        required=True,
        allow_blank=False,
        trim_whitespace=True,
    )
    first_name = serializers.CharField(
        write_only=True,
        required=True,
        allow_blank=False,
        trim_whitespace=True,
    )
    last_name = serializers.CharField(
        write_only=True,
        required=True,
        allow_blank=False,
        trim_whitespace=True,
    )
    password1 = serializers.CharField(
        write_only=True,
        required=True,
        allow_blank=False,
        trim_whitespace=False,
        min_length=8,
    )
    password2 = serializers.CharField(
        write_only=True,
        required=True,
        allow_blank=False,
        trim_whitespace=False,
        min_length=8,
    )

    def validate_username(self, value):
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("A user with this username already exists.")
        return value

    def validate_email(self, value):
        normalized = value.strip().lower()
        allowed_domains = ("@drishya.edu", "@gmail.com")
        if not normalized.endswith(allowed_domains):
            raise serializers.ValidationError(
                "Email must end with @drishya.edu or @gmail.com."
            )
        if User.objects.filter(email__iexact=normalized).exists():
            raise serializers.ValidationError("A user with this email already exists.")
        return normalized

    def validate(self, attrs):
        attrs = super().validate(attrs)
        pwd1 = attrs.get("password1")
        pwd2 = attrs.get("password2")

        if not pwd1 or not pwd1.strip():
            raise serializers.ValidationError({"password1": "Password is required."})
        if not pwd2 or not pwd2.strip():
            raise serializers.ValidationError({"password2": "Confirm password is required."})
        if pwd1 != pwd2:
            raise serializers.ValidationError({"password2": "Passwords do not match."})

        try:
            validate_password(pwd1)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password1": list(exc.messages)})

        return attrs

    def extract_user_data(self, validated_data):
        username = validated_data.pop("username")
        email = validated_data.pop("email")
        first_name = validated_data.pop("first_name")
        last_name = validated_data.pop("last_name")
        password1 = validated_data.pop("password1")
        validated_data.pop("password2", None)
        return {
            "username": username,
            "email": email,
            "first_name": first_name,
            "last_name": last_name,
            "password": password1,
        }

    def create_user(self, validated_data, *, role, is_active=True):
        user_data = self.extract_user_data(validated_data)
        return User.objects.create_user(
            role=role,
            is_active=is_active,
            **user_data,
        )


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


class SuperuserPrincipalPasswordSerializer(serializers.Serializer):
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