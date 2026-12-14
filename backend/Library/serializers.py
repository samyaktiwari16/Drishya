from rest_framework import serializers
from django.utils import timezone

from django.contrib.auth import get_user_model
from django.db import transaction
from .models import Book, BookIssue, BookReservation, LibraryPolicy, LibrarianProfile
from Student.models import StudentProfile

User = get_user_model()


# ──────────────────────────────────────────────
#  Nested helpers
# ──────────────────────────────────────────────

class StudentMinimalSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username", read_only=True)
    full_name = serializers.SerializerMethodField()

    class Meta:
        model = StudentProfile
        fields = ["id", "admission_number", "username", "full_name"]

    def get_full_name(self, obj):
        return obj.user.get_full_name() or obj.user.username


# ──────────────────────────────────────────────
#  Book Serializer
# ──────────────────────────────────────────────

class BookSerializer(serializers.ModelSerializer):
    cover_image_url = serializers.SerializerMethodField()

    class Meta:
        model = Book
        fields = [
            "id",
            "title",
            "author",
            "isbn",
            "publisher",
            "publication_year",
            "category",
            "description",
            "language",
            "shelf_number",
            "cover_image",
            "cover_image_url",
            "total_copies",
            "available_copies",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at", "cover_image_url"]

    def get_cover_image_url(self, obj):
        if obj.cover_image:
            request = self.context.get("request")
            if request:
                return request.build_absolute_uri(obj.cover_image.url)
            return obj.cover_image.url
        return None

    def validate_available_copies(self, value):
        if value < 0:
            raise serializers.ValidationError("Available copies cannot be negative.")
        return value

    def validate(self, attrs):
        total = attrs.get("total_copies", getattr(self.instance, "total_copies", 1))
        available = attrs.get("available_copies", getattr(self.instance, "available_copies", 1))
        if available > total:
            raise serializers.ValidationError(
                {"available_copies": "Available copies cannot exceed total copies."}
            )
        return attrs


class BookListSerializer(serializers.ModelSerializer):
    """Serializer for catalog list views with complete book details and quantities."""
    cover_image_url = serializers.SerializerMethodField()
    is_available = serializers.SerializerMethodField()
    issued_copies = serializers.SerializerMethodField()

    class Meta:
        model = Book
        fields = [
            "id",
            "title",
            "author",
            "isbn",
            "publisher",
            "publication_year",
            "category",
            "description",
            "language",
            "shelf_number",
            "cover_image_url",
            "available_copies",
            "total_copies",
            "issued_copies",
            "is_available",
            "is_active",
        ]

    def get_cover_image_url(self, obj):
        if obj.cover_image:
            request = self.context.get("request")
            if request:
                return request.build_absolute_uri(obj.cover_image.url)
            return obj.cover_image.url
        return None

    def get_is_available(self, obj):
        return obj.available_copies > 0

    def get_issued_copies(self, obj):
        return max(0, (obj.total_copies or 0) - (obj.available_copies or 0))


# ──────────────────────────────────────────────
#  Library Policy Serializer
# ──────────────────────────────────────────────

class LibraryPolicySerializer(serializers.ModelSerializer):
    class Meta:
        model = LibraryPolicy
        fields = [
            "id",
            "max_books_per_student",
            "borrow_duration_days",
            "fine_per_day",
            "max_fine",
            "allow_borrow_with_fine",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


# ──────────────────────────────────────────────
#  BookIssue Serializer
# ──────────────────────────────────────────────

class BookIssueSerializer(serializers.ModelSerializer):
    book_title = serializers.CharField(source="book.title", read_only=True)
    book_author = serializers.CharField(source="book.author", read_only=True)
    student_name = serializers.SerializerMethodField()
    student_admission = serializers.CharField(
        source="student.admission_number", read_only=True
    )
    issued_by_username = serializers.CharField(
        source="issued_by.username", read_only=True
    )
    is_overdue = serializers.SerializerMethodField()
    current_fine = serializers.SerializerMethodField()

    class Meta:
        model = BookIssue
        fields = [
            "id",
            "book",
            "book_title",
            "book_author",
            "student",
            "student_name",
            "student_admission",
            "issued_by",
            "issued_by_username",
            "issue_date",
            "due_date",
            "return_date",
            "status",
            "fine_amount",
            "current_fine",
            "notes",
            "is_overdue",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "issued_by",
            "issued_by_username",
            "issue_date",
            "return_date",
            "fine_amount",
            "current_fine",
            "status",
            "is_overdue",
            "book_title",
            "book_author",
            "student_name",
            "student_admission",
            "created_at",
            "updated_at",
        ]

    def get_student_name(self, obj):
        return obj.student.user.get_full_name() or obj.student.user.username

    def get_is_overdue(self, obj):
        return obj.is_overdue()

    def get_current_fine(self, obj):
        return obj.calculate_fine()


class BookIssueCreateSerializer(serializers.Serializer):
    """For issuing a book to a student."""
    book = serializers.PrimaryKeyRelatedField(queryset=Book.objects.filter(is_active=True))
    student = serializers.PrimaryKeyRelatedField(queryset=StudentProfile.objects.all())
    notes = serializers.CharField(required=False, allow_blank=True, default="")

    def to_internal_value(self, data):
        data = data.copy() if hasattr(data, "copy") else dict(data)
        if "book_id" in data and "book" not in data:
            data["book"] = data["book_id"]
        if "student_id" in data and "student" not in data:
            data["student"] = data["student_id"]
        if "student" in data:
            val = data["student"]
            if not StudentProfile.objects.filter(pk=val).exists():
                sp = StudentProfile.objects.filter(user_id=val).first()
                if sp:
                    data["student"] = sp.pk
        return super().to_internal_value(data)

    def validate(self, attrs):
        book = attrs["book"]
        student = attrs["student"]
        policy = LibraryPolicy.get_policy()

        # Check availability
        if book.available_copies < 1:
            raise serializers.ValidationError(
                {"book": f"No available copies of '{book.title}'."}
            )

        # Check max books
        current_count = BookIssue.objects.filter(
            student=student, status=BookIssue.STATUS_ISSUED
        ).count()
        if current_count >= policy.max_books_per_student:
            raise serializers.ValidationError(
                {
                    "student": (
                        f"Student already has {current_count} book(s) issued. "
                        f"Maximum allowed is {policy.max_books_per_student}."
                    )
                }
            )

        # Check unpaid fines
        if not policy.allow_borrow_with_fine:
            has_fine = BookIssue.objects.filter(
                student=student,
                fine_amount__gt=0,
                status__in=[BookIssue.STATUS_RETURNED, BookIssue.STATUS_ISSUED],
            ).exists()
            if has_fine:
                # Check if there is actually an unresolved overdue
                overdue_issues = BookIssue.objects.filter(
                    student=student,
                    status=BookIssue.STATUS_ISSUED,
                )
                has_actual_fine = any(
                    issue.calculate_fine() > 0 for issue in overdue_issues
                )
                if has_actual_fine:
                    raise serializers.ValidationError(
                        {
                            "student": (
                                "Student has outstanding overdue fines. "
                                "Please clear fines before issuing new books."
                            )
                        }
                    )

        return attrs


class ReturnBookSerializer(serializers.Serializer):
    """For returning an issued book."""
    notes = serializers.CharField(required=False, allow_blank=True, default="")


# ──────────────────────────────────────────────
#  BookReservation Serializer
# ──────────────────────────────────────────────

class BookReservationSerializer(serializers.ModelSerializer):
    book_title = serializers.CharField(source="book.title", read_only=True)
    book_author = serializers.CharField(source="book.author", read_only=True)
    student_name = serializers.SerializerMethodField()
    student_admission = serializers.CharField(
        source="student.admission_number", read_only=True
    )

    class Meta:
        model = BookReservation
        fields = [
            "id",
            "book",
            "book_title",
            "book_author",
            "student",
            "student_name",
            "student_admission",
            "reservation_date",
            "expiry_date",
            "status",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "student",
            "student_name",
            "student_admission",
            "reservation_date",
            "expiry_date",
            "status",
            "book_title",
            "book_author",
            "created_at",
            "updated_at",
        ]

    def to_internal_value(self, data):
        if isinstance(data, dict) and "book_id" in data and "book" not in data:
            data = data.copy()
            data["book"] = data["book_id"]
        return super().to_internal_value(data)

    def get_student_name(self, obj):
        return obj.student.user.get_full_name() or obj.student.user.username

    def validate_book(self, book):
        if not book.is_active:
            raise serializers.ValidationError("This book is no longer active.")
        return book

    def validate(self, attrs):
        request = self.context.get("request")
        if not request:
            return attrs

        student = getattr(request.user, "student_profile", None)
        if not student:
            raise serializers.ValidationError("Student profile not found.")

        book = attrs.get("book")
        if book:
            # Check for duplicate active reservation
            existing = BookReservation.objects.filter(
                book=book,
                student=student,
                status=BookReservation.STATUS_PENDING,
            ).exists()
            if existing:
                raise serializers.ValidationError(
                    {"book": "You already have an active reservation for this book."}
                )

        return attrs


# ──────────────────────────────────────────────
#  Dashboard / Report Serializers
# ──────────────────────────────────────────────

class LibraryDashboardSerializer(serializers.Serializer):
    total_books = serializers.IntegerField()
    total_copies = serializers.IntegerField()
    available_copies = serializers.IntegerField()
    issued_count = serializers.IntegerField()
    overdue_count = serializers.IntegerField()
    total_outstanding_fines = serializers.DecimalField(max_digits=10, decimal_places=2)
    recent_issues = BookIssueSerializer(many=True)


# ──────────────────────────────────────────────
#  Librarian Profile & Registration
# ──────────────────────────────────────────────

class LibrarianRegisterSerializer(serializers.ModelSerializer):
    username = serializers.CharField(write_only=True)
    email = serializers.EmailField(write_only=True)
    password = serializers.CharField(write_only=True, min_length=8)
    first_name = serializers.CharField(write_only=True, required=False, allow_blank=True)
    last_name = serializers.CharField(write_only=True, required=False, allow_blank=True)

    class Meta:
        model = LibrarianProfile
        fields = (
            "username",
            "email",
            "password",
            "first_name",
            "last_name",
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
        )

    def validate_joining_date(self, value):
        if value < timezone.localdate():
            raise serializers.ValidationError(
                "Joining date cannot be before account creation date."
            )
        return value

    @transaction.atomic
    def create(self, validated_data):
        username = validated_data.pop("username")
        email = validated_data.pop("email")
        password = validated_data.pop("password")
        first_name = validated_data.pop("first_name", "")
        last_name = validated_data.pop("last_name", "")

        user = User.objects.create_user(
            username=username,
            email=email,
            password=password,
            first_name=first_name,
            last_name=last_name,
            role="LIBRARIAN",
            is_active=True,
        )

        librarian = LibrarianProfile.objects.create(
            user=user,
            **validated_data
        )
        return librarian


class LibrarianProfileSerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(source="user.id", read_only=True)
    username = serializers.CharField(source="user.username", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    first_name = serializers.CharField(source="user.first_name", read_only=True)
    last_name = serializers.CharField(source="user.last_name", read_only=True)
    is_active = serializers.BooleanField(source="user.is_active", read_only=True)

    class Meta:
        model = LibrarianProfile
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
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "username", "email", "created_at", "updated_at")

