from decimal import Decimal
from .models import StudentAnswer, QuestionOption


def grade_student_attempt(attempt):
    """
    Grades all auto-gradable questions for a submitted student test attempt.
    Updates each StudentAnswer with marks_awarded and is_correct.
    Then updates the TestAttempt total_marks_obtained and status.
    """
    test = attempt.test
    has_subjective_questions = False

    answers = attempt.answers.select_related("question").prefetch_related("selected_options").all()
    answered_q_ids = {ans.question_id: ans for ans in answers}

    # Ensure an answer object exists for every question in the test (even unattempted ones)
    for question in test.questions.all():
        if question.id not in answered_q_ids:
            ans = StudentAnswer.objects.create(attempt=attempt, question=question)
            answered_q_ids[question.id] = ans

    for question_id, ans in answered_q_ids.items():
        question = ans.question
        q_type = question.question_type
        marks = question.marks
        neg_marks = question.negative_marks if test.negative_marking else Decimal("0.00")

        if q_type in ["MCQ_SINGLE", "TRUE_FALSE"]:
            correct_opt = question.options.filter(is_correct=True).first()
            selected = ans.selected_options.first()

            if not selected:
                # Unattempted
                ans.is_auto_graded = True
                ans.is_correct = False
                ans.marks_awarded = Decimal("0.00")
            elif correct_opt and selected.id == correct_opt.id:
                ans.is_auto_graded = True
                ans.is_correct = True
                ans.marks_awarded = marks
            else:
                ans.is_auto_graded = True
                ans.is_correct = False
                ans.marks_awarded = -neg_marks

            ans.save()

        elif q_type == "MCQ_MULTIPLE":
            correct_opts = set(question.options.filter(is_correct=True).values_list("id", flat=True))
            selected_opts = set(ans.selected_options.values_list("id", flat=True))

            if not selected_opts:
                ans.is_auto_graded = True
                ans.is_correct = False
                ans.marks_awarded = Decimal("0.00")
            elif correct_opts == selected_opts:
                ans.is_auto_graded = True
                ans.is_correct = True
                ans.marks_awarded = marks
            else:
                # If student selected incorrect options and negative marking is on
                incorrect_selected = selected_opts - correct_opts
                if incorrect_selected and test.negative_marking:
                    ans.is_auto_graded = True
                    ans.is_correct = False
                    ans.marks_awarded = -neg_marks
                elif not incorrect_selected and selected_opts:
                    # Partial credit: fraction of correct selected
                    ratio = Decimal(len(selected_opts)) / Decimal(len(correct_opts))
                    ans.is_auto_graded = True
                    ans.is_correct = False
                    ans.marks_awarded = round(marks * ratio, 2)
                else:
                    ans.is_auto_graded = True
                    ans.is_correct = False
                    ans.marks_awarded = Decimal("0.00")

            ans.save()

        elif q_type == "NUMERICAL":
            if ans.numerical_response is not None and question.numerical_answer is not None:
                tolerance = question.numerical_tolerance or Decimal("0.00")
                diff = abs(ans.numerical_response - question.numerical_answer)
                if diff <= tolerance:
                    ans.is_auto_graded = True
                    ans.is_correct = True
                    ans.marks_awarded = marks
                else:
                    ans.is_auto_graded = True
                    ans.is_correct = False
                    ans.marks_awarded = -neg_marks
            else:
                ans.is_auto_graded = True
                ans.is_correct = False
                ans.marks_awarded = Decimal("0.00")

            ans.save()

        elif q_type == "FILL_BLANKS":
            accepted = question.accepted_blanks  # e.g. [["val1", "alt1"], ["val2"]]
            user_blanks = ans.json_response.get("blanks", [])
            if not user_blanks and ans.text_response:
                user_blanks = [b.strip() for b in ans.text_response.split(",")]

            if accepted and user_blanks:
                total_blanks = len(accepted)
                correct_count = 0
                for i, acc_item in enumerate(accepted):
                    if i < len(user_blanks):
                        user_val = str(user_blanks[i]).strip().lower()
                        # acc_item can be list of alternatives or single string
                        if isinstance(acc_item, list):
                            matches = [str(x).strip().lower() for x in acc_item]
                        else:
                            matches = [str(acc_item).strip().lower()]

                        if user_val in matches:
                            correct_count += 1

                if correct_count == total_blanks:
                    ans.is_auto_graded = True
                    ans.is_correct = True
                    ans.marks_awarded = marks
                elif correct_count > 0:
                    ans.is_auto_graded = True
                    ans.is_correct = False
                    ans.marks_awarded = round(marks * (Decimal(correct_count) / Decimal(total_blanks)), 2)
                else:
                    ans.is_auto_graded = True
                    ans.is_correct = False
                    ans.marks_awarded = -neg_marks
            else:
                ans.is_auto_graded = True
                ans.is_correct = False
                ans.marks_awarded = Decimal("0.00")

            ans.save()

        elif q_type == "MATCH_FOLLOWING":
            match_pairs = question.match_pairs  # [{'left': 'A', 'right': '1'}, ...]
            user_matches = ans.json_response.get("matches", {})  # {'A': '1', ...}

            if match_pairs and user_matches:
                total_pairs = len(match_pairs)
                correct_count = 0
                for pair in match_pairs:
                    left = str(pair.get("left", "")).strip()
                    expected_right = str(pair.get("right", "")).strip()
                    if user_matches.get(left) == expected_right:
                        correct_count += 1

                if correct_count == total_pairs:
                    ans.is_auto_graded = True
                    ans.is_correct = True
                    ans.marks_awarded = marks
                elif correct_count > 0:
                    ans.is_auto_graded = True
                    ans.is_correct = False
                    ans.marks_awarded = round(marks * (Decimal(correct_count) / Decimal(total_pairs)), 2)
                else:
                    ans.is_auto_graded = True
                    ans.is_correct = False
                    ans.marks_awarded = -neg_marks
            else:
                ans.is_auto_graded = True
                ans.is_correct = False
                ans.marks_awarded = Decimal("0.00")

            ans.save()

        elif q_type in ["SHORT_ANSWER", "LONG_ANSWER"]:
            # Check if teacher provided an answer or accepted keywords
            keywords = question.accepted_keywords or []
            if not keywords and question.explanation:
                # If teacher wrote an explanation or model answer, treat as accepted keyword/phrase
                clean_exp = question.explanation.strip()
                if len(clean_exp) > 0:
                    keywords = [clean_exp]

            user_text = (ans.text_response or "").strip().lower()

            if keywords and user_text:
                matched = 0
                total_kw = len(keywords)
                for kw in keywords:
                    kw_clean = str(kw).strip().lower()
                    if kw_clean in user_text:
                        matched += 1

                if matched == total_kw:
                    ans.is_auto_graded = True
                    ans.is_correct = True
                    ans.marks_awarded = marks
                elif matched > 0:
                    ans.is_auto_graded = True
                    ans.is_correct = False
                    ans.marks_awarded = round(marks * (Decimal(matched) / Decimal(total_kw)), 2)
                else:
                    ans.is_auto_graded = True
                    ans.is_correct = False
                    ans.marks_awarded = Decimal("0.00")
            elif not keywords:
                # Truly subjective without teacher answer/keywords
                has_subjective_questions = True
                ans.is_auto_graded = False
            else:
                # Student left it blank
                ans.is_auto_graded = True
                ans.is_correct = False
                ans.marks_awarded = Decimal("0.00")

            ans.save()

    # Update attempt score
    attempt.calculate_results()

    if not has_subjective_questions:
        attempt.status = "EVALUATED"
        attempt.evaluation_status = "COMPLETED"
    else:
        if attempt.status != "EVALUATED":
            attempt.status = "SUBMITTED"
        attempt.evaluation_status = "PENDING"

    attempt.save(update_fields=["status", "evaluation_status"])
    return attempt


def grade_all_test_attempts(test):
    """
    Grades/recalculates marks for all submitted, in-progress, or evaluated attempts of a test.
    Useful when teacher updates questions, options, or correct answers.
    """
    updated_count = 0
    for attempt in test.attempts.filter(status__in=["SUBMITTED", "EVALUATED", "TIMED_OUT"]):
        grade_student_attempt(attempt)
        updated_count += 1
    return updated_count
