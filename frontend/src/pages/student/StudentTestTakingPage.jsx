import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Clock,
  CheckCircle2,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Flag,
  RotateCcw,
  Send,
  BookOpen,
  Award,
  Sparkles,
  ShieldCheck,
  Check,
  X,
  Code,
  Layers,
  ArrowRight,
  CloudCheck,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import examinationsApi from "../../services/examinationsApi";
import { LoadingSpinner } from "../../components/UIComponents";
import ThemeToggle from "../../components/ThemeToggle";

export default function StudentTestTakingPage() {
  const { testId } = useParams();
  const navigate = useNavigate();

  // Test & Attempt State
  const [testData, setTestData] = useState(null);
  const [attemptData, setAttemptData] = useState(null);
  const [loading, setLoading] = useState(true);

  // Active question index (0-based)
  const [currentIndex, setCurrentIndex] = useState(0);

  // Student Answers Store: { [question_id]: { selected_option_ids: [], text_response: "", numerical_response: null, json_response: {}, marked_for_review: false } }
  const [answers, setAnswers] = useState({});
  const [saveStatus, setSaveStatus] = useState("SAVED"); // SAVED, SAVING, ERROR

  // Real-time Timer State
  const [secondsRemaining, setSecondsRemaining] = useState(null);
  const timerIntervalRef = useRef(null);

  // Submit confirmation modal
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState(null);

  // Debounce ref for saving
  const saveTimeoutRef = useRef(null);
  const autoSubmittedRef = useRef(false);
  const attemptDataRef = useRef(null);
  const testDataRef = useRef(null);
  const answersRef = useRef({});

  // Synchronize state to refs to prevent stale closures
  useEffect(() => {
    attemptDataRef.current = attemptData;
  }, [attemptData]);
  useEffect(() => {
    testDataRef.current = testData;
  }, [testData]);
  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  // Load test taking data
  useEffect(() => {
    loadTestTakeData();
    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, [testId]);

  const loadTestTakeData = async () => {
    setLoading(true);
    try {
      // 1. Get current attempt details and questions
      let res = await examinationsApi.getCurrentAttempt(testId);
      let data = res.data;

      // Fallback: If attempt is null or not started, start or resume attempt
      if (!data?.attempt && !data?.attempt_id) {
        const startRes = await examinationsApi.startOrResumeAttempt(testId);
        data = startRes.data;
      }

      const test = data?.test || data;
      setTestData(test);

      const attempt = data?.attempt || test?.attempt || {
        id: data?.attempt_id || test?.attempt_id,
        status: data?.status || test?.status || "IN_PROGRESS",
        deadline: data?.deadline || test?.deadline,
        remaining_seconds: data?.remaining_seconds ?? test?.remaining_seconds,
        saved_answers: data?.saved_answers ?? test?.saved_answers,
      };
      setAttemptData(attempt);

      // If already submitted
      if (attempt.status === "SUBMITTED" || attempt.status === "EVALUATED" || attempt.status === "TIMED_OUT") {
        toast.info("This test attempt has already been submitted.");
        navigate(`/student/examinations`);
        return;
      }

      // Calculate remaining seconds from attempt deadline
      const deadline = new Date(attempt.deadline).getTime();
      const now = Date.now();
      let diffSecs = Math.max(0, Math.floor((deadline - now) / 1000));
      if ((isNaN(diffSecs) || diffSecs <= 0) && attempt.status === "IN_PROGRESS") {
        diffSecs = (test.duration_minutes || 30) * 60;
      }
      setSecondsRemaining(diffSecs);

      // Load any existing answers from the server
      const initialAnswers = {};
      (test.questions || []).forEach((q) => {
        initialAnswers[q.id] = {
          selected_option_ids: [],
          text_response: "",
          numerical_response: "",
          json_response: q.question_type === "MATCH_FOLLOWING" ? { matches: {} } : q.question_type === "FILL_BLANKS" ? { blanks: [] } : {},
          marked_for_review: false,
        };
      });

      // If existing answers were returned (supports both array and object format)
      if (attempt.saved_answers) {
        if (Array.isArray(attempt.saved_answers)) {
          attempt.saved_answers.forEach((ans) => {
            if (initialAnswers[ans.question_id]) {
              initialAnswers[ans.question_id] = {
                selected_option_ids: ans.selected_option_ids || [],
                text_response: ans.text_response || "",
                numerical_response: ans.numerical_response ?? "",
                json_response: ans.json_response || {},
                marked_for_review: ans.marked_for_review || false,
              };
            }
          });
        } else if (typeof attempt.saved_answers === "object") {
          Object.entries(attempt.saved_answers).forEach(([qId, ans]) => {
            if (initialAnswers[qId]) {
              initialAnswers[qId] = {
                selected_option_ids: ans.selected_option_ids || [],
                text_response: ans.text_response || "",
                numerical_response: ans.numerical_response ?? "",
                json_response: ans.json_response || {},
                marked_for_review: ans.marked_for_review || false,
              };
            }
          });
        }
      }

      setAnswers(initialAnswers);
    } catch (err) {
      toast.error("Failed to load test attempt. Redirecting...");
      navigate("/student/examinations");
    } finally {
      setLoading(false);
    }
  };

  // Auto-submit when time expires
  const handleAutoSubmitOnTimeout = useCallback(async () => {
    if (autoSubmittedRef.current) return;
    autoSubmittedRef.current = true;

    const currentAttempt = attemptDataRef.current;
    const currentTest = testDataRef.current;

    if (!currentAttempt) return;

    // Check if auto_submit_on_expiry is specifically disabled
    const isAutoSubmitEnabled = currentTest?.auto_submit_on_expiry !== false;

    if (!isAutoSubmitEnabled) {
      toast.warning("Time has expired! Auto-submit is turned off for this test. Please submit your answers.");
      return;
    }

    toast.warning("Time expired! Your test is being automatically submitted.");

    // Flush any pending debounced answer directly from latest refs before submitting
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = null;
    }

    setSubmitting(true);
    try {
      const latestAnswers = answersRef.current || {};
      const allAnswersPayload = Object.entries(latestAnswers).map(([qId, ansObj]) => ({
        question_id: Number(qId),
        selected_option_ids: ansObj?.selected_option_ids || [],
        text_response: ansObj?.text_response || "",
        numerical_response: ansObj?.numerical_response !== "" ? ansObj?.numerical_response : null,
        json_response: ansObj?.json_response || {},
      }));
      if (allAnswersPayload.length > 0) {
        await examinationsApi.saveAnswer(currentAttempt.id, { answers: allAnswersPayload }).catch(() => {});
      }

      const subRes = await examinationsApi.submitAttempt(currentAttempt.id);
      setSubmittedResult({
        timedOut: true,
        message: subRes.data?.message || "Your time expired. Your test has been automatically submitted and recorded.",
      });
    } catch (err) {
      const alreadyDone = err.response?.data?.already_submitted;
      if (alreadyDone) {
        setSubmittedResult({
          timedOut: true,
          message: "Your time expired. Your answers have been recorded.",
        });
      } else {
        autoSubmittedRef.current = false;
        toast.error(err.response?.data?.error || "Auto-submit could not complete. Please click Submit Test.");
      }
    } finally {
      setSubmitting(false);
    }
  }, []);

  // Timer Countdown Effect based on Server Deadline
  useEffect(() => {
    if (!attemptData?.deadline) return;

    const deadlineMs = new Date(attemptData.deadline).getTime();
    if (isNaN(deadlineMs)) return;

    const updateTimer = () => {
      const now = Date.now();
      const diffSecs = Math.max(0, Math.floor((deadlineMs - now) / 1000));
      setSecondsRemaining(diffSecs);

      if (diffSecs <= 0 && !autoSubmittedRef.current) {
        if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
        handleAutoSubmitOnTimeout();
      }
    };

    updateTimer();
    timerIntervalRef.current = setInterval(updateTimer, 1000);

    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, [attemptData?.deadline, handleAutoSubmitOnTimeout]);

  // Auto-save answer to server
  const saveAnswerToServer = useCallback(
    async (questionId, answerObj) => {
      if (!attemptData) return;
      setSaveStatus("SAVING");
      try {
        await examinationsApi.saveAnswer(attemptData.id, {
          question_id: questionId,
          selected_option_ids: answerObj.selected_option_ids || [],
          text_response: answerObj.text_response || "",
          numerical_response: answerObj.numerical_response !== "" ? answerObj.numerical_response : null,
          json_response: answerObj.json_response || {},
        });
        setSaveStatus("SAVED");
      } catch (err) {
        setSaveStatus("ERROR");
      }
    },
    [attemptData]
  );

  // Update Answer Handler
  const updateAnswer = (questionId, patch) => {
    setAnswers((prev) => {
      const current = prev[questionId] || {};
      const updated = { ...current, ...patch };

      // Debounce saving for text / numerical
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = setTimeout(() => {
        saveAnswerToServer(questionId, updated);
      }, 500);

      return {
        ...prev,
        [questionId]: updated,
      };
    });
  };

  // Immediate save for clicks (MCQ, True/False, Clear)
  const updateAnswerImmediate = (questionId, patch) => {
    setAnswers((prev) => {
      const current = prev[questionId] || {};
      const updated = { ...current, ...patch };
      saveAnswerToServer(questionId, updated);
      return {
        ...prev,
        [questionId]: updated,
      };
    });
  };

  // Toggle Mark for Review
  const toggleMarkForReview = (questionId) => {
    setAnswers((prev) => {
      const current = prev[questionId] || {};
      return {
        ...prev,
        [questionId]: {
          ...current,
          marked_for_review: !current.marked_for_review,
        },
      };
    });
  };

  // Clear Answer for Current Question
  const handleClearCurrentAnswer = () => {
    const q = testData?.questions?.[currentIndex];
    if (!q) return;
    updateAnswerImmediate(q.id, {
      selected_option_ids: [],
      text_response: "",
      numerical_response: "",
      json_response: q.question_type === "MATCH_FOLLOWING" ? { matches: {} } : q.question_type === "FILL_BLANKS" ? { blanks: [] } : {},
    });
  };

  // Submit Final Attempt
  const handleFinalSubmit = async () => {
    if (!attemptData) return;
    setSubmitting(true);
    try {
      const res = await examinationsApi.submitAttempt(attemptData.id);
      setSubmitModalOpen(false);
      setSubmittedResult({
        timedOut: false,
        message: "Test submitted successfully! Your answers have been recorded.",
      });
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to submit test.");
    } finally {
      setSubmitting(false);
    }
  };

  // Format Timer
  const formattedTimer = useMemo(() => {
    if (secondsRemaining === null) return "--:--";
    const hrs = Math.floor(secondsRemaining / 3600);
    const mins = Math.floor((secondsRemaining % 3600) / 60);
    const secs = secondsRemaining % 60;

    const pad = (n) => (n < 10 ? `0${n}` : `${n}`);
    if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
    return `${pad(mins)}:${pad(secs)}`;
  }, [secondsRemaining]);

  // Statistics
  const questions = testData?.questions || [];
  const currentQuestion = questions[currentIndex] || null;

  const answeredCount = useMemo(() => {
    return questions.filter((q) => {
      const ans = answers[q.id];
      if (!ans) return false;
      if (ans.selected_option_ids && ans.selected_option_ids.length > 0) return true;
      if (ans.text_response && ans.text_response.trim()) return true;
      if (ans.numerical_response !== "" && ans.numerical_response !== null && ans.numerical_response !== undefined) return true;
      if (ans.json_response?.matches && Object.keys(ans.json_response.matches).length > 0) return true;
      if (ans.json_response?.blanks && ans.json_response.blanks.some((b) => b && b.trim())) return true;
      return false;
    }).length;
  }, [questions, answers]);

  const markedCount = useMemo(() => {
    return questions.filter((q) => answers[q.id]?.marked_for_review).length;
  }, [questions, answers]);

  const unansweredCount = questions.length - answeredCount;

  // Status helper for palette
  const getQuestionPaletteStatus = (qId) => {
    const ans = answers[qId];
    const isAnswered =
      (ans?.selected_option_ids && ans.selected_option_ids.length > 0) ||
      (ans?.text_response && ans.text_response.trim()) ||
      (ans?.numerical_response !== "" && ans.numerical_response !== null && ans.numerical_response !== undefined) ||
      (ans?.json_response?.matches && Object.keys(ans.json_response.matches).length > 0) ||
      (ans?.json_response?.blanks && ans.json_response.blanks.some((b) => b && b.trim()));

    const isMarked = ans?.marked_for_review;

    if (isMarked && isAnswered) return "marked-answered";
    if (isMarked) return "marked";
    if (isAnswered) return "answered";
    return "unanswered";
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-white">
        <LoadingSpinner text="Preparing secure test environment..." />
      </div>
    );
  }

  // Submitted Completion Screen
  if (submittedResult) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 text-white selection:bg-emerald-500">
        <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900/90 p-8 text-center space-y-6 shadow-2xl animate-in zoom-in-95 duration-200">
          <div className="mx-auto flex size-20 items-center justify-center rounded-3xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shadow-lg shadow-emerald-500/10">
            <Sparkles size={40} />
          </div>

          <div>
            <h2 className="text-2xl font-black tracking-tight text-white">
              {submittedResult.timedOut ? "Test Window Concluded" : "Test Submitted Successfully!"}
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-slate-400 leading-relaxed">
              {submittedResult.message}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4 grid grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-slate-500 block uppercase text-[10px] font-bold">Answered Questions</span>
              <span className="text-base font-bold text-emerald-400">
                {answeredCount} / {questions.length}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block uppercase text-[10px] font-bold">Evaluation Status</span>
              <span className="text-base font-bold text-teal-400">Processing</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate("/student/examinations")}
            className="w-full rounded-xl bg-linear-to-r from-emerald-600 to-teal-600 py-3 text-xs font-bold text-white shadow-md shadow-emerald-600/30 hover:from-emerald-500 hover:to-teal-500 transition-all"
          >
            Return to My Examinations
          </button>
        </div>
      </div>
    );
  }

  const currentAns = currentQuestion ? answers[currentQuestion.id] : null;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 flex flex-col transition-colors selection:bg-emerald-500 selection:text-white">
      {/* Top Fixed Examination Header */}
      <header className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md px-4 sm:px-8 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="size-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold text-sm shadow-md shadow-emerald-600/30">
            <BookOpen size={18} />
          </div>
          <div>
            <h1 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate max-w-xs sm:max-w-md">
              {testData.title}
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {testData.subject_name} ({testData.subject_code}) • {questions.length} Questions
            </p>
          </div>
        </div>

        {/* Center / Right: Countdown Timer & Save Cloud */}
        <div className="flex items-center gap-3 sm:gap-4">
          {/* Cloud Auto-save Status */}
          <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
            {saveStatus === "SAVING" ? (
              <>
                <RefreshCw size={13} className="animate-spin text-teal-500" />
                <span>Saving answer...</span>
              </>
            ) : saveStatus === "SAVED" ? (
              <>
                <Check size={14} className="text-emerald-500" />
                <span>Saved</span>
              </>
            ) : (
              <span className="text-rose-500">Unsaved changes</span>
            )}
          </div>

          {/* Real-time Countdown Timer */}
          <div
            className={`flex items-center gap-2 rounded-2xl px-3.5 py-1.5 font-mono text-sm sm:text-base font-black border transition-all ${
              secondsRemaining <= 60
                ? "border-rose-500 bg-rose-500/10 text-rose-500 animate-pulse"
                : secondsRemaining <= 300
                ? "border-amber-500 bg-amber-500/10 text-amber-500"
                : "border-emerald-500/50 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400"
            }`}
          >
            <Clock size={16} />
            <span>{formattedTimer}</span>
          </div>

          <ThemeToggle compact />

          {/* Submit Test Button */}
          <button
            type="button"
            onClick={() => setSubmitModalOpen(true)}
            className="flex items-center gap-1.5 rounded-xl bg-linear-to-r from-emerald-600 to-teal-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-emerald-600/30 hover:from-emerald-500 hover:to-teal-500 transition-all hover:scale-[1.02]"
          >
            <Send size={14} />
            <span className="hidden sm:inline">Submit Test</span>
          </button>
        </div>
      </header>

      {/* Main Examination Workspace */}
      <div className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 flex flex-col lg:flex-row gap-6">
        {/* Left Column: Active Question Workspace */}
        <div className="flex-1 flex flex-col justify-between rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-8 shadow-xs">
          {currentQuestion ? (
            <div className="space-y-6">
              {/* Question Navigation Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <span className="size-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold text-sm flex items-center justify-center">
                    Q{currentIndex + 1}
                  </span>
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    of {questions.length} Questions
                  </span>
                  <span className="rounded-lg bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800">
                    {currentQuestion.question_type.replace(/_/g, " ")}
                  </span>
                </div>

                <div className="flex items-center gap-2 text-xs font-bold">
                  <span className="text-emerald-600 dark:text-emerald-400">+{currentQuestion.marks} Marks</span>
                  {testData.negative_marking && (
                    <span className="text-rose-500">-{currentQuestion.negative_marks} Neg</span>
                  )}
                </div>
              </div>

              {/* Question Statement */}
              <div className="space-y-3">
                <p className="text-sm sm:text-base font-semibold leading-relaxed text-slate-900 dark:text-white">
                  {currentQuestion.content}
                </p>

                {/* Optional Image */}
                {currentQuestion.image && (
                  <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 max-h-72 flex items-center justify-center bg-slate-50 dark:bg-slate-950">
                    <img
                      src={currentQuestion.image}
                      alt="Question Illustration"
                      className="max-h-72 object-contain"
                    />
                  </div>
                )}

                {/* Code Snippet */}
                {currentQuestion.code_snippet && (
                  <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4 font-mono text-xs text-emerald-400 overflow-x-auto shadow-inner">
                    <pre>{currentQuestion.code_snippet}</pre>
                  </div>
                )}

                {/* Math Expression */}
                {currentQuestion.math_expression && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3 font-mono text-xs text-slate-800 dark:text-slate-200">
                    Formula: {currentQuestion.math_expression}
                  </div>
                )}
              </div>

              {/* Interactive Inputs by Question Type */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                {/* 1. MCQ SINGLE & TRUE/FALSE */}
                {(currentQuestion.question_type === "MCQ_SINGLE" ||
                  currentQuestion.question_type === "TRUE_FALSE") && (
                  <div className="space-y-2.5">
                    {(currentQuestion.options || []).map((opt, idx) => {
                      const isSelected = currentAns?.selected_option_ids?.includes(opt.id);

                      return (
                        <div
                          key={opt.id}
                          onClick={() => updateAnswerImmediate(currentQuestion.id, { selected_option_ids: [opt.id] })}
                          className={`flex items-center gap-3 p-3.5 sm:p-4 rounded-2xl border cursor-pointer transition-all ${
                            isSelected
                              ? "border-emerald-500 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200 shadow-xs font-semibold"
                              : "border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700/60 hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                          }`}
                        >
                          <div
                            className={`size-6 rounded-full border flex items-center justify-center font-bold text-xs shrink-0 transition-colors ${
                              isSelected
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-slate-300 text-slate-500 dark:border-slate-700"
                            }`}
                          >
                            {String.fromCharCode(65 + idx)}
                          </div>
                          <span className="text-xs sm:text-sm">{opt.text}</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* 2. MCQ MULTIPLE */}
                {currentQuestion.question_type === "MCQ_MULTIPLE" && (
                  <div className="space-y-2.5">
                    <p className="text-[11px] text-slate-400 font-semibold mb-1">
                      Choose all correct options:
                    </p>
                    {(currentQuestion.options || []).map((opt, idx) => {
                      const isSelected = currentAns?.selected_option_ids?.includes(opt.id);

                      return (
                        <div
                          key={opt.id}
                          onClick={() => {
                            const cur = currentAns?.selected_option_ids || [];
                            const updated = isSelected ? cur.filter((id) => id !== opt.id) : [...cur, opt.id];
                            updateAnswerImmediate(currentQuestion.id, { selected_option_ids: updated });
                          }}
                          className={`flex items-center gap-3 p-3.5 sm:p-4 rounded-2xl border cursor-pointer transition-all ${
                            isSelected
                              ? "border-emerald-500 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200 shadow-xs font-semibold"
                              : "border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700/60 hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                          }`}
                        >
                          <div
                            className={`size-6 rounded-md border flex items-center justify-center font-bold text-xs shrink-0 transition-colors ${
                              isSelected
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-slate-300 text-slate-500 dark:border-slate-700"
                            }`}
                          >
                            {isSelected ? "✓" : String.fromCharCode(65 + idx)}
                          </div>
                          <span className="text-xs sm:text-sm">{opt.text}</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* 3. NUMERICAL */}
                {currentQuestion.question_type === "NUMERICAL" && (
                  <div className="space-y-2 max-w-sm">
                    <label className="text-xs font-semibold text-slate-500 block">
                      Enter Decimal / Integer Answer:
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={currentAns?.numerical_response ?? ""}
                      onChange={(e) => updateAnswer(currentQuestion.id, { numerical_response: e.target.value })}
                      placeholder="e.g. 42.5"
                      className="w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-4 py-3 font-mono text-base font-bold text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                )}

                {/* 4. SHORT / LONG ANSWER */}
                {(currentQuestion.question_type === "SHORT_ANSWER" ||
                  currentQuestion.question_type === "LONG_ANSWER") && (
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-slate-500 block">
                      Type your descriptive answer:
                    </label>
                    <textarea
                      rows={currentQuestion.question_type === "LONG_ANSWER" ? 6 : 3}
                      value={currentAns?.text_response || ""}
                      onChange={(e) => updateAnswer(currentQuestion.id, { text_response: e.target.value })}
                      placeholder="Type your answer clearly..."
                      className="w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                )}

                {/* 5. FILL IN THE BLANKS */}
                {currentQuestion.question_type === "FILL_BLANKS" && (
                  <div className="space-y-3 max-w-md">
                    <label className="text-xs font-semibold text-slate-500 block">
                      Enter words for each blank:
                    </label>
                    {Array.from({
                      length:
                        currentQuestion.blanks_count ||
                        (currentQuestion.accepted_blanks?.length > 0 ? currentQuestion.accepted_blanks.length : 1),
                    }).map((_, bIdx) => {
                      const curBlanks = currentAns?.json_response?.blanks || [];

                      return (
                        <div key={bIdx} className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-400 w-16">Blank #{bIdx + 1}:</span>
                          <input
                            type="text"
                            value={curBlanks[bIdx] || ""}
                            onChange={(e) => {
                              const updated = [...curBlanks];
                              updated[bIdx] = e.target.value;
                              updateAnswer(currentQuestion.id, { json_response: { blanks: updated } });
                            }}
                            placeholder="Answer for blank..."
                            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-semibold focus:outline-none"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* 6. MATCH THE FOLLOWING */}
                {currentQuestion.question_type === "MATCH_FOLLOWING" && currentQuestion.match_pairs && (
                  <div className="space-y-3">
                    <p className="text-xs font-semibold text-slate-500">
                      Match each item on the left with the correct choice on the right:
                    </p>
                    <div className="space-y-2">
                      {(currentQuestion.match_pairs.left || []).map((leftItem, idx) => {
                        const curMatches = currentAns?.json_response?.matches || {};
                        const selectedMatch = curMatches[leftItem] || "";

                        return (
                          <div
                            key={idx}
                            className="flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 gap-2"
                          >
                            <span className="font-bold text-xs text-slate-800 dark:text-slate-200">{leftItem}</span>
                            <div className="flex items-center gap-2">
                              <span className="text-slate-400 font-bold">&rarr;</span>
                              <select
                                value={selectedMatch}
                                onChange={(e) => {
                                  const updated = { ...curMatches, [leftItem]: e.target.value };
                                  updateAnswerImmediate(currentQuestion.id, { json_response: { matches: updated } });
                                }}
                                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold"
                              >
                                <option value="">Select matching pair...</option>
                                {(currentQuestion.match_pairs.right || []).map((rightOpt, rIdx) => (
                                  <option key={rIdx} value={rightOpt}>
                                    {rightOpt}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : null}

          {/* Bottom Action Controls */}
          <div className="mt-8 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => currentQuestion && toggleMarkForReview(currentQuestion.id)}
                className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                  currentAns?.marked_for_review
                    ? "border-amber-400 bg-amber-500/10 text-amber-500"
                    : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <Flag size={14} />
                <span>{currentAns?.marked_for_review ? "Marked for Review" : "Mark for Review"}</span>
              </button>

              <button
                type="button"
                onClick={handleClearCurrentAnswer}
                className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
              >
                <RotateCcw size={13} />
                <span>Clear Answer</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
                className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
              >
                <ChevronLeft size={16} />
                <span>Previous</span>
              </button>

              <button
                type="button"
                disabled={currentIndex === questions.length - 1}
                onClick={() => setCurrentIndex((prev) => Math.min(questions.length - 1, prev + 1))}
                className="flex items-center gap-1 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-2 text-xs font-bold hover:bg-slate-800 dark:hover:bg-slate-100 disabled:opacity-40 transition-colors shadow-xs"
              >
                <span>Next</span>
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Question Palette Navigation */}
        <div className="w-full lg:w-72 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4 shrink-0 flex flex-col justify-between">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">Question Palette</h2>

            {/* Quick Status Legend */}
            <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              <div className="flex items-center gap-1.5">
                <span className="size-3 rounded-md bg-emerald-500" />
                <span>Answered ({answeredCount})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="size-3 rounded-md bg-slate-200 dark:bg-slate-700" />
                <span>Not Visited ({unansweredCount})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="size-3 rounded-md bg-amber-500" />
                <span>Review ({markedCount})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="size-3 rounded-md border-2 border-emerald-500" />
                <span>Current</span>
              </div>
            </div>

            {/* Question Numbers Grid */}
            <div className="mt-4 grid grid-cols-5 gap-2 max-h-72 overflow-y-auto p-1">
              {questions.map((q, idx) => {
                const status = getQuestionPaletteStatus(q.id);
                const isCurrent = idx === currentIndex;

                let bgClass = "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300";
                if (status === "answered") bgClass = "bg-emerald-600 text-white font-bold";
                else if (status === "marked") bgClass = "bg-amber-500 text-white font-bold";
                else if (status === "marked-answered") bgClass = "bg-teal-600 text-white font-bold";

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className={`size-10 rounded-xl text-xs font-bold transition-all flex items-center justify-center relative ${bgClass} ${
                      isCurrent ? "ring-2 ring-emerald-400 ring-offset-2 dark:ring-offset-slate-900 scale-105" : ""
                    }`}
                  >
                    {idx + 1}
                    {status.includes("marked") && (
                      <span className="absolute -top-1 -right-1 size-2 rounded-full bg-amber-400 animate-pulse" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bottom Review & Finish Box */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 p-3 text-xs space-y-1">
              <div className="flex justify-between font-semibold">
                <span className="text-slate-500">Total Answered:</span>
                <span className="text-emerald-600 font-bold">{answeredCount}</span>
              </div>
              <div className="flex justify-between font-semibold">
                <span className="text-slate-500">Unanswered:</span>
                <span className="text-slate-700 dark:text-slate-300 font-bold">{unansweredCount}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSubmitModalOpen(true)}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-linear-to-r from-emerald-600 to-teal-600 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-600/30 hover:from-emerald-500 hover:to-teal-500 transition-all hover:scale-[1.01]"
            >
              <Send size={14} />
              <span>Submit Examination</span>
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* FINAL SUBMIT CONFIRMATION MODAL */}
      {/* ========================================================================= */}
      {submitModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3">
              <div className="size-11 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center">
                <CheckCircle2 size={24} />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Submit Examination?</h3>
                <p className="text-xs text-slate-500">Please review your submission status below.</p>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Total Questions:</span>
                <span className="font-bold">{questions.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Answered Questions:</span>
                <span className="font-bold text-emerald-600">{answeredCount}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Unanswered Questions:</span>
                <span className="font-bold text-rose-500">{unansweredCount}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Marked for Review:</span>
                <span className="font-bold text-amber-500">{markedCount}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
                <span className="text-slate-500 font-bold">Time Remaining:</span>
                <span className="font-bold text-emerald-600 font-mono">{formattedTimer}</span>
              </div>
            </div>

            {unansweredCount > 0 && (
              <p className="text-[11px] text-amber-600 font-semibold flex items-center gap-1.5">
                <AlertTriangle size={14} /> You have {unansweredCount} unattempted question(s). Are you sure?
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSubmitModalOpen(false)}
                className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400"
              >
                Back to Questions
              </button>

              <button
                type="button"
                onClick={handleFinalSubmit}
                disabled={submitting}
                className="flex items-center gap-1.5 rounded-xl bg-linear-to-r from-emerald-600 to-teal-600 px-5 py-2 text-xs font-bold text-white shadow-md shadow-emerald-600/30 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50"
              >
                <Send size={14} />
                <span>{submitting ? "Submitting..." : "Yes, Submit Final Answers"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
