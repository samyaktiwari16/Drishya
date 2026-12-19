from django.db import models
from Users.models import User, BaseProfile


class PrincipalProfile(BaseProfile):
    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name="principal_profile",
    )
    employee_id = models.CharField(max_length=50, unique=True)
    year_of_experience = models.PositiveIntegerField(default=0)
    qualification = models.CharField(max_length=150, blank=True, default="Ph.D. Educational Leadership")
    joining_date = models.DateField()
    profile_picture = models.ImageField(
        upload_to="Principal/profile_pictures/",
        blank=True,
        null=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Principal Profile"
        verbose_name_plural = "Principal Profiles"

    def __str__(self):
        return f"Principal: {self.user.username} ({self.employee_id})"
