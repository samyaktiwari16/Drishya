
from django.db import models
from Users.models import User, BaseProfile

class StudentProfile(BaseProfile):
    user = models.OneToOneField(User, on_delete=models.PROTECT, related_name='student_profile')
    
    admission_number = models.CharField(max_length=50, unique=True)
    admission_date = models.DateField(auto_now_add=True)
   
    class_section = models.ForeignKey(
        "Management.ClassSection",
        on_delete=models.PROTECT,
        related_name="students"
    )

    emergency_contact_number = models.CharField(max_length=15, blank=True, default="")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    profile_picture = models.ImageField(
        upload_to="student_profile_pictures/",
        blank=True,
        null=True
    )
    
    def __str__(self):
        return f"Student: {self.user.username}"


class AssignmentSubmission(models.Model):

    assignment = models.ForeignKey(
        "Teacher.Assignment",
        on_delete=models.PROTECT,
        related_name="submissions"
    )

    student = models.ForeignKey(
        StudentProfile,
        on_delete=models.PROTECT,
        related_name="assignment_submissions"
    )

    file = models.FileField(
        upload_to="Student/assignments/submissions/",
        blank=True,
        null=True
    )
    notes = models.TextField(blank=True, default="")

    marks_obtained = models.DecimalField(
        max_digits=6,
        decimal_places=2,
        null=True,
        blank=True
    )
    max_marks = models.PositiveIntegerField(
        default=100
    )
    remarks = models.TextField(
        blank=True,
        default=""
    )
    graded_at = models.DateTimeField(
        null=True,
        blank=True
    )
    graded_by = models.ForeignKey(
        "Teacher.TeacherProfile",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="graded_submissions"
    )

    submitted_at = models.DateTimeField(
        auto_now_add=True
    )

    def __str__(self):
        return (
            f"{self.student.user.username} - "
            f"{self.assignment.title}"
        )