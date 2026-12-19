from rest_framework import serializers
from .models import PrincipalProfile


class PrincipalProfileSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    first_name = serializers.CharField(source="user.first_name", read_only=True)
    last_name = serializers.CharField(source="user.last_name", read_only=True)
    full_name = serializers.SerializerMethodField()
    role = serializers.CharField(source="user.role", read_only=True)

    class Meta:
        model = PrincipalProfile
        fields = (
            "id",
            "user_id",
            "username",
            "email",
            "first_name",
            "last_name",
            "full_name",
            "role",
            "employee_id",
            "qualification",
            "year_of_experience",
            "joining_date",
            "contact_number",
            "blood_group",
            "gender",
            "dob",
            "father_name",
            "mother_name",
            "address",
            "profile_picture",
            "is_active",
            "created_at",
            "updated_at",
        )

    def get_full_name(self, obj):
        return (obj.user.get_full_name() or "").strip() or obj.user.username
