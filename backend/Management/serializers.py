
from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone

from rest_framework import serializers

from .models import (
    ManagementProfile,
    ClassSection,
    Subject,
    TeacherClassSubject,
    Timetable,
    Notice,
)
from Teacher.models import TeacherProfile
from Library.models import LibrarianProfile

User = get_user_model()


class StaffRegisterSerializer(serializers.Serializer):
    """
    Unified staff registration serializer for:
    - Teacher
    - Librarian
    - Management Staff (registered by Head Management or Principal)
    - Head Management (registered exclusively by Principal)
    """

    ROLE_CHOICES = (
        ("TEACHER", "Teacher"),
        ("LIBRARIAN", "Librarian"),
        ("MANAGEMENT_STAFF", "Management Staff"),
        ("MANAGEMENT_HEAD", "Head Management"),
    )

    role = serializers.ChoiceField(choices=ROLE_CHOICES, default="TEACHER")

    username = serializers.CharField(write_only=True)
    email = serializers.EmailField(write_only=True)
    password1 = serializers.CharField(write_only=True, required=True, allow_blank=False)
    password2 = serializers.CharField(write_only=True, required=True, allow_blank=False)
    first_name = serializers.CharField(write_only=True, required=False, allow_blank=True)
    last_name = serializers.CharField(write_only=True, required=False, allow_blank=True)

    contact_number = serializers.CharField(required=True, allow_blank=True)
    blood_group = serializers.CharField(required=True, allow_blank=True)
    gender = serializers.CharField(required=True, allow_blank=True)
    dob = serializers.DateField(required=True, allow_null=True)
    father_name = serializers.CharField(required=True, allow_blank=True)
    mother_name = serializers.CharField(required=True, allow_blank=True)
    address = serializers.CharField(required=True, allow_blank=True)

    joining_date = serializers.DateField()
    employee_id = serializers.CharField()
    year_of_experience = serializers.IntegerField(default=0, min_value=0)
    qualification = serializers.CharField()
    profile_picture = serializers.ImageField(required=False, allow_null=True)

    def validate_username(self, value):
        if User.objects.filter(username=value).exists():
            raise serializers.ValidationError("A user with this username already exists.")
        return value

    def validate_email(self, value):
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError("A user with this email already exists.")
        return value

    def validate_joining_date(self, value):
        if value < timezone.localdate():
            raise serializers.ValidationError(
                "Joining date cannot be before account creation date."
            )
        return value

    def validate(self, attrs):
        pwd1 = attrs.get("password1")
        pwd2 = attrs.get("password2")
        if pwd1 or pwd2:
            if pwd1 != pwd2:
                raise serializers.ValidationError({"password1": "Passwords do not match."})
            attrs["password1"] = pwd1
        if not attrs.get("password1"):
            raise serializers.ValidationError({"password1": "Password is required."})
        if len(attrs.get("password1", "")) < 8:
            raise serializers.ValidationError({"password1": "Password must be at least 8 characters."})

        emp_id = attrs.get("employee_id")
        role = attrs.get("role")
        request = self.context.get("request")

        # Employee ID Uniqueness Check across Staff types
        if (
            TeacherProfile.objects.filter(employee_id=emp_id).exists()
            or LibrarianProfile.objects.filter(employee_id=emp_id).exists()
            or ManagementProfile.objects.filter(employee_id=emp_id).exists()
        ):
            raise serializers.ValidationError({"employee_id": "This employee ID is already assigned to an existing staff member."})

        # Hierarchy authorization check:
        # - Principal creates Head Management ONLY
        # - Head Management creates Management Staff ONLY
        # - Management Staff creates Teacher and Librarian
        if request and request.user and request.user.is_authenticated:
            req_role = request.user.role
            req_level = getattr(getattr(request.user, "management_profile", None), "management_level", None)

            # Principal creates Head Management ONLY
            if req_role == "PRINCIPAL":
                if role != "MANAGEMENT_HEAD":
                    raise serializers.ValidationError({"role": "Principal can only register Head Management."})

            # Head Management creates Management Staff ONLY
            elif req_role == "MANAGEMENT" and req_level == "HEAD":
                if role != "MANAGEMENT_STAFF":
                    raise serializers.ValidationError({"role": "Head Management can only register Management Staff."})

            # Management Staff creates Teacher and Librarian
            elif req_role == "MANAGEMENT" and req_level == "STAFF":
                if role not in ["TEACHER", "LIBRARIAN"]:
                    raise serializers.ValidationError({"role": "Management Staff can only register Teachers and Librarians."})

            else:
                if role == "MANAGEMENT_HEAD" and req_role != "PRINCIPAL":
                    raise serializers.ValidationError({"role": "Only the Principal can register Head Management."})
                elif role == "MANAGEMENT_STAFF" and not (req_role == "MANAGEMENT" and req_level == "HEAD"):
                    raise serializers.ValidationError({"role": "Only Head Management can register Management Staff."})
                elif role in ["TEACHER", "LIBRARIAN"] and not (req_role == "MANAGEMENT" and req_level == "STAFF"):
                    raise serializers.ValidationError({"role": "Only Management Staff can register Teachers and Librarians."})

        return attrs

    @transaction.atomic
    def create(self, validated_data):
        role = validated_data.pop("role")
        username = validated_data.pop("username")
        email = validated_data.pop("email")
        password1 = validated_data.pop("password1")
        password2 = validated_data.pop("password2")
        first_name = validated_data.pop("first_name", "")
        last_name = validated_data.pop("last_name", "")

        user_role = "MANAGEMENT" if role in ["MANAGEMENT_STAFF", "MANAGEMENT_HEAD"] else role

        user = User.objects.create_user(
            username=username,
            email=email,
            password=password1,
            first_name=first_name,
            last_name=last_name,
            role=user_role,
            is_active=True,
        )

        if role == "TEACHER":
            profile = TeacherProfile.objects.create(user=user, **validated_data)
        elif role == "LIBRARIAN":
            profile = LibrarianProfile.objects.create(user=user, **validated_data)
        elif role == "MANAGEMENT_HEAD":
            profile = ManagementProfile.objects.create(user=user, management_level="HEAD", **validated_data)
        elif role == "MANAGEMENT_STAFF":
            profile = ManagementProfile.objects.create(user=user, management_level="STAFF", **validated_data)

        return {
            "user": user,
            "profile": profile,
            "role": role,
            "employee_id": profile.employee_id,
        }


# class ManagementRegisterSerializer(serializers.ModelSerializer):

#     username = serializers.CharField(write_only=True)
#     email = serializers.EmailField(write_only=True)

#     password = serializers.CharField(
#         write_only=True,
#         min_length=8
#     )

#     first_name = serializers.CharField(write_only=True)
#     last_name = serializers.CharField(write_only=True)

#     class Meta:
#         model = ManagementProfile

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
#             "management_level",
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
#             role="MANAGEMENT",
#             is_active=True,
#         )

#         management_profile = ManagementProfile.objects.create(
#             user=user,
#             **validated_data
#         )

#         return management_profile


class ManagementProfileSerializer(serializers.ModelSerializer):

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

    is_active = serializers.BooleanField(
        source="user.is_active",
        read_only=True
    )
    
    user_id = serializers.IntegerField(
        source="user.id",
        read_only=True
    )

    full_name = serializers.SerializerMethodField()

    class Meta:
        model = ManagementProfile

        fields = (
            "id",
            "user_id",
            "username",
            "full_name",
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
            "management_level",
            "profile_picture",

            "created_at",
            "updated_at",
        )

    def get_full_name(self, obj):
        name = obj.user.get_full_name()
        return name.strip() if name.strip() else obj.user.username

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

            "joining_date",
            "employee_id",
            "year_of_experience",
            "qualification",
            "management_level",
            "profile_picture",
            
            "created_at",
            "updated_at",
        )



class ClassSectionSerializer(serializers.ModelSerializer):

    class_teacher_name = serializers.SerializerMethodField()
    student_count = serializers.SerializerMethodField()
    name = serializers.SerializerMethodField()

    class Meta:
        model = ClassSection

        fields = (
            "id",
            "standard",
            "section",
            "name",
            "class_teacher",
            "class_teacher_name",
            "student_count",
            "is_active",
        )

        read_only_fields = (
            "id",
            "name",
            "class_teacher_name",
            "student_count",
        )

    def get_name(self, obj):
        return f"{obj.standard} - {obj.section}"

    def get_student_count(self, obj):
        try:
            return obj.students.count()
        except Exception:
            return 0

    def get_class_teacher_name(self, obj):
        if obj.class_teacher and obj.class_teacher.user:
            name = obj.class_teacher.user.get_full_name()
            return name.strip() if name.strip() else obj.class_teacher.user.username
        return None

    def validate_class_teacher(self, teacher):
        # Allow an unassigned class teacher.
        if teacher is None:
            return teacher

        # Find other class sections assigned to this teacher.
        queryset = ClassSection.objects.filter(
            class_teacher=teacher
        )

        # During updates, exclude the current class section.
        if self.instance:
            queryset = queryset.exclude(pk=self.instance.pk)

        if queryset.exists():
            existing = queryset.first()
            raise serializers.ValidationError(
                f"This teacher is already assigned as a class teacher to {existing.standard} - {existing.section}."
            )
        return teacher


class SubjectSerializer(serializers.ModelSerializer):

    class Meta:
        model = Subject

        fields = (
            "id",
            "name",
            "code",
        )

        read_only_fields = (
            "id",
        )


class TeacherSummarySerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(source="user.id", read_only=True)
    username = serializers.CharField(source="user.username", read_only=True)
    first_name = serializers.CharField(source="user.first_name", read_only=True)
    last_name = serializers.CharField(source="user.last_name", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    is_active = serializers.BooleanField(source="user.is_active", read_only=True)
    role = serializers.CharField(source="user.role", read_only=True)
    full_name = serializers.SerializerMethodField()
    assigned_subjects = SubjectSerializer(many=True, read_only=True)
    assigned_subject_ids = serializers.PrimaryKeyRelatedField(
        many=True,
        read_only=True,
        source="assigned_subjects"
    )
    assigned_classes = serializers.SerializerMethodField()
    assigned_class_ids = serializers.SerializerMethodField()

    class Meta:
        from Teacher.models import TeacherProfile
        model = TeacherProfile
        fields = (
            "id",
            "user_id",
            "employee_id",
            "username",
            "first_name",
            "last_name",
            "full_name",
            "email",
            "contact_number",
            "is_active",
            "role",
            "qualification",
            "year_of_experience",
            "assigned_subjects",
            "assigned_subject_ids",
            "class_section",
            "assigned_classes",
            "assigned_class_ids",
        )

    def get_full_name(self, obj):
        name = obj.user.get_full_name()
        return name.strip() if name.strip() else obj.user.username

    def get_class_section(self, obj):
        cs = ClassSection.objects.filter(class_teacher=obj).first()
        if cs:
            return {
                "id": cs.id,
                "standard": cs.standard,
                "section": cs.section,
                "name": f"{cs.standard} - {cs.section}"
            }
        return None

    def get_assigned_classes(self, obj):
        return [
            {
                "id": cs.id,
                "standard": cs.standard,
                "section": cs.section,
                "name": f"{cs.standard} - {cs.section}"
            }
            for cs in obj.assigned_classes.all()
        ]

    def get_assigned_class_ids(self, obj):
        return list(obj.assigned_classes.values_list("id", flat=True))


class TeacherAssignClassesSerializer(serializers.Serializer):
    class_ids = serializers.ListField(
        child=serializers.IntegerField(),
        allow_empty=True,
        required=False
    )
    class_section_ids = serializers.ListField(
        child=serializers.IntegerField(),
        allow_empty=True,
        required=False
    )


class StudentSummarySerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(source="user.id", read_only=True)
    username = serializers.CharField(source="user.username", read_only=True)
    first_name = serializers.CharField(source="user.first_name", read_only=True)
    last_name = serializers.CharField(source="user.last_name", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    is_active = serializers.BooleanField(source="user.is_active", read_only=True)
    role = serializers.CharField(source="user.role", read_only=True)
    full_name = serializers.SerializerMethodField()
    class_section_name = serializers.SerializerMethodField()

    class Meta:
        from Student.models import StudentProfile
        model = StudentProfile
        fields = (
            "id",
            "user_id",
            "admission_number",
            "username",
            "first_name",
            "last_name",
            "full_name",
            "email",
            "is_active",
            "role",
            "class_section",
            "class_section_name",
            "gender",
            "dob",
            "admission_date",
            "contact_number",
        )

    def get_full_name(self, obj):
        name = obj.user.get_full_name()
        return name.strip() if name.strip() else obj.user.username

    def get_class_section_name(self, obj):
        return str(obj.class_section) if obj.class_section else "Unassigned"


class TeacherAssignSubjectsSerializer(serializers.Serializer):
    subject_ids = serializers.ListField(
        child=serializers.IntegerField(),
        allow_empty=True,
        required=True
    )


class TeacherClassSubjectSerializer(serializers.ModelSerializer):

    teacher_name = serializers.SerializerMethodField()

    class_section_name = serializers.CharField(
        source="class_section.__str__",
        read_only=True
    )

    subject_name = serializers.CharField(
        source="subject.name",
        read_only=True
    )

    class Meta:
        model = TeacherClassSubject

        fields = (
            "id",
            "teacher",
            "teacher_name",
            "class_section",
            "class_section_name",
            "subject",
            "subject_name",
            "created_at",
        )

        read_only_fields = (
            "id",
            "teacher_name",
            "class_section_name",
            "subject_name",
            "created_at",
        )

    def get_teacher_name(self, obj):
        if obj.teacher and obj.teacher.user:
            name = obj.teacher.user.get_full_name()
            return name.strip() if name.strip() else obj.teacher.user.username
        return "Not Assigned"

    def validate(self, attrs):
        teacher = attrs.get("teacher", getattr(self.instance, "teacher", None))
        class_section = attrs.get("class_section", getattr(self.instance, "class_section", None))
        subject = attrs.get("subject", getattr(self.instance, "subject", None))

        # Auto-assign subject to teacher if not already assigned so management workflow is smooth
        if teacher and subject and not teacher.assigned_subjects.filter(id=subject.id).exists():
            teacher.assigned_subjects.add(subject)

        queryset = TeacherClassSubject.objects.filter(
            teacher=teacher,
            class_section=class_section,
            subject=subject
        )
        if self.instance:
            queryset = queryset.exclude(pk=self.instance.pk)

        if queryset.exists():
            raise serializers.ValidationError(
                "This teacher is already assigned to this subject for this class section."
            )

        return attrs


class TimetableSerializer(serializers.ModelSerializer):

    teacher_name = serializers.SerializerMethodField()

    subject_name = serializers.CharField(
        source="subject.name",
        read_only=True
    )

    class_section_name = serializers.CharField(
        source="class_section.__str__",
        read_only=True
    )

    class Meta:
        model = Timetable

        fields = (
            "id",
            "class_section",
            "class_section_name",
            "day",
            "period",
            "subject",
            "subject_name",
            "teacher",
            "teacher_name",
        )

        read_only_fields = (
            "id",
            "class_section_name",
            "subject_name",
            "teacher_name",
        )

    def get_teacher_name(self, obj):
        if obj.teacher and obj.teacher.user:
            name = obj.teacher.user.get_full_name()
            return name.strip() if name.strip() else obj.teacher.user.username
        return "Not Assigned"

    def validate(self, attrs):
        class_section = attrs.get(
            "class_section",
            getattr(self.instance, "class_section", None)
        )
        subject = attrs.get(
            "subject",
            getattr(self.instance, "subject", None)
        )
        teacher = attrs.get(
            "teacher",
            getattr(self.instance, "teacher", None)
        )
        day = attrs.get(
            "day",
            getattr(self.instance, "day", None)
        )
        period = attrs.get(
            "period",
            getattr(self.instance, "period", None)
        )

        teacher_name = teacher.user.get_full_name() or teacher.user.username

        # RULE: Teachers can teach in any class in which they are assigned
        is_assigned_to_class = (
            teacher.assigned_classes.filter(id=class_section.id).exists()
            or TeacherClassSubject.objects.filter(teacher=teacher, class_section=class_section).exists()
            or (class_section.class_teacher_id == teacher.id)
        )
        if not is_assigned_to_class:
            # Auto-assign teacher to this class so management can assign periods seamlessly
            teacher.assigned_classes.add(class_section)

        # Ensure teacher is assigned this subject
        if not teacher.assigned_subjects.filter(id=subject.id).exists():
            teacher.assigned_subjects.add(subject)

        # Sync TeacherClassSubject record for backward compatibility
        TeacherClassSubject.objects.get_or_create(
            teacher=teacher,
            class_section=class_section,
            subject=subject,
        )

        # Teacher cannot teach two classes at the same time
        teacher_busy = Timetable.objects.filter(
            teacher=teacher,
            day=day,
            period=period
        )
        if self.instance:
            teacher_busy = teacher_busy.exclude(id=self.instance.id)

        if teacher_busy.exists():
            conflict = teacher_busy.first()
            raise serializers.ValidationError(
                f"Teacher {teacher_name} is already scheduled to teach {conflict.class_section} on {day} Period {period}."
            )

        # Class section cannot have two classes scheduled at the same time
        class_busy = Timetable.objects.filter(
            class_section=class_section,
            day=day,
            period=period
        )
        if self.instance:
            class_busy = class_busy.exclude(id=self.instance.id)

        if class_busy.exists():
            conflict = class_busy.first()
            raise serializers.ValidationError(
                f"Class {class_section} already has a period scheduled on {day} Period {period} ({conflict.subject.name} by {conflict.teacher_name})."
            )

        return attrs


class NoticeSerializer(serializers.ModelSerializer):

    created_by_name = serializers.SerializerMethodField()

    class Meta:
        model = Notice

        fields = (
            "id",
            "title",
            "description",
            "created_by",
            "created_by_name",
            "created_at",
            "updated_at",
            "is_active",
        )

        read_only_fields = (
            "id",
            "created_by",
            "created_by_name",
            "created_at",
            "updated_at",
        )

    def get_created_by_name(self, obj):
        if obj.created_by and getattr(obj.created_by, "user", None):
            return (obj.created_by.user.get_full_name() or "").strip() or obj.created_by.user.username
        return "Campus Administration"