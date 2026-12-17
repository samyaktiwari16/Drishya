from rest_framework import serializers
from django.utils import timezone
from decimal import Decimal
from .models import (
    QuestionOption,
    ReportCardRemark,
    StudentAnswer,
    Test,
    TestAttachment,
    TestAttempt,
    TestAuditLog,
    TestQuestion,
)
from Management.models import ClassSection, Subject, Timetable
from Teacher.models import TeacherProfile
from Student.models import StudentProfile
from .permissions import is_teacher_authorized_for_class_subject


# ==========================================
# OPTION SERIALIZERS
# ==========================================

class QuestionOptionTeacherSerializer(serializers.ModelSerializer):
    """Full option serializer for Teachers including the correct answer flag."""
    id = serializers.IntegerField(required=False)

    class Meta:
        model = QuestionOption
        fields = [
            "id",
            "order",
            "text",
            "image",
            "math_expression",
            "code_snippet",
            "is_correct",
        ]


class QuestionOptionStudentSerializer(serializers.ModelSerializer):
    """Student option serializer during test-taking. NEVER exposes is_correct."""
    class Meta:
        model = QuestionOption
        fields = [
            "id",
            "order",
            "text",
            "image",
            "math_expression",
            "code_snippet",
        ]


class QuestionOptionReviewSerializer(serializers.ModelSerializer):
    """Option serializer for post-test review once authorized."""
    class Meta:
        model = QuestionOption
        fields = [
            "id",
            "order",
            "text",
            "image",
            "math_expression",
            "code_snippet",
            "is_correct",
        ]


# ==========================================
# QUESTION SERIALIZERS
# ==========================================

class TestQuestionTeacherSerializer(serializers.ModelSerializer):
    """Full question serializer for teachers with answer keys and options."""
    id = serializers.IntegerField(required=False)
    options = QuestionOptionTeacherSerializer(many=True, required=False)

    class Meta:
        model = TestQuestion
        fields = [
            "id",
            "question_type",
            "order",
            "content",
            "image",
            "image_align",
            "code_snippet",
            "code_language",
            "math_expression",
            "marks",
            "negative_marks",
            "explanation",
            "match_pairs",
            "accepted_blanks",
            "numerical_answer",
            "numerical_tolerance",
            "accepted_keywords",
            "options",
        ]


class TestQuestionStudentSerializer(serializers.ModelSerializer):
    """
    Question serializer for students actively taking a test.
    Answer keys, solutions, and explanations are strictly omitted!
    """
    options = serializers.SerializerMethodField()
    match_pairs = serializers.SerializerMethodField()
    blanks_count = serializers.SerializerMethodField()

    class Meta:
        model = TestQuestion
        fields = [
            "id",
            "question_type",
            "order",
            "content",
            "image",
            "image_align",
            "code_snippet",
            "code_language",
            "math_expression",
            "marks",
            "negative_marks",
            "options",
            "match_pairs",
            "blanks_count",
        ]

    def get_blanks_count(self, obj):
        if obj.question_type == "FILL_BLANKS" and isinstance(obj.accepted_blanks, list):
            return max(1, len(obj.accepted_blanks))
        return 1

    def get_options(self, obj):
        options = obj.options.all().order_by("order")
        # If test randomized options is enabled:
        test = obj.test
        if test.randomize_options:
            options = list(options)
            import random
            random.seed(f"{obj.id}")
            random.shuffle(options)
        return QuestionOptionStudentSerializer(options, many=True).data

    def get_match_pairs(self, obj):
        if obj.question_type == "MATCH_FOLLOWING" and obj.match_pairs:
            # Return pairs with right-side shuffled so student can connect them
            left_items = [p.get("left") for p in obj.match_pairs if p.get("left")]
            right_items = [p.get("right") for p in obj.match_pairs if p.get("right")]
            import random
            shuffled_right = list(right_items)
            random.seed(f"match_{obj.id}")
            random.shuffle(shuffled_right)
            return {
                "left": left_items,
                "right": shuffled_right,
            }
        return None


class TestQuestionReviewSerializer(serializers.ModelSerializer):
    """Question serializer for review after results are released."""
    options = QuestionOptionReviewSerializer(many=True)

    class Meta:
        model = TestQuestion
        fields = [
            "id",
            "question_type",
            "order",
            "content",
            "image",
            "image_align",
            "code_snippet",
            "code_language",
            "math_expression",
            "marks",
            "negative_marks",
            "explanation",
            "match_pairs",
            "accepted_blanks",
            "numerical_answer",
            "numerical_tolerance",
            "accepted_keywords",
            "options",
        ]


# ==========================================
# TEST SERIALIZERS
# ==========================================

class TestTeacherDetailSerializer(serializers.ModelSerializer):
    """Complete test details for the Teacher Editor and Management."""
    questions = TestQuestionTeacherSerializer(many=True, read_only=True)
    class_section_name = serializers.CharField(source="class_section.__str__", read_only=True)
    subject_name = serializers.CharField(source="subject.name", read_only=True)
    subject_code = serializers.CharField(source="subject.code", read_only=True)
    teacher_name = serializers.CharField(source="teacher.user.get_full_name", read_only=True)
    questions_count = serializers.IntegerField(source="questions.count", read_only=True)
    submissions_count = serializers.SerializerMethodField()
    enrolled_count = serializers.SerializerMethodField()

    class Meta:
        model = Test
        fields = [
            "id",
            "title",
            "description",
            "class_section",
            "class_section_name",
            "subject",
            "subject_name",
            "subject_code",
            "teacher",
            "teacher_name",
            "timetable",
            "period_number",
            "test_date",
            "start_time",
            "end_time",
            "duration_minutes",
            "total_marks",
            "passing_marks",
            "instructions",
            "status",
            "randomize_questions",
            "randomize_options",
            "negative_marking",
            "auto_submit_on_expiry",
            "can_review_answers",
            "results_published",
            "created_at",
            "updated_at",
            "questions_count",
            "submissions_count",
            "enrolled_count",
            "questions",
        ]

    def get_submissions_count(self, obj):
        return obj.attempts.filter(status__in=["SUBMITTED", "EVALUATED", "TIMED_OUT"]).count()

    def get_enrolled_count(self, obj):
        return obj.class_section.students.filter(is_active=True).count()


class TestTeacherListSerializer(serializers.ModelSerializer):
    """Lightweight test summary for list views."""
    class_section_name = serializers.CharField(source="class_section.__str__", read_only=True)
    subject_name = serializers.CharField(source="subject.name", read_only=True)
    subject_code = serializers.CharField(source="subject.code", read_only=True)
    questions_count = serializers.IntegerField(source="questions.count", read_only=True)
    submissions_count = serializers.SerializerMethodField()
    evaluated_count = serializers.SerializerMethodField()
    enrolled_count = serializers.SerializerMethodField()

    class Meta:
        model = Test
        fields = [
            "id",
            "title",
            "description",
            "class_section",
            "class_section_name",
            "subject",
            "subject_name",
            "subject_code",
            "period_number",
            "test_date",
            "start_time",
            "end_time",
            "duration_minutes",
            "total_marks",
            "passing_marks",
            "status",
            "results_published",
            "questions_count",
            "submissions_count",
            "evaluated_count",
            "enrolled_count",
            "created_at",
        ]

    def get_submissions_count(self, obj):
        return obj.attempts.filter(status__in=["SUBMITTED", "EVALUATED", "TIMED_OUT"]).count()

    def get_evaluated_count(self, obj):
        return obj.attempts.filter(status="EVALUATED").count()

    def get_enrolled_count(self, obj):
        return obj.class_section.students.filter(is_active=True).count()


class TestCreateUpdateSerializer(serializers.ModelSerializer):
    """Serializer used by teachers to create or edit tests and their questions."""
    questions = TestQuestionTeacherSerializer(many=True, required=False)

    class Meta:
        model = Test
        fields = [
            "id",
            "title",
            "description",
            "class_section",
            "subject",
            "timetable",
            "period_number",
            "test_date",
            "start_time",
            "end_time",
            "duration_minutes",
            "total_marks",
            "passing_marks",
            "instructions",
            "status",
            "randomize_questions",
            "randomize_options",
            "negative_marking",
            "auto_submit_on_expiry",
            "can_review_answers",
            "results_published",
            "questions",
        ]

    def validate(self, attrs):
        request = self.context.get("request")
        teacher = getattr(request.user, "teacher_profile", None)

        if not teacher:
            raise serializers.ValidationError("Only authenticated teachers can create or edit tests.")

        class_section = attrs.get("class_section") or getattr(self.instance, "class_section", None)
        subject = attrs.get("subject") or getattr(self.instance, "subject", None)

        # Enforce subject and class allocation authorization!
        if not is_teacher_authorized_for_class_subject(teacher, class_section, subject):
            raise serializers.ValidationError(
                f"You are not authorized to teach subject '{subject.name}' for class '{class_section}'."
            )

        # Validate time logic
        start_time = attrs.get("start_time") or getattr(self.instance, "start_time", None)
        end_time = attrs.get("end_time") or getattr(self.instance, "end_time", None)
        if start_time and end_time and start_time >= end_time:
            raise serializers.ValidationError("End time must be after start time.")

        return attrs

    def create(self, validated_data):
        request = self.context.get("request")
        teacher = request.user.teacher_profile
        questions_data = validated_data.pop("questions", [])

        validated_data["teacher"] = teacher
        test = Test.objects.create(**validated_data)

        # Create questions & options
        self._save_questions(test, questions_data)
        test.recalculate_total_marks()

        # Audit log
        TestAuditLog.objects.create(
            test=test,
            action="CREATED",
            performed_by=request.user,
            details={"title": test.title, "questions_count": len(questions_data)}
        )

        return test

    def update(self, instance, validated_data):
        request = self.context.get("request")
        questions_data = validated_data.pop("questions", None)

        # Update test fields
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()

        # Update questions if provided
        if questions_data is not None:
            self._save_questions(instance, questions_data)
            instance.recalculate_total_marks()

        # Audit log
        TestAuditLog.objects.create(
            test=instance,
            action="UPDATED",
            performed_by=request.user,
            details={"status": instance.status}
        )

        return instance

    def _save_questions(self, test, questions_data):
        """Helper to create, update, or sync questions and their options."""
        existing_q_ids = set(test.questions.values_list("id", flat=True))
        incoming_q_ids = set()

        for idx, q_data in enumerate(questions_data, start=1):
            q_id = q_data.pop("id", None)
            options_data = q_data.pop("options", [])
            q_data["order"] = idx

            if q_id and q_id in existing_q_ids:
                question = TestQuestion.objects.get(id=q_id, test=test)
                for attr, val in q_data.items():
                    setattr(question, attr, val)
                question.save()
                incoming_q_ids.add(question.id)
            else:
                question = TestQuestion.objects.create(test=test, **q_data)
                incoming_q_ids.add(question.id)

            # Sync options
            existing_opt_ids = set(question.options.values_list("id", flat=True))
            incoming_opt_ids = set()

            for opt_idx, opt_data in enumerate(options_data, start=1):
                opt_id = opt_data.pop("id", None)
                opt_data["order"] = opt_idx

                if opt_id and opt_id in existing_opt_ids:
                    opt = QuestionOption.objects.get(id=opt_id, question=question)
                    for attr, val in opt_data.items():
                        setattr(opt, attr, val)
                    opt.save()
                    incoming_opt_ids.add(opt.id)
                else:
                    opt = QuestionOption.objects.create(question=question, **opt_data)
                    incoming_opt_ids.add(opt.id)

            # Delete removed options
            removed_opt_ids = existing_opt_ids - incoming_opt_ids
            if removed_opt_ids:
                question.options.filter(id__in=removed_opt_ids).delete()

        # Delete removed questions
        removed_q_ids = existing_q_ids - incoming_q_ids
        if removed_q_ids:
            test.questions.filter(id__in=removed_q_ids).delete()


# ==========================================
# STUDENT TEST SERIALIZERS
# ==========================================

class StudentTestListSerializer(serializers.ModelSerializer):
    """View of tests available for a student's class."""
    subject_name = serializers.CharField(source="subject.name", read_only=True)
    subject_code = serializers.CharField(source="subject.code", read_only=True)
    teacher_name = serializers.CharField(source="teacher.user.get_full_name", read_only=True)
    questions_count = serializers.IntegerField(source="questions.count", read_only=True)
    attempt_status = serializers.SerializerMethodField()
    attempt_id = serializers.SerializerMethodField()
    score = serializers.SerializerMethodField()
    is_expired = serializers.SerializerMethodField()

    class Meta:
        model = Test
        fields = [
            "id",
            "title",
            "description",
            "subject_name",
            "subject_code",
            "teacher_name",
            "period_number",
            "test_date",
            "start_time",
            "end_time",
            "duration_minutes",
            "total_marks",
            "passing_marks",
            "status",
            "results_published",
            "can_review_answers",
            "questions_count",
            "attempt_status",
            "attempt_id",
            "score",
            "is_expired",
        ]

    def get_is_expired(self, obj):
        from datetime import datetime
        from django.utils import timezone
        if obj.status in ["COMPLETED", "ARCHIVED"]:
            return True
        if obj.test_date and obj.end_time:
            end_dt = datetime.combine(obj.test_date, obj.end_time)
            if timezone.is_naive(end_dt):
                end_dt = timezone.make_aware(end_dt, timezone.get_current_timezone())
            return timezone.now() > end_dt
        return False

    def get_attempt_status(self, obj):
        student = self.context.get("student")
        if not student:
            return "NOT_STARTED"
        attempt = obj.attempts.filter(student=student).first()
        return attempt.status if attempt else "NOT_STARTED"

    def get_attempt_id(self, obj):
        student = self.context.get("student")
        if not student:
            return None
        attempt = obj.attempts.filter(student=student).first()
        return attempt.id if attempt else None

    def get_score(self, obj):
        student = self.context.get("student")
        if not student:
            return None
        attempt = obj.attempts.filter(student=student).first()
        if attempt and obj.results_published and attempt.status in ["SUBMITTED", "EVALUATED", "TIMED_OUT"]:
            return {
                "obtained": attempt.total_marks_obtained,
                "percentage": attempt.percentage,
                "passed": attempt.passed,
            }
        return None


class StudentTestTakeSerializer(serializers.ModelSerializer):
    """Serializer for the student test-taking interface."""
    subject_name = serializers.CharField(source="subject.name", read_only=True)
    subject_code = serializers.CharField(source="subject.code", read_only=True)
    questions = serializers.SerializerMethodField()
    attempt = serializers.SerializerMethodField()

    class Meta:
        model = Test
        fields = [
            "id",
            "title",
            "description",
            "subject_name",
            "subject_code",
            "duration_minutes",
            "total_marks",
            "instructions",
            "auto_submit_on_expiry",
            "questions",
            "attempt",
        ]

    def get_questions(self, obj):
        questions = obj.questions.all().order_by("order")
        if obj.randomize_questions:
            student = self.context.get("student")
            seed = f"{obj.id}_{student.id if student else 0}"
            import random
            q_list = list(questions)
            random.seed(seed)
            random.shuffle(q_list)
            return TestQuestionStudentSerializer(q_list, many=True).data
        return TestQuestionStudentSerializer(questions, many=True).data

    def get_attempt(self, obj):
        attempt = self.context.get("attempt")
        if not attempt:
            return None
        return {
            "id": attempt.id,
            "status": attempt.status,
            "started_at": attempt.started_at,
            "deadline": attempt.deadline,
        }


# ==========================================
# ATTEMPT & ANSWER SERIALIZERS
# ==========================================

class StudentAnswerSerializer(serializers.ModelSerializer):
    selected_option_ids = serializers.PrimaryKeyRelatedField(
        many=True,
        queryset=QuestionOption.objects.all(),
        source="selected_options",
        required=False
    )

    class Meta:
        model = StudentAnswer
        fields = [
            "id",
            "question",
            "selected_option_ids",
            "text_response",
            "numerical_response",
            "json_response",
            "saved_at",
        ]


class AnswerEvaluationSerializer(serializers.ModelSerializer):
    """Serializer for manual and auto evaluation of an answer."""
    question_content = serializers.CharField(source="question.content", read_only=True)
    question_type = serializers.CharField(source="question.question_type", read_only=True)
    question_marks = serializers.DecimalField(source="question.marks", max_digits=5, decimal_places=2, read_only=True)
    question_order = serializers.IntegerField(source="question.order", read_only=True)
    question_explanation = serializers.CharField(source="question.explanation", read_only=True)
    question_numerical_answer = serializers.DecimalField(source="question.numerical_answer", max_digits=12, decimal_places=4, read_only=True)
    question_numerical_tolerance = serializers.DecimalField(source="question.numerical_tolerance", max_digits=8, decimal_places=4, read_only=True)
    question_accepted_blanks = serializers.JSONField(source="question.accepted_blanks", read_only=True)
    question_match_pairs = serializers.JSONField(source="question.match_pairs", read_only=True)
    question_accepted_keywords = serializers.JSONField(source="question.accepted_keywords", read_only=True)
    selected_options = QuestionOptionTeacherSerializer(many=True, read_only=True)
    question_options = serializers.SerializerMethodField()
    selected_option_ids = serializers.SerializerMethodField()

    class Meta:
        model = StudentAnswer
        fields = [
            "id",
            "question",
            "question_order",
            "question_content",
            "question_type",
            "question_marks",
            "question_options",
            "question_explanation",
            "question_numerical_answer",
            "question_numerical_tolerance",
            "question_accepted_blanks",
            "question_match_pairs",
            "question_accepted_keywords",
            "selected_options",
            "selected_option_ids",
            "text_response",
            "numerical_response",
            "json_response",
            "is_auto_graded",
            "is_correct",
            "marks_awarded",
            "feedback",
            "saved_at",
        ]

    def get_question_options(self, obj):
        if not obj.question:
            return []
        return QuestionOptionTeacherSerializer(obj.question.options.all().order_by("order"), many=True).data

    def get_selected_option_ids(self, obj):
        return list(obj.selected_options.values_list("id", flat=True))


class TestAttemptDetailSerializer(serializers.ModelSerializer):
    """Full detail of student attempt for teacher grading and evaluation."""
    student_name = serializers.CharField(source="student.user.get_full_name", read_only=True)
    student_username = serializers.CharField(source="student.user.username", read_only=True)
    admission_number = serializers.CharField(source="student.admission_number", read_only=True)
    answers = AnswerEvaluationSerializer(many=True, read_only=True)
    all_questions_review = serializers.SerializerMethodField()
    test_title = serializers.CharField(source="test.title", read_only=True)
    test_total_marks = serializers.DecimalField(source="test.total_marks", max_digits=6, decimal_places=2, read_only=True)

    class Meta:
        model = TestAttempt
        fields = [
            "id",
            "test",
            "test_title",
            "test_total_marks",
            "student",
            "student_name",
            "student_username",
            "admission_number",
            "status",
            "started_at",
            "submitted_at",
            "deadline",
            "total_marks_obtained",
            "percentage",
            "passed",
            "evaluation_status",
            "overall_feedback",
            "answers",
            "all_questions_review",
        ]

    def get_all_questions_review(self, obj):
        """
        Returns full breakdown of every question in the test, showing student answers,
        options selected, and whether skipped/unanswered.
        """
        test_questions = obj.test.questions.all().order_by("order")
        existing_answers = {ans.question_id: ans for ans in obj.answers.all()}
        result = []
        for q in test_questions:
            ans = existing_answers.get(q.id)
            if ans:
                result.append(AnswerEvaluationSerializer(ans).data)
            else:
                result.append({
                    "id": f"unanswered_{q.id}",
                    "question": q.id,
                    "question_order": q.order,
                    "question_content": q.content,
                    "question_type": q.question_type,
                    "question_marks": str(q.marks),
                    "question_options": QuestionOptionTeacherSerializer(q.options.all().order_by("order"), many=True).data,
                    "question_explanation": q.explanation or "",
                    "question_numerical_answer": str(q.numerical_answer) if q.numerical_answer is not None else None,
                    "question_numerical_tolerance": str(q.numerical_tolerance) if q.numerical_tolerance is not None else None,
                    "question_accepted_blanks": q.accepted_blanks or [],
                    "question_match_pairs": q.match_pairs or [],
                    "question_accepted_keywords": q.accepted_keywords or [],
                    "selected_options": [],
                    "selected_option_ids": [],
                    "text_response": "",
                    "numerical_response": None,
                    "json_response": {},
                    "is_auto_graded": False,
                    "is_correct": False,
                    "marks_awarded": "0.00",
                    "feedback": "",
                    "saved_at": None,
                    "is_unanswered": True,
                })
        return result


class TestAuditLogSerializer(serializers.ModelSerializer):
    performed_by_name = serializers.CharField(source="performed_by.get_full_name", read_only=True)

    class Meta:
        model = TestAuditLog
        fields = [
            "id",
            "action",
            "performed_by",
            "performed_by_name",
            "timestamp",
            "details",
            "ip_address",
        ]


class ReportCardRemarkSerializer(serializers.ModelSerializer):
    student_id = serializers.IntegerField(source="student.id", read_only=True)
    student_name = serializers.SerializerMethodField()
    admission_number = serializers.CharField(source="student.admission_number", read_only=True)
    class_section = serializers.SerializerMethodField()
    created_by_name = serializers.SerializerMethodField()
    approved_by_name = serializers.SerializerMethodField()

    class Meta:
        model = ReportCardRemark
        fields = [
            "id",
            "student_id",
            "student_name",
            "admission_number",
            "class_section",
            "term_label",
            "stats_snapshot",
            "template_draft",
            "ai_polished_draft",
            "teacher_remark",
            "generation_mode",
            "status",
            "created_by_name",
            "approved_by_name",
            "approved_at",
            "published_at",
            "created_at",
            "updated_at",
        ]

    def get_student_name(self, obj):
        user = obj.student.user
        return (user.get_full_name() or "").strip() or user.username

    def get_class_section(self, obj):
        return str(obj.student.class_section) if obj.student.class_section else ""

    def get_created_by_name(self, obj):
        if not obj.created_by or not obj.created_by.user:
            return None
        return (obj.created_by.user.get_full_name() or "").strip() or obj.created_by.user.username

    def get_approved_by_name(self, obj):
        if not obj.approved_by:
            return None
        return (obj.approved_by.get_full_name() or "").strip() or obj.approved_by.username


class StudentPublishedRemarkSerializer(serializers.ModelSerializer):
    """Safe read-only serializer for Students: exposes ONLY approved/published remarks and verified stats."""
    approved_by_name = serializers.SerializerMethodField()

    class Meta:
        model = ReportCardRemark
        fields = [
            "id",
            "term_label",
            "teacher_remark",
            "stats_snapshot",
            "status",
            "approved_by_name",
            "published_at",
            "updated_at",
        ]

    def get_approved_by_name(self, obj):
        if not obj.approved_by:
            return "Class Instructor"
        return (obj.approved_by.get_full_name() or "").strip() or obj.approved_by.username
