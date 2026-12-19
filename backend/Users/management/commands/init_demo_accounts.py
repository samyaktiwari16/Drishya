import os
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from Management.models import ManagementProfile

User = get_user_model()


class Command(BaseCommand):
    help = (
        "Seeds a separate normal Principal account for public demonstrations "
        "(role=PRINCIPAL, is_superuser=False, is_staff=False) and optionally "
        "creates a private superuser for Django Admin / DB administration when "
        "ADMIN_SUPERUSER_PASSWORD is provided."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--reset-principal-password",
            action="store_true",
            help="Explicitly reset the demo principal password to DEMO_PRINCIPAL_PASSWORD.",
        )

    @transaction.atomic
    def handle(self, *args, **options):
        demo_username = os.environ.get("DEMO_PRINCIPAL_USERNAME", "principal").strip() or "principal"
        demo_email = os.environ.get("DEMO_PRINCIPAL_EMAIL", "principal@drishya.edu").strip()
        demo_password = os.environ.get("DEMO_PRINCIPAL_PASSWORD", "Principal@123")

        existing_principal = User.objects.filter(role="PRINCIPAL").first()
        if existing_principal:
            changed = False
            if existing_principal.is_superuser or existing_principal.is_staff:
                existing_principal.is_superuser = False
                existing_principal.is_staff = False
                changed = True
            if options["reset_principal_password"] and demo_password:
                existing_principal.set_password(demo_password)
                changed = True
            if changed:
                existing_principal.save()
            principal_user = existing_principal
            self.stdout.write(self.style.SUCCESS(f"Demo Principal verified: {principal_user.username}"))
        else:
            principal_user = User.objects.create_user(
                username=demo_username,
                email=demo_email,
                password=demo_password,
                first_name="Campus",
                last_name="Principal",
                role="PRINCIPAL",
                is_active=True,
                is_staff=False,
                is_superuser=False,
            )
            self.stdout.write(self.style.SUCCESS(f"Created normal Demo Principal: {principal_user.username}"))

        if not hasattr(principal_user, "management_profile"):
            ManagementProfile.objects.get_or_create(
                user=principal_user,
                defaults={
                    "employee_id": "PRIN-001",
                    "management_level": "HEAD",
                    "qualification": "Ph.D. Educational Leadership",
                    "year_of_experience": 15,
                    "joining_date": timezone.localdate(),
                    "is_active": True,
                },
            )

        # Private superuser for Django Admin & DB administration (kept separate from Demo Principal)
        admin_username = os.environ.get("ADMIN_SUPERUSER_USERNAME", "drishya_admin").strip() or "drishya_admin"
        admin_email = os.environ.get("ADMIN_SUPERUSER_EMAIL", "admin@drishya.local").strip()
        admin_password = os.environ.get("ADMIN_SUPERUSER_PASSWORD", "").strip()

        if admin_password:
            if not User.objects.filter(username=admin_username).exists():
                User.objects.create_superuser(
                    username=admin_username,
                    email=admin_email,
                    password=admin_password,
                    role="MANAGEMENT",
                )
                self.stdout.write(self.style.SUCCESS(f"Created private Superuser: {admin_username}"))
            else:
                self.stdout.write(f"Private Superuser already exists: {admin_username}")
        else:
            self.stdout.write(
                "Skipping auto-creation of private Superuser (set ADMIN_SUPERUSER_PASSWORD or run `python manage.py createsuperuser`)."
            )
