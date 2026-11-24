"""
Library App Tests
Covers: book CRUD, issue/return, availability, fine calculation,
max borrowing limits, overdue, cross-student protection, role permissions,
and reservation workflows.
"""

from django.test import TestCase
from django.utils import timezone
from datetime import timedelta, date

from rest_framework.test import APIClient
from rest_framework import status

from Users.models import User
from Student.models import StudentProfile
from Management.models import ClassSection
from .models import Book, BookIssue, BookReservation, LibraryPolicy


# ─── Helpers ──────────────────────────────────────────────────────────────────

def create_class_section():
    return ClassSection.objects.get_or_create(
        standard="1st Grade", section="A", defaults={"is_active": True}
    )[0]


def create_librarian(username="librarian1"):
    user = User.objects.create_user(
        username=username, password="lib@Pass1", role="LIBRARIAN"
    )
    return user


def create_student(username="student1", admission="ADM001"):
    cs = create_class_section()
    user = User.objects.create_user(
        username=username, password="std@Pass1", role="STUDENT",
        first_name="Test", last_name="Student",
    )
    profile = StudentProfile.objects.create(
        user=user, admission_number=admission, class_section=cs
    )
    return user, profile


def create_book(title="Test Book", author="Author A", total_copies=3, available_copies=3):
    return Book.objects.create(
        title=title,
        author=author,
        total_copies=total_copies,
        available_copies=available_copies,
        category="Science",
        is_active=True,
    )


def get_policy():
    return LibraryPolicy.get_policy()


# ─── Model Tests ──────────────────────────────────────────────────────────────

class BookModelTest(TestCase):

    def test_book_creation(self):
        book = create_book()
        self.assertEqual(book.title, "Test Book")
        self.assertEqual(book.total_copies, 3)
        self.assertEqual(book.available_copies, 3)
        self.assertTrue(book.is_active)

    def test_available_copies_cannot_exceed_total(self):
        from django.core.exceptions import ValidationError
        book = create_book(total_copies=2, available_copies=2)
        book.available_copies = 5
        with self.assertRaises(ValidationError):
            book.full_clean()

    def test_isbn_uniqueness_enforced(self):
        Book.objects.create(title="A", author="B", isbn="1234567890", total_copies=1, available_copies=1)
        from django.db import IntegrityError
        with self.assertRaises(Exception):
            Book.objects.create(title="B", author="C", isbn="1234567890", total_copies=1, available_copies=1)

    def test_isbn_none_allows_multiple(self):
        Book.objects.create(title="A", author="B", isbn=None, total_copies=1, available_copies=1)
        Book.objects.create(title="C", author="D", isbn=None, total_copies=1, available_copies=1)
        self.assertEqual(Book.objects.filter(isbn__isnull=True).count(), 2)


class LibraryPolicyTest(TestCase):

    def test_singleton_policy(self):
        p1 = LibraryPolicy.get_policy()
        p2 = LibraryPolicy.get_policy()
        self.assertEqual(p1.pk, p2.pk)
        self.assertEqual(LibraryPolicy.objects.count(), 1)


class BookIssueModelTest(TestCase):

    def setUp(self):
        self.librarian = create_librarian()
        _, self.student = create_student()
        self.book = create_book(total_copies=2, available_copies=2)

    def test_is_overdue_when_past_due(self):
        issue = BookIssue.objects.create(
            book=self.book,
            student=self.student,
            issued_by=self.librarian,
            issue_date=date.today() - timedelta(days=20),
            due_date=date.today() - timedelta(days=5),
            status=BookIssue.STATUS_ISSUED,
        )
        self.assertTrue(issue.is_overdue())

    def test_not_overdue_when_within_period(self):
        issue = BookIssue.objects.create(
            book=self.book,
            student=self.student,
            issued_by=self.librarian,
            issue_date=date.today(),
            due_date=date.today() + timedelta(days=7),
            status=BookIssue.STATUS_ISSUED,
        )
        self.assertFalse(issue.is_overdue())

    def test_calculate_fine_respects_max(self):
        policy = get_policy()
        policy.fine_per_day = 100.00
        policy.max_fine = 150.00
        policy.save()

        issue = BookIssue.objects.create(
            book=self.book,
            student=self.student,
            issued_by=self.librarian,
            issue_date=date.today() - timedelta(days=30),
            due_date=date.today() - timedelta(days=20),
            status=BookIssue.STATUS_ISSUED,
        )
        fine = issue.calculate_fine()
        self.assertLessEqual(fine, 150.00)

    def test_no_fine_when_not_overdue(self):
        issue = BookIssue.objects.create(
            book=self.book,
            student=self.student,
            issued_by=self.librarian,
            issue_date=date.today(),
            due_date=date.today() + timedelta(days=7),
            status=BookIssue.STATUS_ISSUED,
        )
        self.assertEqual(issue.calculate_fine(), 0.00)


# ─── API Tests ────────────────────────────────────────────────────────────────

class BookAPITest(TestCase):

    def setUp(self):
        self.client = APIClient()
        self.librarian = create_librarian()
        self.student_user, self.student = create_student()
        self.book = create_book()

    def _auth(self, user):
        self.client.force_authenticate(user=user)

    def test_list_books_authenticated(self):
        self._auth(self.student_user)
        r = self.client.get("/library/books/")
        self.assertEqual(r.status_code, 200)
        self.assertIn("results", r.data)

    def test_list_books_unauthenticated(self):
        r = self.client.get("/library/books/")
        self.assertEqual(r.status_code, 401)

    def test_search_books_by_title(self):
        self._auth(self.student_user)
        r = self.client.get("/library/books/", {"search": "Test"})
        self.assertEqual(r.status_code, 200)
        self.assertGreaterEqual(len(r.data["results"]), 1)

    def test_add_book_librarian_only(self):
        self._auth(self.librarian)
        r = self.client.post("/library/books/", {
            "title": "New Book",
            "author": "Author B",
            "total_copies": 2,
            "available_copies": 2,
            "category": "Math",
        })
        self.assertEqual(r.status_code, 201)

    def test_add_book_student_denied(self):
        self._auth(self.student_user)
        r = self.client.post("/library/books/", {
            "title": "Hack Book",
            "author": "Hacker",
            "total_copies": 1,
            "available_copies": 1,
        })
        self.assertEqual(r.status_code, 403)

    def test_update_book_librarian_only(self):
        self._auth(self.librarian)
        r = self.client.patch(f"/library/books/{self.book.id}/", {"title": "Updated Title"})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["title"], "Updated Title")

    def test_get_book_detail(self):
        self._auth(self.student_user)
        r = self.client.get(f"/library/books/{self.book.id}/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["title"], "Test Book")


class IssueReturnAPITest(TestCase):

    def setUp(self):
        self.client = APIClient()
        self.librarian = create_librarian()
        self.student_user, self.student = create_student()
        self.book = create_book(total_copies=1, available_copies=1)
        self.policy = get_policy()

    def _lib(self):
        self.client.force_authenticate(user=self.librarian)

    def _std(self):
        self.client.force_authenticate(user=self.student_user)

    def test_issue_book_success(self):
        self._lib()
        r = self.client.post("/library/issue/", {
            "book": self.book.id,
            "student": self.student.id,
        })
        self.assertEqual(r.status_code, 201)
        self.book.refresh_from_db()
        self.assertEqual(self.book.available_copies, 0)

    def test_cannot_issue_unavailable_book(self):
        self._lib()
        # Issue it first
        self.client.post("/library/issue/", {
            "book": self.book.id,
            "student": self.student.id,
        })
        # Try again
        student2_user, student2 = create_student("student2", "ADM002")
        r = self.client.post("/library/issue/", {
            "book": self.book.id,
            "student": student2.id,
        })
        self.assertIn(r.status_code, [400, 409])

    def test_return_book(self):
        self._lib()
        issue_r = self.client.post("/library/issue/", {
            "book": self.book.id,
            "student": self.student.id,
        })
        issue_id = issue_r.data["id"]

        ret_r = self.client.post(f"/library/return/{issue_id}/")
        self.assertEqual(ret_r.status_code, 200)
        self.assertEqual(ret_r.data["status"], "RETURNED")

        self.book.refresh_from_db()
        self.assertEqual(self.book.available_copies, 1)

    def test_cannot_return_already_returned(self):
        self._lib()
        issue_r = self.client.post("/library/issue/", {
            "book": self.book.id,
            "student": self.student.id,
        })
        issue_id = issue_r.data["id"]
        self.client.post(f"/library/return/{issue_id}/")
        r = self.client.post(f"/library/return/{issue_id}/")
        self.assertEqual(r.status_code, 400)

    def test_student_cannot_issue_book(self):
        self._std()
        r = self.client.post("/library/issue/", {
            "book": self.book.id,
            "student": self.student.id,
        })
        self.assertEqual(r.status_code, 403)

    def test_max_borrow_limit(self):
        self.policy.max_books_per_student = 1
        self.policy.save()

        book2 = create_book("Book 2", "Author B", total_copies=1, available_copies=1)

        self._lib()
        self.client.post("/library/issue/", {
            "book": self.book.id,
            "student": self.student.id,
        })
        r = self.client.post("/library/issue/", {
            "book": book2.id,
            "student": self.student.id,
        })
        self.assertEqual(r.status_code, 400)

    def test_my_books_only_student(self):
        self._lib()
        self.client.post("/library/issue/", {
            "book": self.book.id,
            "student": self.student.id,
        })
        self._std()
        r = self.client.get("/library/my-books/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.data), 1)

    def test_student_cannot_see_other_student_books(self):
        # Create second student
        student2_user, student2 = create_student("student2", "ADM002")
        book2 = create_book("Book 2", total_copies=1, available_copies=1)

        self._lib()
        self.client.post("/library/issue/", {
            "book": self.book.id,
            "student": self.student.id,
        })
        self.client.post("/library/issue/", {
            "book": book2.id,
            "student": student2.id,
        })

        # student2 checks my-books — should only see their own
        self.client.force_authenticate(user=student2_user)
        r = self.client.get("/library/my-books/")
        self.assertEqual(r.status_code, 200)
        for item in r.data:
            self.assertEqual(item["student"], student2.id)


class ReservationAPITest(TestCase):

    def setUp(self):
        self.client = APIClient()
        self.librarian = create_librarian()
        self.student_user, self.student = create_student()
        self.book = create_book(total_copies=1, available_copies=0)

    def _std(self):
        self.client.force_authenticate(user=self.student_user)

    def test_student_can_reserve(self):
        self._std()
        r = self.client.post("/library/reservations/", {"book": self.book.id})
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data["status"], "PENDING")

    def test_no_duplicate_reservation(self):
        self._std()
        self.client.post("/library/reservations/", {"book": self.book.id})
        r = self.client.post("/library/reservations/", {"book": self.book.id})
        self.assertEqual(r.status_code, 400)

    def test_student_can_cancel_reservation(self):
        self._std()
        r = self.client.post("/library/reservations/", {"book": self.book.id})
        res_id = r.data["id"]
        cancel_r = self.client.post(f"/library/reservations/{res_id}/cancel/")
        self.assertEqual(cancel_r.status_code, 200)
        self.assertEqual(cancel_r.data["status"], "CANCELLED")

    def test_student_cannot_cancel_other_student_reservation(self):
        student2_user, student2 = create_student("student2", "ADM002")
        book2 = create_book("Book 2", total_copies=1, available_copies=0)
        self.client.force_authenticate(user=student2_user)
        r2 = self.client.post("/library/reservations/", {"book": book2.id})
        res_id = r2.data["id"]

        self._std()
        r = self.client.post(f"/library/reservations/{res_id}/cancel/")
        self.assertEqual(r.status_code, 403)


class OverdueAndFineAPITest(TestCase):

    def setUp(self):
        self.client = APIClient()
        self.librarian = create_librarian()
        self.student_user, self.student = create_student()
        self.book = create_book(total_copies=1, available_copies=1)

    def test_overdue_books_visible_to_librarian(self):
        # Create an overdue issue manually
        BookIssue.objects.create(
            book=self.book,
            student=self.student,
            issued_by=self.librarian,
            issue_date=date.today() - timedelta(days=20),
            due_date=date.today() - timedelta(days=5),
            status=BookIssue.STATUS_ISSUED,
        )
        self.client.force_authenticate(user=self.librarian)
        r = self.client.get("/library/overdue-books/")
        self.assertEqual(r.status_code, 200)
        self.assertGreaterEqual(r.data["count"], 1)

    def test_overdue_books_denied_to_student(self):
        self.client.force_authenticate(user=self.student_user)
        r = self.client.get("/library/overdue-books/")
        self.assertEqual(r.status_code, 403)


class RoleAccessTest(TestCase):

    def setUp(self):
        self.client = APIClient()
        self.teacher_user = User.objects.create_user(
            username="teacher1", password="t@Pass1", role="TEACHER"
        )
        self.management_user = User.objects.create_user(
            username="mgmt1", password="m@Pass1", role="MANAGEMENT"
        )
        self.principal_user = User.objects.create_user(
            username="principal1", password="p@Pass1", role="PRINCIPAL"
        )

    def test_teacher_can_browse_catalog(self):
        self.client.force_authenticate(user=self.teacher_user)
        r = self.client.get("/library/books/")
        self.assertEqual(r.status_code, 200)

    def test_management_can_see_issued_books(self):
        self.client.force_authenticate(user=self.management_user)
        r = self.client.get("/library/issued-books/")
        self.assertEqual(r.status_code, 200)

    def test_principal_can_see_reports(self):
        self.client.force_authenticate(user=self.principal_user)
        r = self.client.get("/library/reports/")
        self.assertEqual(r.status_code, 200)

    def test_teacher_cannot_add_book(self):
        self.client.force_authenticate(user=self.teacher_user)
        r = self.client.post("/library/books/", {
            "title": "Hack", "author": "X", "total_copies": 1, "available_copies": 1
        })
        self.assertEqual(r.status_code, 403)
