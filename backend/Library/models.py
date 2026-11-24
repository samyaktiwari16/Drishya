from django.db import models
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.utils import timezone
from datetime import timedelta, date

from Users.models import User, BaseProfile
from Student.models import StudentProfile


class Book(models.Model):
    """Physical book in the library inventory."""

    LANGUAGE_CHOICES = (
        ("English", "English"),
        ("Hindi", "Hindi"),
        ("Sanskrit", "Sanskrit"),
        ("Other", "Other"),
    )

    title = models.CharField(max_length=300)
    author = models.CharField(max_length=200)
    isbn = models.CharField(max_length=20, blank=True, null=True, unique=True)
    publisher = models.CharField(max_length=200, blank=True, default="")
    publication_year = models.PositiveIntegerField(blank=True, null=True)
    category = models.CharField(max_length=100, blank=True, default="")
    description = models.TextField(blank=True, default="")
    language = models.CharField(max_length=20, choices=LANGUAGE_CHOICES, default="English")
    shelf_number = models.CharField(max_length=50, blank=True, default="")

    cover_image = models.ImageField(
        upload_to="Library/covers/",
        blank=True,
        null=True,
    )

    total_copies = models.PositiveIntegerField(default=1, validators=[MinValueValidator(0)])
    available_copies = models.PositiveIntegerField(default=1, validators=[MinValueValidator(0)])

    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["title"]
        indexes = [
            models.Index(fields=["title"]),
            models.Index(fields=["author"]),
            models.Index(fields=["category"]),
            models.Index(fields=["isbn"]),
        ]

    def clean(self):
        if self.available_copies > self.total_copies:
            raise ValidationError("Available copies cannot exceed total copies.")
        if self.available_copies < 0:
            raise ValidationError("Available copies cannot be negative.")

    def save(self, *args, **kwargs):
        # Enforce isbn uniqueness only if isbn is a non-empty string
        if not self.isbn:
            self.isbn = None
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.title} by {self.author}"


class LibraryPolicy(models.Model):
    """Global, singleton library policy configurable by staff."""

    max_books_per_student = models.PositiveIntegerField(
        default=3,
        help_text="Maximum books a student can borrow at one time.",
    )
    borrow_duration_days = models.PositiveIntegerField(
        default=14,
        help_text="Default borrowing period in days.",
    )
    fine_per_day = models.DecimalField(
        max_digits=6,
        decimal_places=2,
        default=1.00,
        help_text="Fine charged per overdue day (in ₹).",
    )
    max_fine = models.DecimalField(
        max_digits=8,
        decimal_places=2,
        default=200.00,
        help_text="Maximum fine that can be charged for a single issue.",
    )
    allow_borrow_with_fine = models.BooleanField(
        default=False,
        help_text="Allow student to borrow more books even if they have unpaid fines.",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Library Policy"
        verbose_name_plural = "Library Policies"

    def save(self, *args, **kwargs):
        # Enforce singleton — always update the first record
        self.pk = 1
        super().save(*args, **kwargs)

    @classmethod
    def get_policy(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    def __str__(self):
        return "Library Policy"


class BookIssue(models.Model):
    """Records every book borrowing transaction."""

    STATUS_ISSUED = "ISSUED"
    STATUS_RETURNED = "RETURNED"
    STATUS_LOST = "LOST"

    STATUS_CHOICES = (
        (STATUS_ISSUED, "Issued"),
        (STATUS_RETURNED, "Returned"),
        (STATUS_LOST, "Lost"),
    )

    book = models.ForeignKey(
        Book,
        on_delete=models.PROTECT,
        related_name="issues",
    )
    student = models.ForeignKey(
        StudentProfile,
        on_delete=models.PROTECT,
        related_name="book_issues",
    )
    issued_by = models.ForeignKey(
        User,
        on_delete=models.PROTECT,
        related_name="issued_books",
        limit_choices_to={"role": "LIBRARIAN"},
    )

    issue_date = models.DateField(default=date.today)
    due_date = models.DateField()
    return_date = models.DateField(blank=True, null=True)

    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default=STATUS_ISSUED)

    fine_amount = models.DecimalField(
        max_digits=8,
        decimal_places=2,
        default=0.00,
    )
    notes = models.TextField(blank=True, default="")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["status"]),
            models.Index(fields=["student"]),
            models.Index(fields=["book"]),
            models.Index(fields=["due_date"]),
        ]

    def is_overdue(self):
        if self.status == self.STATUS_ISSUED:
            return timezone.now().date() > self.due_date
        return False

    def calculate_fine(self):
        """Calculate fine based on the active policy. Never trusts frontend value."""
        if self.status == self.STATUS_RETURNED and self.return_date:
            overdue_days = (self.return_date - self.due_date).days
        elif self.status == self.STATUS_ISSUED:
            overdue_days = (timezone.now().date() - self.due_date).days
        elif self.status == self.STATUS_LOST:
            overdue_days = max((timezone.now().date() - self.due_date).days, 0)
        else:
            overdue_days = 0

        if overdue_days <= 0:
            return 0.00

        policy = LibraryPolicy.get_policy()
        raw_fine = overdue_days * float(policy.fine_per_day)
        return min(raw_fine, float(policy.max_fine))

    def __str__(self):
        return (
            f"{self.student.user.username} – {self.book.title} "
            f"({self.status})"
        )


class BookReservation(models.Model):
    """Allows students to reserve unavailable books."""

    STATUS_PENDING = "PENDING"
    STATUS_FULFILLED = "FULFILLED"
    STATUS_CANCELLED = "CANCELLED"
    STATUS_EXPIRED = "EXPIRED"

    STATUS_CHOICES = (
        (STATUS_PENDING, "Pending"),
        (STATUS_FULFILLED, "Fulfilled"),
        (STATUS_CANCELLED, "Cancelled"),
        (STATUS_EXPIRED, "Expired"),
    )

    book = models.ForeignKey(
        Book,
        on_delete=models.PROTECT,
        related_name="reservations",
    )
    student = models.ForeignKey(
        StudentProfile,
        on_delete=models.PROTECT,
        related_name="reservations",
    )

    reservation_date = models.DateField(default=date.today)
    expiry_date = models.DateField()
    status = models.CharField(max_length=12, choices=STATUS_CHOICES, default=STATUS_PENDING)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["book", "student"],
                condition=models.Q(status="PENDING"),
                name="unique_active_reservation",
            )
        ]

    def save(self, *args, **kwargs):
        if not self.pk:
            # Set expiry date to 7 days from reservation
            if not self.expiry_date:
                self.expiry_date = timezone.now().date() + timedelta(days=7)
        super().save(*args, **kwargs)

    def __str__(self):
        return (
            f"Reservation: {self.student.user.username} – "
            f"{self.book.title} ({self.status})"
        )


class LibrarianProfile(BaseProfile):
    """Profile details for Librarian user."""

    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name="librarian_profile",
    )
    employee_id = models.CharField(
        max_length=50,
        unique=True,
    )
    year_of_experience = models.PositiveIntegerField(default=0)
    qualification = models.CharField(max_length=100)
    joining_date = models.DateField()
    profile_picture = models.ImageField(
        upload_to="Library/librarian_profile_pictures/",
        blank=True,
        null=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Librarian: {self.user.username} ({self.employee_id})"
