
from django.db import models
from django.core.validators import FileExtensionValidator

from Users.models import User, BaseProfile


class TeacherProfile(BaseProfile):

    user = models.OneToOneField(
        User,
        on_delete=models.PROTECT,
        related_name="teacher_profile"
    )

    employee_id = models.CharField(
        max_length=50,
        unique=True
    )

    year_of_experience = models.PositiveIntegerField(default=0)
    qualification = models.CharField(max_length=100)

    joining_date = models.DateField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    profile_picture = models.ImageField(
        upload_to="Teacher/teacher_profile_pictures/",
        blank=True,
        null=True
    )

    assigned_subjects = models.ManyToManyField(
        "Management.Subject",
        related_name="teachers",
        blank=True,
        help_text="Subjects that this teacher is qualified and assigned to teach"
    )

    assigned_classes = models.ManyToManyField(
        "Management.ClassSection",
        related_name="assigned_teachers",
        blank=True,
        help_text="Classes that this teacher is assigned to teach"
    )

    def is_assigned_to_class(self, class_section):
        """Checks whether this teacher is assigned to teach in the given class section."""
        if not class_section:
            return False
        class_id = getattr(class_section, "id", class_section)
        if self.assigned_classes.filter(id=class_id).exists():
            return True
        if hasattr(self, "class_section") and self.class_section.filter(id=class_id).exists():
            return True
        from Management.models import TeacherClassSubject
        return TeacherClassSubject.objects.filter(teacher=self, class_section_id=class_id).exists()

    def __str__(self):
        return f"Teacher: {self.user.username}"


class Assignment(models.Model):

    teacher = models.ForeignKey(
        TeacherProfile,
        on_delete=models.PROTECT,
        related_name="assignments"
    )

    subject = models.ForeignKey(
        "Management.Subject",
        on_delete=models.PROTECT,
        related_name="assignments"
    )

    class_section = models.ForeignKey(
        "Management.ClassSection",
        on_delete=models.PROTECT,
        related_name="assignments",
        null=True,
        blank=True
    )

    title = models.CharField(max_length=200)
    description = models.TextField()
    max_marks = models.PositiveIntegerField(default=100)

    due_date = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return (
            f"{self.title} - "
            f"{self.subject.name} - "
            f"{self.teacher.user.username}"
        )


class Test(models.Model):

    name = models.CharField(max_length=100)

    class_section = models.ForeignKey(
        "Management.ClassSection",
        on_delete=models.PROTECT,
        related_name="tests"
    )

    subject = models.ForeignKey(
        "Management.Subject",
        on_delete=models.PROTECT,
        related_name="tests"
    )

    total_marks = models.PositiveIntegerField()
    test_date = models.DateField()

    def __str__(self):
        return (
            f"{self.name} - "
            f"{self.class_section} - "
            f"{self.subject.name}"
        )


class TestMarks(models.Model):

    student = models.ForeignKey(
        "Student.StudentProfile",
        on_delete=models.PROTECT,
        related_name="test_marks"
    )

    test = models.ForeignKey(
        Test,
        on_delete=models.PROTECT,
        related_name="marks"
    )

    teacher = models.ForeignKey(
        TeacherProfile,
        on_delete=models.PROTECT,
        related_name="given_marks"
    )

    marks_obtained = models.DecimalField(
        max_digits=5,
        decimal_places=2
    )

    remarks = models.TextField(
        blank=True,
        default=""
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["student", "test"],
                name="unique_student_test_marks"
            )
        ]

    def __str__(self):
        return (
            f"{self.student} - "
            f"{self.test} - "
            f"{self.marks_obtained}"
        )


class StudyMaterial(models.Model):
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)

    teacher = models.ForeignKey(
        "Teacher.TeacherProfile",
        on_delete=models.PROTECT,
        related_name="study_materials"
    )

    class_section = models.ForeignKey(
        "Management.ClassSection",
        on_delete=models.PROTECT,
        related_name="study_materials"
    )

    subject = models.ForeignKey(
        "Management.Subject",
        on_delete=models.PROTECT,
        related_name="study_materials"
    )

    file = models.FileField(
        upload_to="study_materials/%Y/%m/",
        validators=[
            FileExtensionValidator(
                allowed_extensions=["pdf", "docx", "pptx", "txt"]
            )
        ]
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.title

