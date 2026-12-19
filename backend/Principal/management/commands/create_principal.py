import getpass
import os
import sys

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from Principal.models import PrincipalProfile

User = get_user_model()


class Command(BaseCommand):
    help = (
        "Create the single normal Principal account via shell (e.g. Render Shell). "
        "Creates role='PRINCIPAL' with is_superuser=False and is_staff=False, "
        "plus a linked PrincipalProfile. Supports interactive prompts, CLI flags, "
        "or PRINCIPAL_* environment variables."
    )

    def add_arguments(self, parser):
        parser.add_argument("--username", help="Principal username (default: PRINCIPAL_USERNAME or prompt).")
        parser.add_argument("--email", help="Principal email (default: PRINCIPAL_EMAIL or prompt).")
        parser.add_argument("--password", help="Principal password (default: PRINCIPAL_PASSWORD or secure prompt).")
        parser.add_argument("--first-name", default="", help="Principal first name.")
        parser.add_argument("--last-name", default="", help="Principal last name.")
        parser.add_argument("--employee-id", default="PRIN-001", help="Principal employee ID (default: PRIN-001).")
        parser.add_argument("--qualification", default="Ph.D. Educational Leadership", help="Principal qualification.")
        parser.add_argument("--experience", type=int, default=15, help="Years of experience.")
        parser.add_argument(
            "--noinput",
            action="store_true",
            help="Do not prompt interactively; fail if required values are missing.",
        )

    @transaction.atomic
    def handle(self, *args, **options):
        existing = User.objects.filter(role="PRINCIPAL").first()
        if existing:
            # Ensure Principal stays a normal non-superuser account with a PrincipalProfile
            changed = False
            if existing.is_superuser or existing.is_staff:
                existing.is_superuser = False
                existing.is_staff = False
                changed = True
            if changed:
                existing.save(update_fields=["is_superuser", "is_staff"])

            if not hasattr(existing, "principal_profile"):
                PrincipalProfile.objects.create(
                    user=existing,
                    employee_id=options["employee_id"] or "PRIN-001",
                    qualification=options["qualification"],
                    year_of_experience=options["experience"],
                    joining_date=timezone.localdate(),
                    is_active=True,
                )

            self.stdout.write(
                self.style.WARNING(
                    f"Principal account already exists: '{existing.username}'. "
                    "Only one Principal account is permitted, and its password cannot be changed."
                )
            )
            return

        noinput = options["noinput"] or not sys.stdin.isatty()

        username = (options["username"] or os.environ.get("PRINCIPAL_USERNAME") or "").strip()
        email = (options["email"] or os.environ.get("PRINCIPAL_EMAIL") or "").strip()
        password = options["password"] or os.environ.get("PRINCIPAL_PASSWORD") or ""
        first_name = (options["first_name"] or os.environ.get("PRINCIPAL_FIRST_NAME") or "Campus").strip()
        last_name = (options["last_name"] or os.environ.get("PRINCIPAL_LAST_NAME") or "Principal").strip()

        if not noinput:
            if not username:
                username = input("Principal username [principal]: ").strip() or "principal"
            if not email:
                email = input("Principal email [principal@drishya.edu]: ").strip() or "principal@drishya.edu"
            if not password:
                pw1 = getpass.getpass("Principal password: ")
                pw2 = getpass.getpass("Principal password (again): ")
                if pw1 != pw2:
                    raise CommandError("Passwords do not match.")
                password = pw1

        if not username or not email or not password:
            raise CommandError(
                "username, email, and password are required. "
                "Provide --username/--email/--password, set PRINCIPAL_USERNAME/PRINCIPAL_EMAIL/PRINCIPAL_PASSWORD, "
                "or run interactively in Render Shell."
            )

        if User.objects.filter(username__iexact=username).exists():
            raise CommandError(f"A user with username '{username}' already exists.")

        user = User.objects.create_user(
            username=username,
            email=email,
            password=password,
            first_name=first_name,
            last_name=last_name,
            role="PRINCIPAL",
            is_active=True,
            is_staff=False,
            is_superuser=False,
        )

        PrincipalProfile.objects.create(
            user=user,
            employee_id=options["employee_id"] or "PRIN-001",
            qualification=options["qualification"],
            year_of_experience=options["experience"],
            joining_date=timezone.localdate(),
            is_active=True,
        )

        self.stdout.write(
            self.style.SUCCESS(
                f"Principal account '{user.username}' created successfully "
                f"(role=PRINCIPAL, is_superuser=False, is_staff=False, password locked)."
            )
        )
