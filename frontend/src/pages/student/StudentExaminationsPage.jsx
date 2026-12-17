import { useState, useEffect, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  FileCheck2,
  Calendar,
  Clock,
  Award,
  AlertCircle,
  CheckCircle2,
  XCircle,
  HelpCircle,
  ChevronRight,
  Play,
  RotateCcw,
  BookOpen,
  Sparkles,
  RefreshCw,
  Eye,
  ShieldCheck,
  X,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import Sidebar from "../../components/Sidebar";
import DashboardHeader from "../../components/DashboardHeader";
import { Card, Badge, LoadingSpinner, EmptyState, SearchInput } from "../../components/UIComponents";
import examinationsApi from "../../services/examinationsApi";

export default function StudentExaminationsPage() {
  const navigate = useNavigate();

  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("available"); // available, upcoming, completed
  const [search, setSearch] = useState("");

  // Instruction Modal before starting
  const [instructionTest, setInstructionTest] = useState(null);
  const [startingAttempt, setStartingAttempt] = useState(false);

  // Result / Review Modal
  const [resultAttemptId, setResultAttemptId] = useState(null);
  const [resultData, setResultData] = useState(null);
  const [loadingResult, setLoadingResult] = useState(false);

  useEffect(() => {
    loadTests();
  }, []);

  const loadTests = async () => {
    setLoading(true);
    try {
      const res = await examinationsApi.getStudentTests();
      setTests(res.data);
    } catch (err) {
      toast.error("Failed to load your examinations.");
    } finally {
      setLoading(false);
    }
  };

  const isTestExpired = (t) =>
    Boolean(
      t.is_expired ||
        t.status === "COMPLETED" ||
        t.status === "ARCHIVED" ||
        (t.test_date && t.end_time && new Date(`${t.test_date}T${t.end_time}`) < new Date())
    );

  // Filtered lists
  const availableTests = useMemo(() => {
    return tests.filter((t) => {
      if (t.attempt_status === "REOPENED") return true;
      const isLive = t.status === "PUBLISHED" || t.status === "ONGOING";
      const notCompleted =
        t.attempt_status !== "SUBMITTED" &&
        t.attempt_status !== "EVALUATED" &&
        t.attempt_status !== "TIMED_OUT";
      return isLive && notCompleted && !isTestExpired(t);
    });
  }, [tests]);

  const upcomingTests = useMemo(() => {
    return tests.filter((t) => t.status === "SCHEDULED" && t.attempt_status !== "REOPENED" && !isTestExpired(t));
  }, [tests]);

  const completedTests = useMemo(() => {
    return tests.filter((t) => {
      if (t.attempt_status === "REOPENED") return false;
      return (
        t.attempt_status === "SUBMITTED" ||
        t.attempt_status === "EVALUATED" ||
        t.attempt_status === "TIMED_OUT" ||
        isTestExpired(t)
      );
    });
  }, [tests]);

  // Tab current items
  const currentTabTests = useMemo(() => {
    let list = [];
    if (activeTab === "available") list = availableTests;
    else if (activeTab === "upcoming") list = upcomingTests;
    else if (activeTab === "completed") list = completedTests;
    else list = tests;

    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (t) =>
          t.title?.toLowerCase().includes(q) ||
          t.subject_name?.toLowerCase().includes(q) ||
          t.subject_code?.toLowerCase().includes(q) ||
          t.teacher_name?.toLowerCase().includes(q)
      );
    }

    return list;
  }, [activeTab, availableTests, upcomingTests, completedTests, tests, search]);

  // Start Test
  const handleStartTest = (test) => {
    setInstructionTest(test);
  };

  const handleConfirmBegin = async () => {
    if (!instructionTest) return;
    setStartingAttempt(true);
    try {
      await examinationsApi.startOrResumeAttempt(instructionTest.id);
      navigate(`/student/examinations/${instructionTest.id}/take`);
    } catch (err) {
      toast.error(err.response?.data?.error || "Cannot start test at this time.");
      setStartingAttempt(false);
    }
  };

  // View Result
  const handleViewResult = async (attemptId) => {
    if (!attemptId) {
      toast.info("Result is not yet available for this test.");
      return;
    }
    setResultAttemptId(attemptId);
    setLoadingResult(true);
    try {
      const res = await examinationsApi.getAttemptResult(attemptId);
      setResultData(res.data);
    } catch (err) {
      toast.error("Failed to load test results.");
      setResultAttemptId(null);
    } finally {
      setLoadingResult(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 transition-colors">
      <Sidebar role="STUDENT" />

      <div className="flex-1 min-w-0 flex flex-col">
        <DashboardHeader
          title="My Examinations"
          subtitle="View available tests, scheduled exams, and check your scores & solutions"
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl w-full mx-auto">
          {/* Top KPI Metrics */}
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Available to Take</p>
                <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                  {availableTests.length}
                </p>
                <p className="mt-0.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                  Live & active right now
                </p>
              </div>
              <div className="size-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Play size={22} className="ml-0.5" />
              </div>
            </Card>

            <Card className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Upcoming Exams</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                  {upcomingTests.length}
                </p>
                <p className="mt-0.5 text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold">
                  Scheduled on calendar
                </p>
              </div>
              <div className="size-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <Calendar size={22} />
              </div>
            </Card>

            <Card className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Completed Tests</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                  {completedTests.length}
                </p>
                <p className="mt-0.5 text-[11px] text-teal-600 dark:text-teal-400 font-semibold">
                  Submitted evaluations
                </p>
              </div>
              <div className="size-11 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                <CheckCircle2 size={22} />
              </div>
            </Card>

            <Card className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Class Average</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">Good Standing</p>
                <p className="mt-0.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                  Academic evaluation
                </p>
              </div>
              <div className="size-11 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <Award size={22} />
              </div>
            </Card>
          </section>

          {/* Tab Navigation & Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div className="flex items-center gap-1.5">
              {[
                { id: "available", label: `Available Now (${availableTests.length})` },
                { id: "upcoming", label: `Upcoming (${upcomingTests.length})` },
                { id: "completed", label: `Completed (${completedTests.length})` },
                { id: "all", label: `All (${tests.length})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-all ${
                    activeTab === tab.id
                      ? "bg-emerald-600 text-white shadow-xs font-bold"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <SearchInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tests, subjects, teachers..."
                className="w-full sm:w-64"
              />

              <button
                type="button"
                onClick={loadTests}
                className="size-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800"
                title="Refresh"
              >
                <RefreshCw size={14} />
              </button>
            </div>
          </div>

          {/* Test Cards List */}
          {loading ? (
            <LoadingSpinner text="Loading examinations..." />
          ) : currentTabTests.length === 0 ? (
            <EmptyState
              icon={FileCheck2}
              title="No tests in this category"
              description="There are currently no examinations matching your selected filter."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {currentTabTests.map((t) => {
                const isReopened = t.attempt_status === "REOPENED";
                const expired = !isReopened && isTestExpired(t);
                const isSubmitted =
                  t.attempt_status === "SUBMITTED" ||
                  t.attempt_status === "EVALUATED" ||
                  t.attempt_status === "TIMED_OUT";
                const isAvailable =
                  isReopened ||
                  ((t.status === "PUBLISHED" || t.status === "ONGOING") &&
                    !isSubmitted &&
                    !expired);
                const isInProgress = (t.attempt_status === "IN_PROGRESS" || isReopened) && !expired;

                return (
                  <Card
                    key={t.id}
                    className={`flex flex-col justify-between p-5 transition-all shadow-xs ${
                      isAvailable
                        ? "border-emerald-300 dark:border-emerald-800/80 bg-linear-to-b from-emerald-50/20 via-white to-white dark:from-emerald-950/10 dark:via-slate-900 dark:to-slate-900"
                        : "border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <div>
                      {/* Top Row: Subject & Status */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-md border border-emerald-200/60 dark:border-emerald-800">
                          <BookOpen size={12} />
                          {t.subject_name} ({t.subject_code})
                        </span>

                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            isSubmitted
                              ? "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              : expired
                              ? "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                              : isInProgress
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 animate-pulse"
                              : isAvailable
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-extrabold"
                              : "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300"
                          }`}
                        >
                          {isInProgress
                            ? "In Progress"
                            : isSubmitted
                            ? "Submitted"
                            : expired
                            ? "Due Date Passed"
                            : isAvailable
                            ? "Available Now"
                            : "Scheduled"}
                        </span>
                      </div>

                      <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-white line-clamp-1">
                        {t.title}
                      </h3>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                        {t.description || "No specific instructions provided."}
                      </p>

                      {/* Details Grid */}
                      <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300 pt-3 border-t border-slate-100 dark:border-slate-800">
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 block">Faculty</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate block">
                            {t.teacher_name}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 block">Date & Window</span>
                          <span className="font-semibold">
                            {t.test_date} ({t.start_time?.substring(0, 5)} - {t.end_time?.substring(0, 5)})
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 block">Duration</span>
                          <span className="font-semibold">{t.duration_minutes} Minutes</span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 block">Total Marks</span>
                          <span className="font-semibold">
                            {t.total_marks || "0"} (Pass: {t.passing_marks || "0"})
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Bottom Action Button */}
                    <div className="mt-5 pt-3 border-t border-slate-100 dark:border-slate-800">
                      {isSubmitted ? (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                            <CheckCircle2 size={14} /> Completed
                          </span>

                          <button
                            type="button"
                            onClick={() => handleViewResult(t.attempt_id)}
                            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-3 py-1.5 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-slate-100 shadow-xs"
                          >
                            <Eye size={13} />
                            <span>View Results</span>
                          </button>
                        </div>
                      ) : isAvailable ? (
                        <button
                          type="button"
                          onClick={() => (isInProgress ? navigate(`/student/examinations/${t.id}/take`) : handleStartTest(t))}
                          className="w-full flex items-center justify-center gap-2 rounded-xl bg-linear-to-r from-emerald-600 to-teal-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-emerald-600/30 hover:from-emerald-500 hover:to-teal-500 transition-all hover:scale-[1.01]"
                        >
                          <Play size={14} />
                          <span>{isInProgress ? "Resume Test" : "Start Test Now"}</span>
                        </button>
                      ) : expired ? (
                        <div className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 py-2 text-xs font-bold text-rose-600 dark:text-rose-400 cursor-not-allowed">
                          <AlertCircle size={14} />
                          <span>Due Date Passed (Locked)</span>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span className="flex items-center gap-1 font-semibold text-indigo-600">
                            <Clock size={13} /> Opens on {t.test_date} at {t.start_time?.substring(0, 5)}
                          </span>
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </main>
      </div>

      {/* ========================================================================= */}
      {/* TEST INSTRUCTIONS & CONFIRMATION MODAL */}
      {/* ========================================================================= */}
      {instructionTest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="size-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-600/30">
                  <FileCheck2 size={22} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {instructionTest.title}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {instructionTest.subject_name} • Instructor: {instructionTest.teacher_name}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setInstructionTest(null)}
                className="size-8 rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            {/* Test Summary Pills */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Duration</span>
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  {instructionTest.duration_minutes} Mins
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Total Marks</span>
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  {instructionTest.total_marks || "0"}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Passing Marks</span>
                <span className="text-sm font-bold text-emerald-600">
                  {instructionTest.passing_marks || "0"}
                </span>
              </div>
            </div>

            {/* Instructions */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 p-4 text-xs text-slate-700 dark:text-slate-300 space-y-2">
              <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-emerald-600" />
                Examination Code of Conduct:
              </p>
              <div className="whitespace-pre-line text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                {instructionTest.instructions ||
                  "1. Answer questions sequentially or navigate via the question palette.\n2. Answers are automatically saved.\n3. Do not switch tabs or close your browser.\n4. Timer will auto-submit answers upon expiration."}
              </div>
            </div>

            {/* Buttons */}
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setInstructionTest(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400"
              >
                Not Now
              </button>

              <button
                type="button"
                onClick={handleConfirmBegin}
                disabled={startingAttempt}
                className="flex items-center gap-1.5 rounded-xl bg-linear-to-r from-emerald-600 to-teal-600 px-5 py-2 text-xs font-bold text-white shadow-md shadow-emerald-600/30 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50"
              >
                <Play size={14} />
                <span>{startingAttempt ? "Preparing Test..." : "I Am Ready, Begin Test"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* RESULTS & REVIEW MODAL */}
      {/* ========================================================================= */}
      {resultAttemptId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-3xl rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4 bg-slate-50 dark:bg-slate-950">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-600/30">
                  <Award size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {resultData?.test_title || "Examination Results"}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {resultData?.subject_name} • Submitted at {resultData?.submitted_at || "—"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setResultAttemptId(null);
                  setResultData(null);
                }}
                className="size-8 rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {loadingResult ? (
                <LoadingSpinner text="Retrieving evaluated test paper..." />
              ) : resultData ? (
                <>
                  {/* Score Card Banner */}
                  {resultData.score ? (
                    <div className="rounded-3xl border border-emerald-200/80 bg-linear-to-r from-emerald-500/10 via-teal-500/10 to-transparent dark:border-emerald-900/60 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                          Final Evaluated Score
                        </span>
                        <div className="mt-1 flex items-baseline gap-2">
                          <span className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
                            {resultData.score.obtained}
                          </span>
                          <span className="text-sm font-semibold text-slate-500">
                            / {resultData.total_marks} Marks
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                          Passing requirement: {resultData.passing_marks} marks
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="text-center sm:text-right">
                          <span className="text-2xl font-black text-emerald-600 block">
                            {resultData.score.percentage}%
                          </span>
                          <span
                            className={`inline-block px-3 py-1 rounded-full text-xs font-bold ${
                              resultData.score.passed
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                            }`}
                          >
                            {resultData.score.passed ? "PASSED" : "NEEDS IMPROVEMENT"}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-200 font-semibold">
                      Your test has been received and submitted. Faculty evaluation is pending or marks release has not been published yet.
                    </div>
                  )}

                  {/* Overall Feedback */}
                  {resultData.score?.overall_feedback && (
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 p-4 text-xs">
                      <span className="font-bold text-slate-800 dark:text-slate-200 block mb-1">
                        Teacher Evaluation Remarks:
                      </span>
                      <p className="text-slate-600 dark:text-slate-400 italic">
                        "{resultData.score.overall_feedback}"
                      </p>
                    </div>
                  )}

                  {/* Question Review (if enabled) */}
                  {resultData.questions && resultData.questions.length > 0 ? (
                    <div className="space-y-4 pt-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Detailed Question Breakdown ({resultData.questions.length})
                      </h4>

                      {resultData.questions.map((q, idx) => (
                        <div
                          key={q.id}
                          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs"
                        >
                          <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                            <span className="font-bold text-slate-800 dark:text-slate-200">
                              Question #{idx + 1} ({q.question_type})
                            </span>
                            <span
                              className={`font-bold px-2.5 py-0.5 rounded-lg text-xs ${
                                q.student_answer?.is_correct
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                  : q.student_answer?.is_correct === false
                                  ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                                  : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              }`}
                            >
                              Marks: {q.student_answer?.marks_awarded || "0.00"} / {q.marks}
                            </span>
                          </div>

                          <p className="font-semibold text-slate-800 dark:text-slate-200">{q.content}</p>

                          {/* Options if MCQ */}
                          {q.options && q.options.length > 0 && (
                            <div className="space-y-1.5 pl-2">
                              {q.options.map((opt) => {
                                const isSelected = q.student_answer?.selected_option_ids?.includes(opt.id);
                                const isCorrect = opt.is_correct;

                                return (
                                  <div
                                    key={opt.id}
                                    className={`flex items-center justify-between p-2 rounded-xl text-xs ${
                                      isCorrect
                                        ? "bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 font-bold text-emerald-800 dark:text-emerald-300"
                                        : isSelected
                                        ? "bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300"
                                        : "bg-slate-50 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400"
                                    }`}
                                  >
                                    <span>{opt.text}</span>
                                    <div className="flex items-center gap-1.5 text-[10px] font-bold">
                                      {isSelected && <span>(Your Choice)</span>}
                                      {isCorrect && <span className="text-emerald-600">✓ Correct Key</span>}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Subjective or other response */}
                          {(!q.options || q.options.length === 0) && (() => {
                            const ans = q.student_answer;
                            let displayAns = "No answer provided";
                            if (ans?.text_response && String(ans.text_response).trim()) {
                              displayAns = ans.text_response;
                            } else if (ans?.numerical_response !== null && ans?.numerical_response !== undefined && ans?.numerical_response !== "") {
                              displayAns = String(ans.numerical_response);
                            } else if (Array.isArray(ans?.json_response?.blanks) && ans.json_response.blanks.some(Boolean)) {
                              displayAns = ans.json_response.blanks.join(", ");
                            } else if (ans?.json_response?.matches && Object.keys(ans.json_response.matches).length > 0) {
                              displayAns = Object.entries(ans.json_response.matches)
                                .map(([l, r]) => `${l} -> ${r}`)
                                .join("; ");
                            } else if (ans?.json_response && Object.keys(ans.json_response).length > 0) {
                              displayAns = JSON.stringify(ans.json_response);
                            }
                            return (
                              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 font-mono text-[11px]">
                                <span className="font-bold text-slate-400 block mb-0.5">Your Response:</span>
                                {displayAns}
                              </div>
                            );
                          })()}

                          {/* Explanation */}
                          {q.explanation && (
                            <div className="p-3 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40 text-[11px] text-indigo-900 dark:text-indigo-200">
                              <span className="font-bold block mb-0.5">Solution & Explanation:</span>
                              {q.explanation}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-400 text-center py-4">
                      Question-by-question review has not been authorized for this examination.
                    </div>
                  )}
                </>
              ) : null}
            </div>

            <div className="flex items-center justify-end border-t border-slate-200 dark:border-slate-800 px-6 py-4 bg-slate-50 dark:bg-slate-950">
              <button
                type="button"
                onClick={() => {
                  setResultAttemptId(null);
                  setResultData(null);
                }}
                className="rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-5 py-2 text-xs font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
