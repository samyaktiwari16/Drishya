
from django.db import models
from Users.models import User, BaseProfile

class ManagementProfile(BaseProfile):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='management_profile')
    
    employee_id = models.CharField(max_length=50, unique=True)
    year_of_experience = models.PositiveIntegerField(default=0)
    qualification = models.CharField(max_length=100)

    MANAGEMENT_LEVEL_CHOICES = (
        ("HEAD", "Head Management"),
        ("STAFF", "Management Staff"),
    )

    management_level = models.CharField(
        max_length=10,
        choices=MANAGEMENT_LEVEL_CHOICES,
        default="STAFF"
    )

    joining_date = models.DateField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    profile_picture = models.ImageField(
        upload_to="Management/management_profile_pictures/",
        blank=True,
        null=True
    )

    def __str__(self):
        return f"Management: {self.user.username}"


class ClassSection(models.Model):

    STANDARD_CHOICES = (
        ("Nursery", "Nursery"),
        ("LKG", "LKG"),
        ("UKG", "UKG"),

        ("1st Grade", "1st Grade"),
        ("2nd Grade", "2nd Grade"),
        ("3rd Grade", "3rd Grade"),
        ("4th Grade", "4th Grade"),
        ("5th Grade", "5th Grade"),
        ("6th Grade", "6th Grade"),
        ("7th Grade", "7th Grade"),
        ("8th Grade", "8th Grade"),
        ("9th Grade", "9th Grade"),
        ("10th Grade", "10th Grade"),

        ("11th Grade PCMB", "11th Grade PCMB"),
        ("11th Grade PCB", "11th Grade PCB"),
        ("11th Grade PCM", "11th Grade PCM"),
        ("11th Grade Humanities", "11th Grade Humanities"),
        ("11th Grade Commerce", "11th Grade Commerce"),

        ("12th Grade PCMB", "12th Grade PCMB"),
        ("12th Grade PCB", "12th Grade PCB"),
        ("12th Grade PCM", "12th Grade PCM"),
        ("12th Grade Humanities", "12th Grade Humanities"),
        ("12th Grade Commerce", "12th Grade Commerce"),
    )

    standard = models.CharField(
        max_length=30,
        choices=STANDARD_CHOICES
    )

    section = models.CharField(
        max_length=5
    )
    is_active = models.BooleanField(default=True)

    class_teacher = models.ForeignKey(
        "Teacher.TeacherProfile",
        on_delete=models.PROTECT,
        related_name="class_section",
        null=True,
        blank=True,
        unique=True
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["standard", "section"],
                name="unique_standard_section"
            )
        ]
        ordering = ["standard", "section"]

    def __str__(self):
        return f"{self.standard} - {self.section}"
    

class Subject(models.Model):
    name = models.CharField(max_length=100, unique=True)
    code = models.CharField(max_length=20, unique=True)

    def __str__(self):
        return f"{self.code} - {self.name}"


# Allocation of teachers to class sections and subjects

class TeacherClassSubject(models.Model):

    teacher = models.ForeignKey(
        "Teacher.TeacherProfile",
        on_delete=models.PROTECT,
        related_name="class_subject_assignments"
    )

    class_section = models.ForeignKey(
        ClassSection,
        on_delete=models.PROTECT,
        related_name="teacher_subject_assignments"
    )

    subject = models.ForeignKey(
        Subject,
        on_delete=models.PROTECT,
        related_name="teacher_assignments"
    )

    created_at = models.DateTimeField(
        auto_now_add=True
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["teacher", "class_section", "subject"],
                name="unique_teacher_class_subject"
            )
        ]

    def __str__(self):
        return f"{self.teacher} - {self.class_section} - {self.subject}"

class Timetable(models.Model):

    DAYS = (
        ("MON", "Monday"),
        ("TUE", "Tuesday"),
        ("WED", "Wednesday"),
        ("THU", "Thursday"),
        ("FRI", "Friday"),
        ("SAT", "Saturday"),
    )

    class_section = models.ForeignKey(
        ClassSection,
        on_delete=models.PROTECT,
        related_name="timetables"
    )

    day = models.CharField(
        max_length=3,
        choices=DAYS
    )

    period = models.PositiveIntegerField()
    
    subject = models.ForeignKey(
        Subject,
        on_delete=models.PROTECT,
        related_name="timetable_entries"
    )

    teacher = models.ForeignKey(
        "Teacher.TeacherProfile",
        on_delete=models.PROTECT,
        related_name="timetable_entries"
    )
    
    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=[
                    "class_section",
                    "day",
                    "period"
                ],
                name="unique_class_section_day_period"
            ),
            models.UniqueConstraint(
                fields=[
                    "teacher", 
                    "day", 
                    "period"
                    ],
                name="unique_teacher_day_period"
            )   
        ]

    def __str__(self):
        return (
            f"{self.class_section} - "
            f"{self.day} - Period {self.period}"
        )


class Notice(models.Model):
    title = models.CharField(max_length=200)
    description = models.TextField()

    created_by = models.ForeignKey(
        ManagementProfile,
        on_delete=models.SET_NULL,
        null=True,
        related_name="notices"
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    is_active = models.BooleanField(default=True)

    def __str__(self):
        return self.title


class NoticeRead(models.Model):
    """Tracks per-user read status for school notices."""

    notice = models.ForeignKey(
        Notice,
        on_delete=models.CASCADE,
        related_name="reads",
    )
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="notice_reads",
    )
    read_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["notice", "user"],
                name="unique_notice_read_per_user",
            ),
        ]

    def __str__(self):
        return f"{self.user.username} read Notice #{self.notice_id}"