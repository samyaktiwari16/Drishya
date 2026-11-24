from django.contrib import admin
from .models import (
    Test,
    TestQuestion,
    QuestionOption,
    TestAttempt,
    StudentAnswer,
    TestAuditLog,
    TestAttachment,
)


class QuestionOptionInline(admin.TabularInline):
    model = QuestionOption
    extra = 2


@admin.register(Test)
class TestAdmin(admin.ModelAdmin):
    list_display = ("title", "class_section", "subject", "teacher", "test_date", "status", "total_marks")
    list_filter = ("status", "class_section", "subject", "test_date")
    search_fields = ("title", "description", "teacher__user__username")


@admin.register(TestQuestion)
class TestQuestionAdmin(admin.ModelAdmin):
    list_display = ("test", "order", "question_type", "marks", "negative_marks")
    list_filter = ("question_type", "test")
    inlines = [QuestionOptionInline]


@admin.register(TestAttempt)
class TestAttemptAdmin(admin.ModelAdmin):
    list_display = ("test", "student", "status", "total_marks_obtained", "percentage", "passed", "evaluation_status")
    list_filter = ("status", "evaluation_status", "passed")
    search_fields = ("student__user__username", "student__admission_number", "test__title")


@admin.register(StudentAnswer)
class StudentAnswerAdmin(admin.ModelAdmin):
    list_display = ("attempt", "question", "is_auto_graded", "is_correct", "marks_awarded")
    list_filter = ("is_auto_graded", "is_correct")


@admin.register(TestAuditLog)
class TestAuditLogAdmin(admin.ModelAdmin):
    list_display = ("test", "action", "performed_by", "timestamp")
    list_filter = ("action", "timestamp")


@admin.register(TestAttachment)
class TestAttachmentAdmin(admin.ModelAdmin):
    list_display = ("id", "test", "uploaded_at")
