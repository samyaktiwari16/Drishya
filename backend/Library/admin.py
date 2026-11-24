from django.contrib import admin
from .models import Book, BookIssue, BookReservation, LibraryPolicy


@admin.register(Book)
class BookAdmin(admin.ModelAdmin):
    list_display = ["title", "author", "isbn", "category", "total_copies", "available_copies", "is_active"]
    list_filter = ["is_active", "category", "language"]
    search_fields = ["title", "author", "isbn", "publisher"]
    readonly_fields = ["created_at", "updated_at"]
    list_editable = ["is_active"]


@admin.register(BookIssue)
class BookIssueAdmin(admin.ModelAdmin):
    list_display = ["book", "student", "issued_by", "issue_date", "due_date", "status", "fine_amount"]
    list_filter = ["status"]
    search_fields = ["book__title", "student__user__username", "student__admission_number"]
    readonly_fields = ["created_at", "updated_at"]
    date_hierarchy = "issue_date"


@admin.register(BookReservation)
class BookReservationAdmin(admin.ModelAdmin):
    list_display = ["book", "student", "reservation_date", "expiry_date", "status"]
    list_filter = ["status"]
    search_fields = ["book__title", "student__user__username"]
    readonly_fields = ["created_at", "updated_at"]


@admin.register(LibraryPolicy)
class LibraryPolicyAdmin(admin.ModelAdmin):
    list_display = [
        "max_books_per_student",
        "borrow_duration_days",
        "fine_per_day",
        "max_fine",
        "allow_borrow_with_fine",
    ]
    readonly_fields = ["created_at", "updated_at"]

    def has_add_permission(self, request):
        # Enforce singleton: only one policy record
        return not LibraryPolicy.objects.exists()

    def has_delete_permission(self, request, obj=None):
        return False
