
from django.contrib.auth.models import AbstractUser
from django.db import models
from django.db.models import Q


# Only for authentication and role 
class User(AbstractUser):
    ROLE_CHOICES = (
        ('PRINCIPAL', 'Principal'),
        ('MANAGEMENT', 'Management'),
        ('TEACHER', 'Teacher'),
        ('LIBRARIAN', 'Librarian'),
        ('STUDENT', 'Student'),
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["role"],
                condition=Q(role="PRINCIPAL"),
                name="only_one_principal",
            ),
        ]

    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default='MANAGEMENT')

    def __str__(self):
        return f"{self.username} ({self.role})"

# This is for inheritance purpose 
class BaseProfile(models.Model):
    BLOOD_GROUP_CHOICES = (
        ('A+', 'A+'), ('A-', 'A-'),
        ('B+', 'B+'), ('B-', 'B-'),
        ('O+', 'O+'), ('O-', 'O-'),
        ('AB+', 'AB+'), ('AB-', 'AB-'),
    )
    
    blood_group = models.CharField(max_length=5, choices=BLOOD_GROUP_CHOICES, blank=True, null=True)
    dob = models.DateField(blank=True, null=True)
    gender = models.CharField(
        max_length=10, 
        choices=(('Male', 'Male'), ('Female', 'Female'), ('Other', 'Other')), 
        blank=True, 
        null=True
    )

    father_name = models.CharField(max_length=100, blank=True, null=True)
    mother_name = models.CharField(max_length=100, blank=True, null=True)
    
    address = models.TextField(blank=True, null=True)
    contact_number = models.CharField(max_length=15, blank=True, null=True)

    is_active = models.BooleanField(default=True)

    class Meta:
        abstract = True 