
from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone

from rest_framework import serializers

from .models import (
    TeacherProfile,
    Assignment,
    TestMarks,
    StudyMaterial
)

from Management.models import (
    TeacherClassSubject,
)


User = get_user_model()

# class TeacherRegisterSerializer(serializers.ModelSerializer):
#     username = serializers.CharField(write_only=True)
#     email = serializers.EmailField(write_only=True)
#     password = serializers.CharField(
#         write_only=True,
#         min_length=8
#     )
#     first_name = serializers.CharField(write_only=True)
#     last_name = serializers.CharField(write_only=True)

#     class Meta:
#         model = TeacherProfile
#         fields = (
#             "username",
#             "email",
#             "password",
#             "first_name",
#             "last_name",

#             "contact_number",
#             "blood_group",
#             "gender",
#             "dob",
#             "father_name",
#             "mother_name",
#             "address",

#             "joining_date",
#             "employee_id",
#             "year_of_experience",
#             "qualification",
#             "profile_picture",
#         )

#     def validate_joining_date(self, value):
#         if value < timezone.localdate():
#             raise serializers.ValidationError(
#                 "Joining date cannot be before account creation date."
#             )

#         return value

#     @transaction.atomic
#     def create(self, validated_data):

#         username = validated_data.pop("username")
#         email = validated_data.pop("email")
#         password = validated_data.pop("password")

#         first_name = validated_data.pop("first_name", "")
#         last_name = validated_data.pop("last_name", "")

#         user = User.objects.create_user(
#             username=username,
#             email=email,
#             password=password,
#             first_name=first_name,
#             last_name=last_name,
#             role="TEACHER",
#             is_active=True,
#         )

#         teacher = TeacherProfile.objects.create(
#             user=user,
#             **validated_data
#         )

#         return teacher


class TeacherProfileSerializer(serializers.ModelSerializer):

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
    assigned_subjects = serializers.SerializerMethodField()
    class_section = serializers.SerializerMethodField()

    is_active = serializers.BooleanField(
        source="user.is_active",
        read_only=True
    )
    user_id = serializers.IntegerField(
        source="user.id",
        read_only=True
    )

    class Meta:
        model = TeacherProfile

        fields = (
            "id",
            "user_id",
            "username",
            "email",
            "first_name",
            "last_name",
            "is_active",

            "contact_number",
            "blood_group",
            "gender",
            "dob",
            "father_name",
            "mother_name",
            "address",

            "joining_date",
            "employee_id",
            "year_of_experience",
            "qualification",
            "profile_picture",
            "assigned_subjects",
            "class_section",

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
            "blood_group",
            "gender",
            "dob",
            "father_name",
            "mother_name",
            "address",

            "joining_date",
            "employee_id",
            "year_of_experience",
            "qualification",
            "profile_picture",
            "assigned_subjects",
            "class_section",

            "created_at",
            "updated_at",
        )
        
    def get_assigned_subjects(self, obj):
        from Management.serializers import SubjectSerializer
        return SubjectSerializer(obj.assigned_subjects.all(), many=True).data

    def get_class_section(self, obj):
        from Management.models import ClassSection
        from Student.models import StudentProfile
        cs = ClassSection.objects.filter(class_teacher=obj).first()
        if not cs and hasattr(obj, "class_section"):
            cs = obj.class_section.first()
        if cs:
            student_count = StudentProfile.objects.filter(class_section=cs).count()
            teacher_name = obj.user.get_full_name().strip() or obj.user.username
            return {
                "id": cs.id,
                "standard": cs.standard,
                "section": cs.section,
                "name": f"{cs.standard} - {cs.section}",
                "student_count": student_count,
                "class_teacher_name": teacher_name,
            }
        return None



class AssignmentSerializer(serializers.ModelSerializer):

    teacher_name = serializers.CharField(
        source="teacher.user.username",
        read_only=True
    )

    subject_name = serializers.CharField(
        source="subject.name",
        read_only=True
    )

    class_section_name = serializers.SerializerMethodField()

    class Meta:
        model = Assignment

        fields = (
            "id",
            "teacher",
            "teacher_name",
            "class_section",
            "class_section_name",
            "subject",
            "subject_name",
            "title",
            "description",
            "due_date",
            "created_at",
        )

        read_only_fields = (
            "id",
            "teacher",
            "teacher_name",
            "subject_name",
            "class_section_name",
            "created_at",
        )

    def get_class_section_name(self, obj):
        return str(obj.class_section) if obj.class_section else "General"

    def validate(self, attrs):
        request = self.context.get("request")
        if not request or not hasattr(request.user, "teacher_profile"):
            return attrs

        teacher = request.user.teacher_profile
        class_section = attrs.get("class_section")
        subject = attrs.get("subject")

        if class_section and subject:
            allocated = (
                TeacherClassSubject.objects.filter(
                    teacher=teacher,
                    class_section=class_section,
                    subject=subject
                ).exists()
                or teacher.assigned_subjects.filter(id=subject.id).exists()
            )
            if not allocated:
                raise serializers.ValidationError(
                    "You are not allotted this subject for this class."
                )

        return attrs


class TestMarksSerializer(serializers.ModelSerializer):

    subject = serializers.CharField(
        source="test.subject.name",
        read_only=True
    )

    class_section = serializers.CharField(
        source="test.class_section",
        read_only=True
    )

    class Meta:
        model = TestMarks

        fields = (
            "id",
            "student",
            "test",
            "teacher",
            "subject",
            "class_section",
            "marks_obtained",
            "remarks",
            "created_at",
            "updated_at",
        )

        read_only_fields = (
            "id",
            "teacher",
            "subject",
            "class_section",
            "created_at",
            "updated_at",
        )

    def validate_test(self, test):

        request = self.context["request"]
        teacher = request.user.teacher_profile

        allocated = TeacherClassSubject.objects.filter(
            teacher=teacher,
            class_section=test.class_section,
            subject=test.subject
        ).exists()

        if not allocated:
            raise serializers.ValidationError(
                "You are not allotted this subject for this class."
            )

        return test

    def validate(self, attrs):

        test = attrs["test"]
        student = attrs["student"]
        marks = attrs["marks_obtained"]

        # Marks cannot exceed total marks
        if marks > test.total_marks:
            raise serializers.ValidationError({
                "marks_obtained":
                f"Marks cannot be greater than {test.total_marks}."
            })

        # Student must belong to the same class for which the test id conducted 
        if student.class_section_id != test.class_section_id:
            raise serializers.ValidationError({
                "student":
                "This student does not belong to the test's class."
            })

        return attrs

class StudyMaterialSerializer(serializers.ModelSerializer):
    teacher_name = serializers.CharField(
        source="teacher.user.get_full_name",
        read_only=True
    )
    subject_name = serializers.CharField(
        source="subject.name",
        read_only=True
    )
    class_name = serializers.CharField(
        source="class_section.__str__",
        read_only=True
    )

    class Meta:
        model = StudyMaterial
        fields = [
            "id",
            "title",
            "description",
            "teacher",
            "teacher_name",
            "class_section",
            "class_name",
            "subject_name",
            "file",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "teacher",
            "created_at",
            "updated_at",
        ]


    