from django.urls import path
from .views import (
    BookListCreateView,
    BookDetailView,
    BookCategoriesView,
    IssueBookView,
    ReturnBookView,
    MyBooksView,
    MyHistoryView,
    IssuedBooksView,
    OverdueBooksView,
    ReservationCreateView,
    MyReservationsView,
    CancelReservationView,
    AllReservationsView,
    LibraryPolicyView,
    LibraryDashboardView,
    LibraryReportView,
    StudentBooksView,
)

urlpatterns = [
    # Book Catalog
    path("books/", BookListCreateView.as_view(), name="library-book-list-create"),
    path("books/<int:pk>/", BookDetailView.as_view(), name="library-book-detail"),
    path("categories/", BookCategoriesView.as_view(), name="library-categories"),

    # Borrowing
    path("issue/", IssueBookView.as_view(), name="library-issue"),
    path("return/<int:pk>/", ReturnBookView.as_view(), name="library-return"),
    path("my-books/", MyBooksView.as_view(), name="library-my-books"),
    path("my-history/", MyHistoryView.as_view(), name="library-my-history"),
    path("issued-books/", IssuedBooksView.as_view(), name="library-issued-books"),
    path("overdue-books/", OverdueBooksView.as_view(), name="library-overdue-books"),

    # Reservations
    path("reservations/", ReservationCreateView.as_view(), name="library-reservation-create"),
    path("all-reservations/", AllReservationsView.as_view(), name="library-all-reservations"),
    path("my-reservations/", MyReservationsView.as_view(), name="library-my-reservations"),
    path("reservations/<int:pk>/cancel/", CancelReservationView.as_view(), name="library-reservation-cancel"),

    # Policy and Reports
    path("policy/", LibraryPolicyView.as_view(), name="library-policy"),
    path("reports/", LibraryReportView.as_view(), name="library-reports"),
    path("dashboard/", LibraryDashboardView.as_view(), name="library-dashboard"),

    # Admin: Student books
    path("students/<int:student_id>/books/", StudentBooksView.as_view(), name="library-student-books"),
]
