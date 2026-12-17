import React, { useState, useEffect } from "react";
import {
  X,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Award,
  Clock,
  User,
  ShieldCheck,
  FileCheck2,
  Check,
  AlertTriangle,
  Sparkles,
  Save,
} from "lucide-react";

export default function StudentAnswerInspectionModal({
  isOpen,
  onClose,
  submissionDetail,
  onSaveEvaluation,
  readOnly = false,
}) {
  const [localSubmission, setLocalSubmission] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (submissionDetail) {
      setLocalSubmission(JSON.parse(JSON.stringify(submissionDetail)));
    }
  }, [submissionDetail]);

  if (!isOpen || !localSubmission) return null;

  // Use all_questions_review if present, else fallback to answers
  const questionsList =
    localSubmission.all_questions_review && localSubmission.all_questions_review.length > 0
      ? localSubmission.all_questions_review
      : localSubmission.answers || [];

  const handleMarkChange = (index, val) => {
    if (readOnly) return;
    const updated = [...questionsList];
    updated[index].marks_awarded = val;
    setLocalSubmission({
      ...localSubmission,
      answers: updated,
      all_questions_review: updated,
    });
  };

  const handleFeedbackChange = (index, val) => {
    if (readOnly) return;
    const updated = [...questionsList];
    updated[index].feedback = val;
    setLocalSubmission({
      ...localSubmission,
      answers: updated,
      all_questions_review: updated,
    });
  };

  const handleOverallFeedbackChange = (val) => {
    if (readOnly) return;
    setLocalSubmission({ ...localSubmission, overall_feedback: val });
  };

  const handleSave = async () => {
    if (readOnly || !onSaveEvaluation) return;
    setSaving(true);
    try {
      await onSaveEvaluation(localSubmission);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const isEvaluated = localSubmission.status === "EVALUATED";
  const isSubmitted = localSubmission.status === "SUBMITTED" || isEvaluated;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-4xl rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4 bg-slate-50/90 dark:bg-slate-950/80">
          <div className="flex items-center gap-3">
            <div className="size-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-600/30">
              <FileCheck2 size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {localSubmission.student_name}
                </h3>
                <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  {localSubmission.admission_number || localSubmission.student_username || "—"}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    isEvaluated
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                      : isSubmitted
                      ? "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300"
                      : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                  }`}
                >
                  {localSubmission.status}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {localSubmission.test_title} • Score:{" "}
                <strong className="text-emerald-600 dark:text-emerald-400">
                  {localSubmission.total_marks_obtained ?? "0.00"} / {localSubmission.test_total_marks || "—"}
                </strong>{" "}
                ({localSubmission.percentage ?? "0.0"}%)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!readOnly && onSaveEvaluation && (
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-3.5 py-1.5 text-xs font-bold hover:bg-emerald-500 shadow-sm disabled:opacity-50 transition-colors"
              >
                <Save size={14} />
                <span>{saving ? "Saving..." : "Save Evaluation"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="size-8 rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Overall Feedback Card */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
              Overall Teacher Feedback / Remarks
            </label>
            {readOnly ? (
              <p className="text-xs text-slate-600 dark:text-slate-300 italic">
                {localSubmission.overall_feedback || "No overall feedback recorded."}
              </p>
            ) : (
              <textarea
                rows={2}
                value={localSubmission.overall_feedback || ""}
                onChange={(e) => handleOverallFeedbackChange(e.target.value)}
                placeholder="Add overall remarks or encouragement for the student..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            )}
          </div>

          {/* Student Questions Breakdown */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Answer Sheet & Marked Options ({questionsList.length} Questions)
              </h4>
              <span className="text-[11px] text-slate-400">
                Submitted: {localSubmission.submitted_at ? new Date(localSubmission.submitted_at).toLocaleString() : "—"}
              </span>
            </div>

            {questionsList.map((item, idx) => {
              const qType = item.question_type;
              const isUnanswered = item.is_unanswered;
              const isCorrect = item.is_correct;
              const qOptions = item.question_options || [];
              const selectedIds = new Set(item.selected_option_ids || []);

              return (
                <div
                  key={item.id || idx}
                  className={`rounded-2xl border p-4 sm:p-5 space-y-3 text-xs transition-colors ${
                    isUnanswered
                      ? "border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40"
                      : isCorrect
                      ? "border-emerald-200 dark:border-emerald-900/40 bg-emerald-50/20 dark:bg-emerald-950/10"
                      : isCorrect === false
                      ? "border-rose-200 dark:border-rose-900/40 bg-rose-50/20 dark:bg-rose-950/10"
                      : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                  }`}
                >
                  {/* Question Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800/80">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900 dark:text-white text-sm">
                        Q{idx + 1}
                      </span>
                      <span className="px-2 py-0.5 rounded-md font-semibold text-[10px] bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60">
                        {qType?.replace(/_/g, " ")}
                      </span>
                      {isUnanswered ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500">
                          Not Attempted
                        </span>
                      ) : isCorrect ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          <CheckCircle2 size={12} /> Correct
                        </span>
                      ) : isCorrect === false ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">
                          <XCircle size={12} /> Incorrect
                        </span>
                      ) : null}
                    </div>

                    {/* Marks Award Widget */}
                    <div className="flex items-center gap-2 self-end sm:self-auto">
                      <span className="text-slate-500 font-semibold text-xs">Marks:</span>
                      {readOnly ? (
                        <span className="font-bold text-slate-900 dark:text-white px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                          {item.marks_awarded ?? "0.00"}
                        </span>
                      ) : (
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max={item.question_marks || 100}
                          value={item.marks_awarded ?? ""}
                          onChange={(e) => handleMarkChange(idx, e.target.value)}
                          className="w-18 rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1 text-xs font-bold text-center bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                        />
                      )}
                      <span className="text-slate-400 font-semibold">/ {item.question_marks || "1.00"}</span>
                    </div>
                  </div>

                  {/* Question Content */}
                  <div className="text-slate-800 dark:text-slate-200 font-medium text-xs sm:text-sm whitespace-pre-wrap">
                    {item.question_content}
                  </div>

                  {/* ANSWER BREAKDOWN DISPLAY BASED ON QUESTION TYPE */}

                  {/* 1. Multiple Choice / True-False Options */}
                  {(qType === "MCQ_SINGLE" || qType === "MCQ_MULTIPLE" || qType === "TRUE_FALSE") && (
                    <div className="space-y-2 pt-1">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                        Options & Student Selection:
                      </span>
                      <div className="grid gap-2">
                        {qOptions.map((opt) => {
                          const isStudentSelected = selectedIds.has(opt.id);
                          const isOptCorrect = opt.is_correct;

                          let borderCls = "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60";
                          if (isStudentSelected && isOptCorrect) {
                            borderCls = "border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100 font-semibold";
                          } else if (isStudentSelected && !isOptCorrect) {
                            borderCls = "border-rose-400 bg-rose-50/80 dark:bg-rose-950/40 text-rose-950 dark:text-rose-100 font-semibold";
                          } else if (isOptCorrect) {
                            borderCls = "border-emerald-300/80 bg-emerald-50/30 dark:bg-emerald-950/20 text-slate-800 dark:text-slate-200";
                          }

                          return (
                            <div
                              key={opt.id}
                              className={`flex items-center justify-between p-2.5 rounded-xl border text-xs transition-colors ${borderCls}`}
                            >
                              <div className="flex items-center gap-2">
                                <span className="size-5 rounded-md flex items-center justify-center font-bold text-[11px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                                  {String.fromCharCode(65 + (opt.order ? opt.order - 1 : 0))}
                                </span>
                                <span>{opt.text}</span>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0 ml-2">
                                {isStudentSelected && (
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                      isOptCorrect
                                        ? "bg-emerald-600 text-white"
                                        : "bg-rose-600 text-white"
                                    }`}
                                  >
                                    {isOptCorrect ? <Check size={11} /> : <X size={11} />}
                                    Marked by Student
                                  </span>
                                )}
                                {isOptCorrect && !isStudentSelected && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                    <Check size={11} /> Correct Answer
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 2. Numerical Answer */}
                  {qType === "NUMERICAL" && (
                    <div className="space-y-2 pt-1">
                      <div className="grid sm:grid-cols-2 gap-3">
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3">
                          <span className="text-[10px] font-bold uppercase text-slate-400 block mb-0.5">
                            Student Marked Answer
                          </span>
                          <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                            {item.numerical_response != null ? item.numerical_response : "No input provided"}
                          </span>
                        </div>
                        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20 p-3">
                          <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400 block mb-0.5">
                            Expected Answer Key
                          </span>
                          <span className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-300">
                            {item.question_numerical_answer || "—"}{" "}
                            {item.question_numerical_tolerance && (
                              <span className="text-xs font-normal text-slate-500">
                                (± {item.question_numerical_tolerance})
                              </span>
                            )}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 3. Fill in the Blanks */}
                  {qType === "FILL_BLANKS" && (
                    <div className="space-y-2 pt-1">
                      <div className="grid sm:grid-cols-2 gap-3">
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3">
                          <span className="text-[10px] font-bold uppercase text-slate-400 block mb-0.5">
                            Student Entered Text
                          </span>
                          <span className="font-medium text-slate-900 dark:text-white">
                            {Array.isArray(item.json_response?.blanks) && item.json_response.blanks.some((b) => String(b || "").trim())
                              ? item.json_response.blanks.map((b, i) => `Blank #${i + 1}: ${b || "—"}`).join(" | ")
                              : item.text_response || "No text provided"}
                          </span>
                        </div>
                        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20 p-3">
                          <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400 block mb-0.5">
                            Accepted Answer Keys
                          </span>
                          <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                            {Array.isArray(item.question_accepted_blanks)
                              ? item.question_accepted_blanks.map((b) => (Array.isArray(b) ? b.join(" / ") : String(b))).join(", ")
                              : JSON.stringify(item.question_accepted_blanks || "—")}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 4. Match the Following */}
                  {qType === "MATCH_FOLLOWING" && (() => {
                    const matchMap =
                      item.json_response?.matches && typeof item.json_response.matches === "object"
                        ? item.json_response.matches
                        : item.json_response && !("blanks" in item.json_response) && typeof item.json_response === "object"
                        ? item.json_response
                        : {};
                    const matchEntries = Object.entries(matchMap);
                    return (
                      <div className="space-y-2 pt-1">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Student Matched Pairs
                        </span>
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 p-3 font-mono text-xs">
                          {matchEntries.length > 0 ? (
                            <div className="space-y-1">
                              {matchEntries.map(([left, right], pIdx) => (
                                <div key={pIdx} className="flex items-center gap-2">
                                  <span className="font-bold text-slate-700 dark:text-slate-300">{left}</span>
                                  <span className="text-slate-400">➔</span>
                                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{String(right || "—")}</span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-slate-400 italic">No pairs matched.</span>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {/* 5. Short / Long Answer */}
                  {(qType === "SHORT_ANSWER" || qType === "LONG_ANSWER") && (
                    <div className="space-y-2 pt-1">
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 p-3">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                          Student Written Response:
                        </span>
                        <p className="text-xs sm:text-sm text-slate-900 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                          {item.text_response || <span className="text-slate-400 italic">No response submitted.</span>}
                        </p>
                      </div>

                      {item.question_accepted_keywords && item.question_accepted_keywords.length > 0 && (
                        <div className="text-[11px] text-slate-500">
                          <strong className="text-slate-700 dark:text-slate-300">Expected Keywords:</strong>{" "}
                          {Array.isArray(item.question_accepted_keywords)
                            ? item.question_accepted_keywords.join(", ")
                            : String(item.question_accepted_keywords)}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Teacher's Model Explanation if available */}
                  {item.question_explanation && (
                    <div className="rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-900/40 p-2.5 text-[11px] text-indigo-900 dark:text-indigo-200">
                      <strong className="block mb-0.5 text-indigo-700 dark:text-indigo-300">Solution Guide / Explanation:</strong>
                      {item.question_explanation}
                    </div>
                  )}

                  {/* Specific Question Feedback */}
                  {!readOnly ? (
                    <div className="pt-1">
                      <input
                        type="text"
                        value={item.feedback || ""}
                        onChange={(e) => handleFeedbackChange(idx, e.target.value)}
                        placeholder="Add specific remarks or feedback for this question..."
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      />
                    </div>
                  ) : item.feedback ? (
                    <div className="text-[11px] text-slate-500 italic">
                      <strong>Teacher Feedback:</strong> "{item.feedback}"
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 px-6 py-4 bg-slate-50/90 dark:bg-slate-950/80">
          <div className="text-xs text-slate-500">
            Total Marks:{" "}
            <strong className="text-slate-900 dark:text-white">
              {questionsList
                .reduce((sum, q) => sum + (parseFloat(q.marks_awarded) || 0), 0)
                .toFixed(2)}{" "}
              / {localSubmission.test_total_marks || "—"}
            </strong>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Close
            </button>
            {!readOnly && onSaveEvaluation && (
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-5 py-2 text-xs font-bold hover:bg-emerald-500 shadow-md shadow-emerald-600/25 disabled:opacity-50 transition-colors"
              >
                <Save size={14} />
                <span>{saving ? "Saving..." : "Save Evaluation"}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
