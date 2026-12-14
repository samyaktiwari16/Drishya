
from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework import serializers

from rest_framework.permissions import IsAuthenticated

from .models import (
    StudentProfile, 
    AssignmentSubmission, 
)
from Management.models import Timetable
from Teacher.models import TestMarks

from Management.serializers import TimetableSerializer
User = get_user_model()


class StudentRegisterSerializer(serializers.ModelSerializer):

    username = serializers.CharField(write_only=True)

    email = serializers.EmailField(write_only=True)

    password1 = serializers.CharField(write_only=True, required=True, allow_blank=False, min_length=8)
    password2 = serializers.CharField(write_only=True, required=True, allow_blank=False, min_length=8)

    first_name = serializers.CharField(write_only=True)

    last_name = serializers.CharField(write_only=True)

    def validate(self, attrs):
        pwd1 = attrs.get("password1")
        pwd2 = attrs.get("password2")
        if pwd1 or pwd2:
            if pwd1 != pwd2:
                raise serializers.ValidationError({"password2": "Passwords do not match."})
            attrs["password1"] = pwd1
        if not attrs.get("password1"):
            raise serializers.ValidationError({"password1": "Password is required."})
        if len(attrs.get("password1", "")) < 8:
            raise serializers.ValidationError({"password1": "Password must be at least 8 characters."})
        return attrs

    class Meta:
        model = StudentProfile

        fields = (
            "username",
            "email",
            "password1",
            "password2",
            "first_name",
            "last_name",

            "contact_number",
            "emergency_contact_number",
            "blood_group",
            "gender",
            "dob",
            "father_name",
            "mother_name",
            "address",

            "admission_number",
            "class_section",
            "profile_picture",
        )

    @transaction.atomic
    def create(self, validated_data):

        username = validated_data.pop("username")
        email = validated_data.pop("email")
        password1 = validated_data.pop("password1")
        password2 = validated_data.pop("password2")

        first_name = validated_data.pop("first_name", "")
        last_name = validated_data.pop("last_name", "")

        user = User.objects.create_user(
            username=username,
            email=email,
            password=password1,
            first_name=first_name,
            last_name=last_name,
            role="STUDENT",
            is_active=True,
        )

        student = StudentProfile.objects.create(
            user=user,
            **validated_data
        )

        return student


class StudentProfileSerializer(serializers.ModelSerializer):

    username = serializers.CharField(
        source="user.username",
        read_only=True
    )

    email = serializers.EmailField(
        source="user.email",
        read_only=True
    )

    first_name = serializers.CharField(
        source="user.first_name",
        read_only=True
    )

    last_name = serializers.CharField(
        source="user.last_name",
        read_only=True
    )

    class_section_name = serializers.SerializerMethodField()

    is_active = serializers.BooleanField(
        source="user.is_active",
        read_only=True
    )
    user_id = serializers.IntegerField(
        source="user.id",
        read_only=True
    )

    class Meta:
        model = StudentProfile

        fields = (
            "id",
            "user_id",
            "username",
            "email",
            "first_name",
            "last_name",
            "is_active",

            "contact_number",
            "emergency_contact_number",
            "blood_group",
            "gender",
            "dob",
            "father_name",
            "mother_name",
            "address",

            "admission_number",
            "class_section",
            "class_section_name",  #  Class 10 - A

            "admission_date",
            "profile_picture",
            "created_at",
            "updated_at",
        )

        read_only_fields = (
            "username",
            "email",
            "first_name",
            "last_name",
            "is_active",

            "contact_number",
            "emergency_contact_number",
            "blood_group",
            "gender",
            "dob",
            "father_name",
            "mother_name",
            "address",

            "admission_number",
            "class_section",
            "class_section_name",  #  Class 10 - A

            "admission_date",
            "profile_picture",
            "created_at",
            "updated_at",
        )

    def get_class_section_name(self, obj):
        return str(obj.class_section)
    

class StudentAssignmentSerializer(serializers.ModelSerializer):

    assignment_title = serializers.CharField(
        source="assignment.title",
        read_only=True
    )
    file = serializers.FileField(required=False, allow_null=True)

    class Meta:
        model = AssignmentSubmission

        fields = (
            "id",
            "assignment",
            "assignment_title",
            "file",
            "notes",
            "marks_obtained",
            "max_marks",
            "remarks",
            "graded_at",
            "submitted_at",
        )

        read_only_fields = (
            "id",
            "assignment_title",
            "marks_obtained",
            "max_marks",
            "remarks",
            "graded_at",
            "submitted_at",
        )

    def validate_file(self, value):
        if value and value.size > 30 * 1024 * 1024:
            raise serializers.ValidationError(
                "File size cannot exceed 30 MB."
            )
        return value

    def validate(self, attrs):
        request = self.context.get("request")
        student = getattr(request.user, "student_profile", None) if request else None
        assignment = attrs.get("assignment") or (self.instance.assignment if self.instance else None)

        if student and assignment and assignment.class_section_id:
            if student.class_section_id != assignment.class_section_id:
                raise serializers.ValidationError(
                    "You cannot submit an assignment assigned to another class."
                )

        if assignment and assignment.due_date and timezone.now() > assignment.due_date:
            raise serializers.ValidationError(
                {"detail": "The due date for this assignment has passed. Uploads are now locked."}
            )

        return attrs
    

class StudentTestMarksSerializer(serializers.ModelSerializer):
    test_name = serializers.CharField(
        source="test.name",
        read_only=True
    )

    subject_name = serializers.CharField(
        source="test.subject.name",
        read_only=True
    )

    total_marks = serializers.IntegerField(
        source="test.total_marks",
        read_only=True
    )

    test_date = serializers.DateField(
        source="test.test_date",
        read_only=True
    )

    teacher_name = serializers.SerializerMethodField()

    def get_teacher_name(self, obj):
        if obj.teacher and obj.teacher.user:
            return obj.teacher.user.get_full_name() or obj.teacher.user.username
        return "Faculty"

    class Meta:
        model = TestMarks
        fields = (
            "id",
            "test",
            "test_name",
            "subject_name",
            "total_marks",
            "test_date",
            "teacher_name",
            "marks_obtained",
            "remarks",
        )


class StudentTimetableView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if request.user.role != "STUDENT":
            return Response(
                {"detail": "Only students can access their timetable."},
                status=status.HTTP_403_FORBIDDEN
            )

        try:
            student = request.user.student_profile
        except AttributeError:
            return Response(
                {"detail": "Student profile not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        timetable = Timetable.objects.filter(
            class_section=student.class_section
        ).select_related(
            "class_section",
            "subject",
            "teacher__user"
        ).order_by(
            "day",
            "period"
        )

        serializer = TimetableSerializer(
            timetable,
            many=True
        )

        # Group all entries by day
        weekly_timetable = {}

        for entry in serializer.data:
            day = entry["day"]
            weekly_timetable.setdefault(day, []).append(entry)

        return Response(
            {
                "class_section": str(student.class_section),
                "weekly_timetable": weekly_timetable
            },
            status=status.HTTP_200_OK
        )