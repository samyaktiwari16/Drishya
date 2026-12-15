from django.db import transaction
from django.db.models import Q, Sum
from django.utils import timezone
from datetime import timedelta, date

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser

from .models import Book, BookIssue, BookReservation, LibraryPolicy
from .serializers import (
    BookSerializer,
    BookListSerializer,
    BookIssueSerializer,
    BookIssueCreateSerializer,
    ReturnBookSerializer,
    BookReservationSerializer,
    LibraryPolicySerializer,
    LibraryDashboardSerializer,
)
from .permissions import (
    IsLibrarian,
    IsLibrarianOrStaffReadOnly,
    IsLibrarianOrManagementOrPrincipal,
)
from Student.models import StudentProfile
from Drishya.cache_utils import cache_get_or_set, bump_cache_version


def paginate(queryset, request, page_size=20):
    """Simple offset-based pagination."""
    try:
        page = int(request.query_params.get("page", 1))
        size = int(request.query_params.get("page_size", page_size))
    except (TypeError, ValueError):
        page, size = 1, page_size
    size = min(max(size, 1), 100)
    offset = (page - 1) * size
    total = queryset.count()
    items = queryset[offset: offset + size]
    return items, {
        "count": total,
        "page": page,
        "page_size": size,
        "total_pages": max((total + size - 1) // size, 1),
    }


# ─────────────────────────────────────────────
#  Book Catalog
# ─────────────────────────────────────────────

class BookListCreateView(APIView):
    """
    GET  /library/books/  – list books (all authenticated)
    POST /library/books/  – add book (librarian only)
    """
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_permissions(self):
        if self.request.method == "POST":
            return [IsLibrarian()]
        return [IsAuthenticated()]

    def get(self, request):
        books = Book.objects.all()

        # Filters
        search = request.query_params.get("search", "").strip()
        if search:
            books = books.filter(
                Q(title__icontains=search)
                | Q(author__icontains=search)
                | Q(isbn__icontains=search)
                | Q(category__icontains=search)
            )

        category = request.query_params.get("category", "").strip()
        if category:
            books = books.filter(category__icontains=category)

        available = request.query_params.get("available", "").strip().lower()
        if available == "true":
            books = books.filter(available_copies__gt=0, is_active=True)
        elif available == "false":
            books = books.filter(available_copies=0)

        active = request.query_params.get("is_active", "").strip().lower()
        if active == "true":
            books = books.filter(is_active=True)
        elif active == "false":
            books = books.filter(is_active=False)
        else:
            # Default: show active books only to non-staff readers
            if request.user.role not in ("LIBRARIAN", "MANAGEMENT", "PRINCIPAL"):
                books = books.filter(is_active=True)

        # Sorting
        sort_by = request.query_params.get("sort", "title")
        valid_sorts = ["title", "-title", "author", "-author", "created_at", "-created_at", "available_copies", "-available_copies"]
        if sort_by not in valid_sorts:
            sort_by = "title"
        books = books.order_by(sort_by)

        page_q = request.query_params.get("page", "1")
        size_q = request.query_params.get("page_size", "20")
        cache_parts = [
            search, category, available, active, sort_by, page_q, size_q,
            request.user.role in ("LIBRARIAN", "MANAGEMENT", "PRINCIPAL"),
            request.build_absolute_uri("/"),
        ]

        def build():
            items, meta = paginate(books, request)
            serializer = BookListSerializer(items, many=True, context={"request": request})
            return {**meta, "results": serializer.data}

        payload, _hit = cache_get_or_set("library_books", cache_parts, build, timeout=90)
        return Response(payload)

    def post(self, request):
        serializer = BookSerializer(data=request.data, context={"request": request})
        if serializer.is_valid():
            serializer.save()
            bump_cache_version("library_books")
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class BookDetailView(APIView):
    """
    GET   /library/books/<id>/  – book detail (authenticated)
    PATCH /library/books/<id>/  – update book (librarian)
    """
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_permissions(self):
        if self.request.method in ("PATCH", "PUT"):
            return [IsLibrarian()]
        return [IsAuthenticated()]

    def _get_book(self, pk):
        try:
            return Book.objects.get(pk=pk)
        except Book.DoesNotExist:
            return None

    def get(self, request, pk):
        book = self._get_book(pk)
        if not book:
            return Response({"detail": "Book not found."}, status=status.HTTP_404_NOT_FOUND)
        serializer = BookSerializer(book, context={"request": request})
        return Response(serializer.data)

    def patch(self, request, pk):
        book = self._get_book(pk)
        if not book:
            return Response({"detail": "Book not found."}, status=status.HTTP_404_NOT_FOUND)
        serializer = BookSerializer(book, data=request.data, partial=True, context={"request": request})
        if serializer.is_valid():
            serializer.save()
            bump_cache_version("library_books")
            return Response(serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    def put(self, request, pk):
        return self.patch(request, pk)


class BookCategoriesView(APIView):
    """GET /library/categories/ – list distinct book categories."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        def build():
            cats = (
                Book.objects.filter(is_active=True)
                .exclude(category="")
                .values_list("category", flat=True)
                .distinct()
                .order_by("category")
            )
            return {"categories": list(cats)}

        payload, _hit = cache_get_or_set("library_books", ["categories"], build, timeout=180)
        return Response(payload)


# ─────────────────────────────────────────────
#  Borrowing
# ─────────────────────────────────────────────

class IssueBookView(APIView):
    """POST /library/issue/ – issue a book (librarian only)."""

    permission_classes = [IsLibrarian]

    def post(self, request):
        serializer = BookIssueCreateSerializer(data=request.data, context={"request": request})
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        data = serializer.validated_data
        policy = LibraryPolicy.get_policy()
        today = timezone.now().date()

        try:
            with transaction.atomic():
                # Lock book row to prevent race conditions
                book = Book.objects.select_for_update().get(pk=data["book"].pk)

                if book.available_copies < 1:
                    return Response(
                        {"detail": f"No available copies of '{book.title}'."},
                        status=status.HTTP_409_CONFLICT,
                    )

                due_date = today + timedelta(days=policy.borrow_duration_days)

                issue = BookIssue.objects.create(
                    book=book,
                    student=data["student"],
                    issued_by=request.user,
                    issue_date=today,
                    due_date=due_date,
                    status=BookIssue.STATUS_ISSUED,
                    notes=data.get("notes", ""),
                )

                book.available_copies -= 1
                book.save(update_fields=["available_copies", "updated_at"])

                # Optionally update related PENDING reservation to FULFILLED
                BookReservation.objects.filter(
                    book=book,
                    student=data["student"],
                    status=BookReservation.STATUS_PENDING,
                ).update(status=BookReservation.STATUS_FULFILLED)

        except Exception as exc:
            return Response(
                {"detail": f"Failed to issue book: {str(exc)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        bump_cache_version("library_books")
        out = BookIssueSerializer(issue, context={"request": request})
        return Response(out.data, status=status.HTTP_201_CREATED)


class ReturnBookView(APIView):
    """POST /library/return/<id>/ – return an issued book (librarian only)."""

    permission_classes = [IsLibrarian]

    def post(self, request, pk):
        try:
            issue = BookIssue.objects.select_related("book", "student__user").get(pk=pk)
        except BookIssue.DoesNotExist:
            return Response({"detail": "Issue record not found."}, status=status.HTTP_404_NOT_FOUND)

        if issue.status != BookIssue.STATUS_ISSUED:
            return Response(
                {"detail": f"Cannot return a book with status '{issue.status}'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = ReturnBookSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        today = timezone.now().date()

        try:
            with transaction.atomic():
                book = Book.objects.select_for_update().get(pk=issue.book.pk)
                fine = issue.calculate_fine()

                issue.status = BookIssue.STATUS_RETURNED
                issue.return_date = today
                issue.fine_amount = fine
                issue.notes = serializer.validated_data.get("notes", issue.notes)
                issue.save(update_fields=["status", "return_date", "fine_amount", "notes", "updated_at"])

                book.available_copies = min(book.available_copies + 1, book.total_copies)
                book.save(update_fields=["available_copies", "updated_at"])

        except Exception as exc:
            return Response(
                {"detail": f"Failed to return book: {str(exc)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        bump_cache_version("library_books")

        out = BookIssueSerializer(issue, context={"request": request})
        return Response(out.data)


class MyBooksView(APIView):
    """GET /library/my-books/ – student's currently borrowed books."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        if request.user.role != "STUDENT":
            return Response(
                {"detail": "Only students can access this endpoint."},
                status=status.HTTP_403_FORBIDDEN,
            )
        try:
            profile = request.user.student_profile
        except StudentProfile.DoesNotExist:
            return Response({"detail": "Student profile not found."}, status=status.HTTP_404_NOT_FOUND)

        issues = BookIssue.objects.filter(
            student=profile, status=BookIssue.STATUS_ISSUED
        ).select_related("book", "issued_by")

        serializer = BookIssueSerializer(issues, many=True, context={"request": request})
        return Response(serializer.data)


class MyHistoryView(APIView):
    """GET /library/my-history/ – student's borrowing history."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        if request.user.role != "STUDENT":
            return Response(
                {"detail": "Only students can access this endpoint."},
                status=status.HTTP_403_FORBIDDEN,
            )
        try:
            profile = request.user.student_profile
        except StudentProfile.DoesNotExist:
            return Response({"detail": "Student profile not found."}, status=status.HTTP_404_NOT_FOUND)

        issues = BookIssue.objects.filter(
            student=profile
        ).select_related("book", "issued_by").order_by("-created_at")

        items, meta = paginate(issues, request)
        serializer = BookIssueSerializer(items, many=True, context={"request": request})
        return Response({**meta, "results": serializer.data})


class IssuedBooksView(APIView):
    """GET /library/issued-books/ – all currently issued books (staff only)."""

    permission_classes = [IsLibrarianOrManagementOrPrincipal]

    def get(self, request):
        issues = BookIssue.objects.filter(
            status=BookIssue.STATUS_ISSUED
        ).select_related("book", "student__user", "issued_by").order_by("-issue_date")

        # Filter by student search
        search = request.query_params.get("search", "").strip()
        if search:
            issues = issues.filter(
                Q(student__user__username__icontains=search)
                | Q(student__user__first_name__icontains=search)
                | Q(student__user__last_name__icontains=search)
                | Q(student__admission_number__icontains=search)
                | Q(book__title__icontains=search)
            )

        items, meta = paginate(issues, request)
        serializer = BookIssueSerializer(items, many=True, context={"request": request})
        return Response({**meta, "results": serializer.data})


class OverdueBooksView(APIView):
    """GET /library/overdue-books/ – overdue books (staff only)."""

    permission_classes = [IsLibrarianOrManagementOrPrincipal]

    def get(self, request):
        today = timezone.now().date()
        issues = BookIssue.objects.filter(
            status=BookIssue.STATUS_ISSUED,
            due_date__lt=today,
        ).select_related("book", "student__user", "issued_by").order_by("due_date")

        items, meta = paginate(issues, request)
        serializer = BookIssueSerializer(items, many=True, context={"request": request})
        return Response({**meta, "results": serializer.data})


# ─────────────────────────────────────────────
#  Reservations
# ─────────────────────────────────────────────

class ReservationCreateView(APIView):
    """POST /library/reservations/ – create reservation (student only)."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        if request.user.role != "STUDENT":
            return Response(
                {"detail": "Only students can make reservations."},
                status=status.HTTP_403_FORBIDDEN,
            )

        try:
            student = request.user.student_profile
        except StudentProfile.DoesNotExist:
            return Response({"detail": "Student profile not found."}, status=status.HTTP_404_NOT_FOUND)

        serializer = BookReservationSerializer(
            data=request.data, context={"request": request}
        )
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        reservation = serializer.save(student=student)
        out = BookReservationSerializer(reservation, context={"request": request})
        return Response(out.data, status=status.HTTP_201_CREATED)


class MyReservationsView(APIView):
    """GET /library/my-reservations/ – student's own reservations."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        if request.user.role != "STUDENT":
            return Response(
                {"detail": "Only students can access this endpoint."},
                status=status.HTTP_403_FORBIDDEN,
            )
        try:
            profile = request.user.student_profile
        except StudentProfile.DoesNotExist:
            return Response({"detail": "Student profile not found."}, status=status.HTTP_404_NOT_FOUND)

        reservations = BookReservation.objects.filter(
            student=profile
        ).select_related("book").order_by("-created_at")

        serializer = BookReservationSerializer(reservations, many=True, context={"request": request})
        return Response(serializer.data)


class CancelReservationView(APIView):
    """POST /library/reservations/<id>/cancel/ – cancel reservation (student or librarian)."""

    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        try:
            reservation = BookReservation.objects.get(pk=pk)
        except BookReservation.DoesNotExist:
            return Response({"detail": "Reservation not found."}, status=status.HTTP_404_NOT_FOUND)

        # Students can only cancel their own
        if request.user.role == "STUDENT":
            try:
                profile = request.user.student_profile
            except StudentProfile.DoesNotExist:
                return Response({"detail": "Student profile not found."}, status=status.HTTP_404_NOT_FOUND)
            if reservation.student != profile:
                return Response({"detail": "You can only cancel your own reservations."}, status=status.HTTP_403_FORBIDDEN)
        elif request.user.role != "LIBRARIAN":
            return Response({"detail": "Not authorized."}, status=status.HTTP_403_FORBIDDEN)

        if reservation.status != BookReservation.STATUS_PENDING:
            return Response(
                {"detail": f"Cannot cancel a reservation with status '{reservation.status}'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        reservation.status = BookReservation.STATUS_CANCELLED
        reservation.save(update_fields=["status", "updated_at"])

        out = BookReservationSerializer(reservation, context={"request": request})
        return Response(out.data)


# ─────────────────────────────────────────────
#  Policy
# ─────────────────────────────────────────────

class LibraryPolicyView(APIView):
    """
    GET   /library/policy/  – view policy (authenticated)
    PATCH /library/policy/  – update policy (librarian only)
    """

    def get_permissions(self):
        if self.request.method in ("PATCH", "PUT"):
            return [IsLibrarian()]
        return [IsAuthenticated()]

    def get(self, request):
        policy = LibraryPolicy.get_policy()
        serializer = LibraryPolicySerializer(policy)
        return Response(serializer.data)

    def patch(self, request):
        policy = LibraryPolicy.get_policy()
        serializer = LibraryPolicySerializer(policy, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            bump_cache_version("library_books")
            return Response(serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    def put(self, request):
        return self.patch(request)


# ─────────────────────────────────────────────
#  Dashboard & Reports
# ─────────────────────────────────────────────

class LibraryDashboardView(APIView):
    """GET /library/dashboard/ – role-appropriate stats."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        role = request.user.role
        today = timezone.now().date()

        if role in ("LIBRARIAN", "MANAGEMENT", "PRINCIPAL"):
            total_books = Book.objects.filter(is_active=True).count()
            total_copies = Book.objects.filter(is_active=True).aggregate(
                t=Sum("total_copies")
            )["t"] or 0
            available_copies = Book.objects.filter(is_active=True).aggregate(
                a=Sum("available_copies")
            )["a"] or 0
            issued_count = BookIssue.objects.filter(status=BookIssue.STATUS_ISSUED).count()
            overdue_count = BookIssue.objects.filter(
                status=BookIssue.STATUS_ISSUED, due_date__lt=today
            ).count()
            outstanding_fines = (
                BookIssue.objects.filter(status=BookIssue.STATUS_ISSUED)
                .aggregate(total=Sum("fine_amount"))["total"] or 0
            )
            recent_issues = BookIssue.objects.filter(
                status=BookIssue.STATUS_ISSUED
            ).select_related("book", "student__user", "issued_by").order_by("-created_at")[:10]

            serializer = BookIssueSerializer(recent_issues, many=True, context={"request": request})

            return Response({
                "total_books": total_books,
                "total_copies": total_copies,
                "available_copies": available_copies,
                "issued_count": issued_count,
                "overdue_count": overdue_count,
                "total_outstanding_fines": outstanding_fines,
                "recent_issues": serializer.data,
            })

        elif role == "STUDENT":
            try:
                profile = request.user.student_profile
            except StudentProfile.DoesNotExist:
                return Response({"detail": "Student profile not found."}, status=status.HTTP_404_NOT_FOUND)

            current_issues = BookIssue.objects.filter(
                student=profile, status=BookIssue.STATUS_ISSUED
            ).select_related("book")
            overdue = [i for i in current_issues if i.is_overdue()]
            total_fine = sum(i.calculate_fine() for i in current_issues)

            active_reservations = BookReservation.objects.filter(
                student=profile, status=BookReservation.STATUS_PENDING
            ).count()

            return Response({
                "current_books": BookIssueSerializer(current_issues, many=True, context={"request": request}).data,
                "overdue_count": len(overdue),
                "total_outstanding_fine": total_fine,
                "active_reservations": active_reservations,
            })

        elif role in ("TEACHER",):
            # Teachers see catalog stats
            total_books = Book.objects.filter(is_active=True).count()
            available_copies = Book.objects.filter(is_active=True).aggregate(
                a=Sum("available_copies")
            )["a"] or 0
            return Response({
                "total_books": total_books,
                "available_copies": available_copies,
            })

        return Response({"detail": "Role not supported."}, status=status.HTTP_403_FORBIDDEN)


class LibraryReportView(APIView):
    """GET /library/reports/ – library reports (staff only)."""

    permission_classes = [IsLibrarianOrManagementOrPrincipal]

    def get(self, request):
        today = timezone.now().date()

        total_books = Book.objects.filter(is_active=True).count()
        total_copies = Book.objects.filter(is_active=True).aggregate(t=Sum("total_copies"))["t"] or 0
        available_copies = Book.objects.filter(is_active=True).aggregate(a=Sum("available_copies"))["a"] or 0

        issued_count = BookIssue.objects.filter(status=BookIssue.STATUS_ISSUED).count()
        overdue_issues = BookIssue.objects.filter(
            status=BookIssue.STATUS_ISSUED, due_date__lt=today
        )
        overdue_count = overdue_issues.count()

        returned_count = BookIssue.objects.filter(status=BookIssue.STATUS_RETURNED).count()
        lost_count = BookIssue.objects.filter(status=BookIssue.STATUS_LOST).count()

        fines_collected = (
            BookIssue.objects.filter(status=BookIssue.STATUS_RETURNED, fine_amount__gt=0)
            .aggregate(total=Sum("fine_amount"))["total"] or 0
        )

        pending_reservations = BookReservation.objects.filter(
            status=BookReservation.STATUS_PENDING
        ).count()

        # Top 5 most borrowed books
        from django.db.models import Count
        top_books = (
            BookIssue.objects.values("book__id", "book__title", "book__author")
            .annotate(borrow_count=Count("id"))
            .order_by("-borrow_count")[:5]
        )

        return Response({
            "total_books": total_books,
            "total_copies": total_copies,
            "available_copies": available_copies,
            "issued_count": issued_count,
            "overdue_count": overdue_count,
            "returned_count": returned_count,
            "lost_count": lost_count,
            "fines_collected": fines_collected,
            "pending_reservations": pending_reservations,
            "top_borrowed_books": list(top_books),
        })


class AllReservationsView(APIView):
    """GET /library/reservations/ – all reservations (librarian only)."""

    permission_classes = [IsLibrarianOrManagementOrPrincipal]

    def get(self, request):
        reservations = BookReservation.objects.select_related(
            "book", "student__user"
        ).all().order_by("-created_at")

        status_filter = request.query_params.get("status", "").strip().upper()
        if status_filter in [c[0] for c in BookReservation.STATUS_CHOICES]:
            reservations = reservations.filter(status=status_filter)

        items, meta = paginate(reservations, request)
        serializer = BookReservationSerializer(items, many=True, context={"request": request})
        return Response({**meta, "results": serializer.data})


class StudentBooksView(APIView):
    """GET /library/students/<student_id>/books/ – librarian view of a student's issued books."""

    permission_classes = [IsLibrarianOrManagementOrPrincipal]

    def get(self, request, student_id):
        try:
            student = StudentProfile.objects.get(pk=student_id)
        except StudentProfile.DoesNotExist:
            return Response({"detail": "Student not found."}, status=status.HTTP_404_NOT_FOUND)

        issues = BookIssue.objects.filter(student=student).select_related("book", "issued_by").order_by("-created_at")
        serializer = BookIssueSerializer(issues, many=True, context={"request": request})
        return Response(serializer.data)
