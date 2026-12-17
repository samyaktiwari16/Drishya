from django.db import models
from django.utils import timezone
from django.core.exceptions import ValidationError
from decimal import Decimal


class Test(models.Model):
    """
    Core Test & Examination model in Drishya.
    Managed by authorized Teachers, taken by Students of the assigned ClassSection.
    """
    STATUS_CHOICES = (
        ("DRAFT", "Draft"),
        ("SCHEDULED", "Scheduled"),
        ("PUBLISHED", "Published"),
        ("ONGOING", "Ongoing"),
        ("COMPLETED", "Completed"),
        ("ARCHIVED", "Archived"),
    )

    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")

    class_section = models.ForeignKey(
        "Management.ClassSection",
        on_delete=models.PROTECT,
        related_name="examination_tests",
        help_text="Class Section assigned to take this test"
    )

    subject = models.ForeignKey(
        "Management.Subject",
        on_delete=models.PROTECT,
        related_name="examination_tests",
        help_text="Subject of the examination"
    )

    teacher = models.ForeignKey(
        "Teacher.TeacherProfile",
        on_delete=models.PROTECT,
        related_name="created_examination_tests",
        help_text="Teacher authorized to create and evaluate this test"
    )

    timetable = models.ForeignKey(
        "Management.Timetable",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="examination_tests",
        help_text="Optional timetable slot linked to this test"
    )

    period_number = models.PositiveIntegerField(
        null=True,
        blank=True,
        help_text="Period number (1, 2, 3...) when test takes place"
    )

    test_date = models.DateField()
    start_time = models.TimeField()
    end_time = models.TimeField()
    duration_minutes = models.PositiveIntegerField(default=60)

    total_marks = models.DecimalField(max_digits=6, decimal_places=2, default=0.0)
    passing_marks = models.DecimalField(max_digits=6, decimal_places=2, default=0.0)

    instructions = models.TextField(blank=True, default="")

    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="DRAFT")

    randomize_questions = models.BooleanField(default=False)
    randomize_options = models.BooleanField(default=False)
    negative_marking = models.BooleanField(default=False)
    auto_submit_on_expiry = models.BooleanField(default=True)

    can_review_answers = models.BooleanField(
        default=False,
        help_text="Allow students to view correct answers and explanations after test submission"
    )
    results_published = models.BooleanField(
        default=False,
        help_text="Whether evaluated marks are visible to students"
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-test_date", "-start_time"]

    def __str__(self):
        return f"{self.title} - {self.class_section} ({self.subject.code})"

    def recalculate_total_marks(self):
        """Calculates total marks from all questions and updates total_marks."""
        total = self.questions.aggregate(sum_marks=models.Sum("marks"))["sum_marks"] or Decimal("0.00")
        self.total_marks = total
        self.save(update_fields=["total_marks"])
        return total


class TestQuestion(models.Model):
    QUESTION_TYPES = (
        ("MCQ_SINGLE", "Multiple Choice (Single Correct)"),
        ("MCQ_MULTIPLE", "Multiple Choice (Multiple Correct)"),
        ("TRUE_FALSE", "True / False"),
        ("SHORT_ANSWER", "Short Answer"),
        ("LONG_ANSWER", "Long Answer / Descriptive"),
        ("FILL_BLANKS", "Fill in the Blanks"),
        ("MATCH_FOLLOWING", "Match the Following"),
        ("NUMERICAL", "Numerical Answer"),
    )

    ALIGN_CHOICES = (
        ("left", "Left"),
        ("center", "Center"),
        ("right", "Right"),
    )

    test = models.ForeignKey(
        Test,
        on_delete=models.CASCADE,
        related_name="questions"
    )

    question_type = models.CharField(max_length=25, choices=QUESTION_TYPES, default="MCQ_SINGLE")
    order = models.PositiveIntegerField(default=1)

    content = models.TextField(help_text="Question text or formatted HTML document")

    image = models.ImageField(upload_to="tests/questions/", null=True, blank=True)
    image_align = models.CharField(max_length=20, choices=ALIGN_CHOICES, default="center")

    code_snippet = models.TextField(blank=True, default="")
    code_language = models.CharField(max_length=50, blank=True, default="python")

    math_expression = models.TextField(blank=True, default="")

    marks = models.DecimalField(max_digits=5, decimal_places=2, default=1.0)
    negative_marks = models.DecimalField(max_digits=5, decimal_places=2, default=0.0)

    explanation = models.TextField(blank=True, default="")

    # Specialized question keys
    match_pairs = models.JSONField(
        default=list,
        blank=True,
        help_text="List of left-right matching pairs: [{'id': 1, 'left': 'Key', 'right': 'Value'}]"
    )

    accepted_blanks = models.JSONField(
        default=list,
        blank=True,
        help_text="List of accepted answers for each blank position: [['blank1_val'], ['blank2_val']]"
    )

    numerical_answer = models.DecimalField(max_digits=12, decimal_places=4, null=True, blank=True)
    numerical_tolerance = models.DecimalField(max_digits=8, decimal_places=4, default=0.0)

    accepted_keywords = models.JSONField(
        default=list,
        blank=True,
        help_text="Key phrases or words expected in short answers for auto/guide marking"
    )

    class Meta:
        ordering = ["order", "id"]

    def __str__(self):
        return f"Q{self.order} ({self.get_question_type_display()}) - Test #{self.test_id}"


class QuestionOption(models.Model):
    """Option for MCQ and True/False questions."""
    question = models.ForeignKey(
        TestQuestion,
        on_delete=models.CASCADE,
        related_name="options"
    )

    order = models.PositiveIntegerField(default=1)
    text = models.TextField()

    image = models.ImageField(upload_to="tests/options/", null=True, blank=True)
    math_expression = models.TextField(blank=True, default="")
    code_snippet = models.TextField(blank=True, default="")

    is_correct = models.BooleanField(
        default=False,
        help_text="Whether this option is a correct answer"
    )

    class Meta:
        ordering = ["order", "id"]

    def __str__(self):
        return f"Option {self.order} for Q#{self.question_id}"


class TestAttempt(models.Model):
    """Represents a student's attempt of an assigned test."""
    STATUS_CHOICES = (
        ("IN_PROGRESS", "In Progress"),
        ("SUBMITTED", "Submitted"),
        ("EVALUATED", "Evaluated"),
        ("TIMED_OUT", "Timed Out"),
        ("REOPENED", "Reopened"),
    )

    EVAL_STATUS_CHOICES = (
        ("PENDING", "Pending"),
        ("IN_PROGRESS", "In Progress"),
        ("COMPLETED", "Completed"),
    )

    test = models.ForeignKey(
        Test,
        on_delete=models.PROTECT,
        related_name="attempts"
    )

    student = models.ForeignKey(
        "Student.StudentProfile",
        on_delete=models.PROTECT,
        related_name="test_attempts"
    )

    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="IN_PROGRESS")

    started_at = models.DateTimeField(auto_now_add=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    deadline = models.DateTimeField()

    total_marks_obtained = models.DecimalField(max_digits=6, decimal_places=2, default=0.0)
    percentage = models.DecimalField(max_digits=5, decimal_places=2, default=0.0)
    passed = models.BooleanField(default=False)

    evaluated_by = models.ForeignKey(
        "Teacher.TeacherProfile",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="evaluated_test_attempts"
    )
    evaluated_at = models.DateTimeField(null=True, blank=True)
    evaluation_status = models.CharField(max_length=20, choices=EVAL_STATUS_CHOICES, default="PENDING")

    overall_feedback = models.TextField(blank=True, default="")

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["test", "student"],
                name="unique_test_student_attempt"
            )
        ]
        ordering = ["-started_at"]

    def __str__(self):
        return f"{self.student.user.username} - {self.test.title} ({self.status})"

    def calculate_results(self):
        """Computes total marks obtained, percentage, and pass/fail from all answers."""
        total_obtained = Decimal("0.00")
        answers = self.answers.all()

        for ans in answers:
            total_obtained += ans.marks_awarded

        self.total_marks_obtained = max(Decimal("0.00"), total_obtained)

        if self.test.total_marks and self.test.total_marks > Decimal("0.00"):
            self.percentage = round((self.total_marks_obtained / self.test.total_marks) * Decimal("100.00"), 2)
        else:
            self.percentage = Decimal("0.00")

        self.passed = self.total_marks_obtained >= self.test.passing_marks
        self.save(update_fields=["total_marks_obtained", "percentage", "passed"])
        return self.total_marks_obtained


class StudentAnswer(models.Model):
    """A student's answer to a single test question."""
    attempt = models.ForeignKey(
        TestAttempt,
        on_delete=models.CASCADE,
        related_name="answers"
    )

    question = models.ForeignKey(
        TestQuestion,
        on_delete=models.PROTECT,
        related_name="student_answers"
    )

    selected_options = models.ManyToManyField(
        QuestionOption,
        blank=True,
        related_name="selected_in_answers"
    )

    text_response = models.TextField(blank=True, default="")
    numerical_response = models.DecimalField(max_digits=12, decimal_places=4, null=True, blank=True)
    json_response = models.JSONField(default=dict, blank=True)

    is_auto_graded = models.BooleanField(default=False)
    is_correct = models.BooleanField(null=True, blank=True)
    marks_awarded = models.DecimalField(max_digits=5, decimal_places=2, default=0.0)
    feedback = models.TextField(blank=True, default="")

    saved_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["attempt", "question"],
                name="unique_attempt_question_answer"
            )
        ]

    def __str__(self):
        return f"Answer for Q#{self.question_id} by Attempt #{self.attempt_id}"


class TestAuditLog(models.Model):
    """Audit log recording sensitive actions on tests (creation, scheduling, publishing, reopening, grade changes)."""
    test = models.ForeignKey(
        Test,
        on_delete=models.CASCADE,
        related_name="audit_logs"
    )

    action = models.CharField(max_length=50)
    performed_by = models.ForeignKey(
        "Users.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True
    )
    timestamp = models.DateTimeField(auto_now_add=True)
    details = models.JSONField(default=dict, blank=True)
    ip_address = models.CharField(max_length=50, blank=True, default="")

    class Meta:
        ordering = ["-timestamp"]

    def __str__(self):
        return f"[{self.timestamp}] {self.action} on Test #{self.test_id} by {self.performed_by}"


class TestAttachment(models.Model):
    """Secure uploaded media attachment for tests, questions, and options."""
    test = models.ForeignKey(
        Test,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="attachments"
    )
    file = models.ImageField(upload_to="tests/media/")
    uploaded_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Attachment #{self.id} for Test #{self.test_id}"


class ReportCardRemark(models.Model):
    """
    Stores template-generated, optionally LLM-polished, and teacher-approved
    report-card narrative remarks for a student's term performance.
    Nothing is exposed to students until explicitly approved & published by a teacher.
    """
    GENERATION_MODE_CHOICES = (
        ("TEMPLATE", "Deterministic Template"),
        ("LLM_POLISHED", "Template + LLM Polish"),
        ("TEACHER_EDITED", "Teacher Edited"),
    )

    STATUS_CHOICES = (
        ("DRAFT", "Draft"),
        ("APPROVED", "Approved"),
        ("PUBLISHED", "Published"),
    )

    student = models.ForeignKey(
        "Student.StudentProfile",
        on_delete=models.CASCADE,
        related_name="report_card_remarks",
    )
    term_label = models.CharField(max_length=80, default="Current Term")

    stats_snapshot = models.JSONField(default=dict, blank=True)
    template_draft = models.TextField(blank=True, default="")
    ai_polished_draft = models.TextField(blank=True, default="")
    teacher_remark = models.TextField(blank=True, default="")

    generation_mode = models.CharField(
        max_length=20,
        choices=GENERATION_MODE_CHOICES,
        default="TEMPLATE",
    )
    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default="DRAFT",
    )

    created_by = models.ForeignKey(
        "Teacher.TeacherProfile",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="authored_report_remarks",
    )
    approved_by = models.ForeignKey(
        "Users.User",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="approved_report_remarks",
    )
    approved_at = models.DateTimeField(null=True, blank=True)
    published_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["student", "term_label"],
                name="unique_student_term_report_remark",
            )
        ]
        ordering = ["-updated_at"]

    def __str__(self):
        return f"Remark: {self.student.user.username} ({self.term_label}) [{self.status}]"
