import { useState, useEffect, useMemo, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  FileCheck2,
  Plus,
  Search,
  Filter,
  Calendar,
  Clock,
  Award,
  AlertCircle,
  CheckCircle2,
  XCircle,
  HelpCircle,
  ChevronRight,
  ChevronDown,
  Trash2,
  Edit3,
  Eye,
  Download,
  Share2,
  Send,
  Users,
  BookOpen,
  Sparkles,
  RefreshCw,
  Copy,
  Check,
  AlertTriangle,
  RotateCcw,
  ShieldCheck,
  X,
  Code,
  Layers,
} from "lucide-react";
import { toast } from "sonner";
import { confirmWithToast } from "../../services/confirmToast";
import Sidebar from "../../components/Sidebar";
import DashboardHeader from "../../components/DashboardHeader";
import { Card, Badge, LoadingSpinner, EmptyState, SearchInput } from "../../components/UIComponents";
import examinationsApi from "../../services/examinationsApi";

const QUESTION_TYPES = [
  { value: "MCQ_SINGLE", label: "Multiple Choice (Single Correct)", category: "Objective" },
  { value: "MCQ_MULTIPLE", label: "Multiple Choice (Multiple Correct)", category: "Objective" },
  { value: "TRUE_FALSE", label: "True / False", category: "Objective" },
  { value: "NUMERICAL", label: "Numerical Answer", category: "Objective" },
  { value: "FILL_BLANKS", label: "Fill in the Blanks", category: "Objective" },
  { value: "MATCH_FOLLOWING", label: "Match the Following", category: "Objective" },
  { value: "SHORT_ANSWER", label: "Short Answer", category: "Subjective" },
  { value: "LONG_ANSWER", label: "Long Answer / Essay", category: "Subjective" },
];

const INITIAL_TEST_FORM = {
  title: "",
  description: "",
  class_section: "",
  subject: "",
  timetable: "",
  period_number: "1",
  test_date: new Date().toISOString().split("T")[0],
  start_time: "09:00",
  end_time: "10:00",
  duration_minutes: 60,
  passing_marks: 40,
  instructions: "1. Read all questions carefully.\n2. Do not refresh or close the browser window.\n3. Test will auto-submit when the duration expires.",
  status: "DRAFT",
  randomize_questions: false,
  randomize_options: false,
  negative_marking: false,
  auto_submit_on_expiry: true,
  can_review_answers: true,
  results_published: false,
  questions: [],
};

export default function TeacherExaminationsPage() {
  const navigate = useNavigate();

  // Primary Data
  const [tests, setTests] = useState([]);
  const [assignments, setAssignments] = useState([]); // [{id, name, standard, section, subjects: [...]}]
  const [timetableSlots, setTimetableSlots] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters & Tabs
  const [activeTab, setActiveTab] = useState("all"); // all, draft, scheduled, published, ongoing, completed
  const [search, setSearch] = useState("");
  const [selectedClassFilter, setSelectedClassFilter] = useState("");
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState("");

  // Create / Edit Test Modal
  const [testModalOpen, setTestModalOpen] = useState(false);
  const [editingTestId, setEditingTestId] = useState(null);
  const [formData, setFormData] = useState(INITIAL_TEST_FORM);
  const [savingTest, setSavingTest] = useState(false);
  const [conflictWarning, setConflictWarning] = useState(null);

  // Active Question being edited in builder
  const [activeQuestionTab, setActiveQuestionTab] = useState(0);

  // Submissions & Grading Drawer/Modal
  const [submissionsModalOpen, setSubmissionsModalOpen] = useState(false);
  const [activeTestForSubmissions, setActiveTestForSubmissions] = useState(null);
  const [submissionsList, setSubmissionsList] = useState([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);
  const [submissionFilter, setSubmissionFilter] = useState("all"); // "all", "submitted", "not_submitted"
  const [submissionSearch, setSubmissionSearch] = useState("");
  const [calculatingMarks, setCalculatingMarks] = useState(false);

  // Evaluation & Reopen Modal
  const [evaluateModalOpen, setEvaluateModalOpen] = useState(false);
  const [currentSubmissionDetail, setCurrentSubmissionDetail] = useState(null);
  const [savingEvaluation, setSavingEvaluation] = useState(false);
  const [reopenTargetAttempt, setReopenTargetAttempt] = useState(null);
  const [reopenExtraMinutes, setReopenExtraMinutes] = useState(15);
  const [reopenReason, setReopenReason] = useState("");
  const [submittingReopen, setSubmittingReopen] = useState(false);

  // Load teacher's data
  useEffect(() => {
    loadInitialData();
  }, []);

  const loadInitialData = async () => {
    setLoading(true);
    try {
      const [testsRes, assignRes, timetableRes] = await Promise.allSettled([
        examinationsApi.getTeacherTests(),
        examinationsApi.getTeacherAssignments(),
        examinationsApi.getTeacherTimetable(),
      ]);

      if (testsRes.status === "fulfilled") setTests(testsRes.value.data);
      if (assignRes.status === "fulfilled") setAssignments(assignRes.value.data);
      if (timetableRes.status === "fulfilled") setTimetableSlots(timetableRes.value.data);
    } catch (err) {
      toast.error("Failed to load tests and assignments.");
    } finally {
      setLoading(false);
    }
  };

  const loadTestsOnly = async () => {
    try {
      const res = await examinationsApi.getTeacherTests();
      setTests(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  // Conflict Detection
  const checkConflicts = useCallback(async (classId, date, startTime, endTime, excludeId) => {
    if (!classId || !date || !startTime || !endTime) {
      setConflictWarning(null);
      return;
    }
    try {
      const res = await examinationsApi.checkConflicts({
        class_section: classId,
        test_date: date,
        start_time: startTime,
        end_time: endTime,
        test_id: excludeId,
      });
      if (res.data.has_conflict) {
        setConflictWarning(res.data.conflicts);
      } else {
        setConflictWarning(null);
      }
    } catch (err) {
      console.error("Conflict check error", err);
    }
  }, []);

  // Filtered available subjects for the currently selected class section
  const availableSubjectsForSelectedClass = useMemo(() => {
    if (!formData.class_section) return [];
    const cls = assignments.find((c) => String(c.id) === String(formData.class_section));
    return cls ? cls.subjects : [];
  }, [formData.class_section, assignments]);

  // Open Create Test
  const handleOpenCreateTest = () => {
    setEditingTestId(null);
    setConflictWarning(null);
    const defaultClass = assignments.length > 0 ? assignments[0].id : "";
    const defaultSubj = assignments.length > 0 && assignments[0].subjects.length > 0 ? assignments[0].subjects[0].id : "";

    setFormData({
      ...INITIAL_TEST_FORM,
      class_section: defaultClass,
      subject: defaultSubj,
      questions: [createDefaultQuestion("MCQ_SINGLE", 1)],
    });
    setActiveQuestionTab(0);
    setTestModalOpen(true);
  };

  // Open Edit Test
  const handleOpenEditTest = async (testId) => {
    setEditingTestId(testId);
    setConflictWarning(null);
    try {
      const res = await examinationsApi.getTestDetail(testId);
      const t = res.data;
      setFormData({
        title: t.title,
        description: t.description || "",
        class_section: t.class_section,
        subject: t.subject,
        timetable: t.timetable || "",
        period_number: t.period_number || "1",
        test_date: t.test_date,
        start_time: t.start_time ? t.start_time.substring(0, 5) : "09:00",
        end_time: t.end_time ? t.end_time.substring(0, 5) : "10:00",
        duration_minutes: t.duration_minutes,
        passing_marks: t.passing_marks,
        instructions: t.instructions || "",
        status: t.status,
        randomize_questions: t.randomize_questions,
        randomize_options: t.randomize_options,
        negative_marking: t.negative_marking,
        auto_submit_on_expiry: t.auto_submit_on_expiry,
        can_review_answers: t.can_review_answers,
        results_published: t.results_published,
        questions: t.questions.length > 0 ? t.questions : [createDefaultQuestion("MCQ_SINGLE", 1)],
      });
      setActiveQuestionTab(0);
      setTestModalOpen(true);
    } catch (err) {
      toast.error("Failed to load test details for editing.");
    }
  };

  function createDefaultQuestion(type = "MCQ_SINGLE", order = 1) {
    const base = {
      order,
      question_type: type,
      content: "",
      marks: "1.00",
      negative_marks: "0.00",
      explanation: "",
      accepted_keywords: [],
      code_snippet: "",
      code_language: "python",
      math_expression: "",
    };

    if (type === "MCQ_SINGLE" || type === "MCQ_MULTIPLE") {
      base.options = [
        { order: 1, text: "", is_correct: true },
        { order: 2, text: "", is_correct: false },
        { order: 3, text: "", is_correct: false },
        { order: 4, text: "", is_correct: false },
      ];
    } else if (type === "TRUE_FALSE") {
      base.options = [
        { order: 1, text: "", is_correct: true },
        { order: 2, text: "", is_correct: false },
      ];
    } else if (type === "NUMERICAL") {
      base.numerical_answer = "0.0";
      base.numerical_tolerance = "0.0";
      base.options = [];
    } else if (type === "FILL_BLANKS") {
      base.accepted_blanks = [["answer"]];
      base.options = [];
    } else if (type === "MATCH_FOLLOWING") {
      base.match_pairs = [
        { left: "Item 1", right: "Match 1" },
        { left: "Item 2", right: "Match 2" },
      ];
      base.options = [];
    } else {
      base.options = [];
    }

    return base;
  }

  // Add Question
  const handleAddQuestion = (type = "MCQ_SINGLE") => {
    const nextOrder = formData.questions.length + 1;
    const newQ = createDefaultQuestion(type, nextOrder);
    setFormData((prev) => ({
      ...prev,
      questions: [...prev.questions, newQ],
    }));
    setActiveQuestionTab(formData.questions.length);
  };

  // Remove Question
  const handleRemoveQuestion = (index) => {
    if (formData.questions.length <= 1) {
      toast.warning("Test must have at least one question.");
      return;
    }
    confirmWithToast(
      `Remove Question ${index + 1}?`,
      () => {
        const updated = formData.questions.filter((_, i) => i !== index);
        setFormData((prev) => ({ ...prev, questions: updated }));
        setActiveQuestionTab((prev) => Math.max(0, prev - 1));
      },
      {
        confirmText: "Remove Question",
        description: "The selected question will be removed from this test draft.",
      }
    );
  };

  // Save Test
  const handleSaveTest = async (statusOverride = null) => {
    if (!formData.title.trim()) {
      toast.error("Please enter a test title.");
      return;
    }
    if (!formData.class_section) {
      toast.error("Please select an assigned class section.");
      return;
    }
    if (!formData.subject) {
      toast.error("Please select a curriculum subject.");
      return;
    }

    setSavingTest(true);
    const payload = {
      ...formData,
      status: statusOverride || formData.status,
    };

    try {
      if (editingTestId) {
        await examinationsApi.updateTest(editingTestId, payload);
        toast.success("Test examination updated successfully!");
      } else {
        await examinationsApi.createTest(payload);
        toast.success("Test examination created successfully!");
      }
      setTestModalOpen(false);
      loadTestsOnly();
    } catch (err) {
      const errMsg =
        err.response?.data?.error ||
        err.response?.data?.non_field_errors?.[0] ||
        (typeof err.response?.data === "string" ? err.response?.data : null) ||
        "Failed to save test. Please check all question inputs.";
      toast.error(errMsg);
    } finally {
      setSavingTest(false);
    }
  };

  // Quick Action: Delete Test
  const handleDeleteTest = (testId) => {
    confirmWithToast(
      "Are you sure you want to delete this test?",
      async () => {
        try {
          await examinationsApi.deleteTest(testId);
          toast.success("Test deleted successfully.");
          loadTestsOnly();
        } catch (err) {
          toast.error("Cannot delete test: attempts already submitted or permission denied.");
        }
      },
      {
        confirmText: "Delete Test",
        description: "All question records and configurations for this test will be permanently deleted.",
      }
    );
  };

  // Quick Action: Change Status
  const handleStatusChange = async (testId, newStatus) => {
    try {
      await examinationsApi.updateTestStatus(testId, newStatus.toLowerCase());
      toast.success(`Test marked as ${newStatus}.`);
      loadTestsOnly();
    } catch (err) {
      toast.error(err.response?.data?.error || `Failed to update status to ${newStatus}.`);
    }
  };

  // Quick Action: Publish Results
  const handlePublishResults = async (testId) => {
    try {
      await examinationsApi.publishResults(testId);
      toast.success("Test results successfully published to students!");
      loadTestsOnly();
    } catch (err) {
      toast.error("Failed to publish results.");
    }
  };

  // Quick Action: Export Results CSV
  const handleExportCSV = async (test) => {
    try {
      const res = await examinationsApi.exportResultsCSV(test.id);
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `test_results_${test.id}_${test.title.replace(/\s+/g, "_")}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success("Results CSV exported successfully!");
    } catch (err) {
      toast.error("Failed to export results CSV.");
    }
  };

  // Auto-Calculate Marks on demand
  const handleAutoCalculateMarks = async () => {
    if (!activeTestForSubmissions) return;
    setCalculatingMarks(true);
    try {
      const res = await examinationsApi.autoGrade(activeTestForSubmissions.id);
      toast.success(res.data?.message || "Marks calculated automatically for all submitted tests!");
      // Refresh submissions
      const subRes = await examinationsApi.getSubmissions(activeTestForSubmissions.id);
      const list = Array.isArray(subRes.data) ? subRes.data : (subRes.data?.students || []);
      setSubmissionsList(list);
      loadTestsOnly();
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to auto-calculate marks.");
    } finally {
      setCalculatingMarks(false);
    }
  };

  // Open Submissions Modal
  const handleOpenSubmissions = async (test) => {
    setActiveTestForSubmissions(test);
    setSubmissionsModalOpen(true);
    setSubmissionFilter("all");
    setSubmissionSearch("");
    setLoadingSubmissions(true);
    try {
      const res = await examinationsApi.getSubmissions(test.id);
      const list = Array.isArray(res.data) ? res.data : (res.data?.students || []);
      setSubmissionsList(list);
    } catch (err) {
      toast.error("Failed to load submissions.");
    } finally {
      setLoadingSubmissions(false);
    }
  };

  const submittedCount = useMemo(() => {
    return submissionsList.filter(
      (s) => s.is_submitted || s.status === "SUBMITTED" || s.status === "EVALUATED" || s.status === "TIMED_OUT"
    ).length;
  }, [submissionsList]);

  const notSubmittedCount = useMemo(() => {
    return Math.max(0, submissionsList.length - submittedCount);
  }, [submissionsList, submittedCount]);

  const filteredSubmissionsList = useMemo(() => {
    return submissionsList.filter((sub) => {
      const isSub = Boolean(sub.is_submitted || sub.status === "SUBMITTED" || sub.status === "EVALUATED" || sub.status === "TIMED_OUT");
      if (submissionFilter === "submitted" && !isSub) return false;
      if (submissionFilter === "not_submitted" && isSub) return false;

      if (submissionSearch.trim()) {
        const query = submissionSearch.toLowerCase();
        const name = (sub.student_name || "").toLowerCase();
        const adm = (sub.student_admission_number || sub.admission_number || "").toLowerCase();
        return name.includes(query) || adm.includes(query);
      }
      return true;
    });
  }, [submissionsList, submissionFilter, submissionSearch]);

  // Open Evaluate Submission Modal
  const handleOpenEvaluate = async (submissionId) => {
    if (!activeTestForSubmissions) return;
    if (!submissionId) {
      toast.info("No submission recorded yet for this student.");
      return;
    }
    try {
      const res = await examinationsApi.getSubmissionDetail(activeTestForSubmissions.id, submissionId);
      setCurrentSubmissionDetail(res.data);
      setEvaluateModalOpen(true);
    } catch (err) {
      toast.error("Failed to load student submission evaluation details.");
    }
  };

  // Submit Evaluation
  const handleSaveEvaluation = async () => {
    if (!activeTestForSubmissions || !currentSubmissionDetail) return;
    setSavingEvaluation(true);
    try {
      const evaluations = currentSubmissionDetail.answers.map((a) => ({
        answer_id: a.id,
        marks_awarded: a.marks_awarded,
        feedback: a.feedback || "",
      }));

      await examinationsApi.evaluateSubmission(activeTestForSubmissions.id, currentSubmissionDetail.id, {
        overall_feedback: currentSubmissionDetail.overall_feedback || "",
        evaluations,
      });

      toast.success("Evaluation saved and results updated successfully!");
      setEvaluateModalOpen(false);
      // Refresh submissions
      const res = await examinationsApi.getSubmissions(activeTestForSubmissions.id);
      const list = Array.isArray(res.data) ? res.data : (res.data?.students || []);
      setSubmissionsList(list);
    } catch (err) {
      toast.error("Failed to save evaluation.");
    } finally {
      setSavingEvaluation(false);
    }
  };

  // Reopen Submission Attempt
  const handleReopenAttempt = async () => {
    if (!activeTestForSubmissions || !reopenTargetAttempt) return;
    if (!reopenReason.trim()) {
      toast.error("Please provide an official reason for reopening the test attempt.");
      return;
    }
    setSubmittingReopen(true);
    try {
      await examinationsApi.reopenSubmission(activeTestForSubmissions.id, reopenTargetAttempt.attempt_id || reopenTargetAttempt.id, {
        extra_minutes: reopenExtraMinutes,
        reason: reopenReason,
      });
      toast.success("Test attempt reopened and deadline extended for student!");
      setReopenTargetAttempt(null);
      setReopenReason("");
      // Refresh submissions
      const res = await examinationsApi.getSubmissions(activeTestForSubmissions.id);
      const list = Array.isArray(res.data) ? res.data : (res.data?.students || []);
      setSubmissionsList(list);
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to reopen test attempt.");
    } finally {
      setSubmittingReopen(false);
    }
  };

  // Filter Tests
  const filteredTests = useMemo(() => {
    return tests.filter((t) => {
      // Tab filter
      if (activeTab === "draft" && t.status !== "DRAFT") return false;
      if (activeTab === "scheduled" && t.status !== "SCHEDULED") return false;
      if (activeTab === "published" && t.status !== "PUBLISHED") return false;
      if (activeTab === "ongoing" && t.status !== "ONGOING") return false;
      if (activeTab === "completed" && t.status !== "COMPLETED") return false;

      // Class filter
      if (selectedClassFilter && String(t.class_section) !== String(selectedClassFilter)) return false;
      // Subject filter
      if (selectedSubjectFilter && String(t.subject) !== String(selectedSubjectFilter)) return false;

      // Search query
      if (search) {
        const query = search.toLowerCase();
        const matchesTitle = t.title?.toLowerCase().includes(query);
        const matchesSubj = t.subject_name?.toLowerCase().includes(query) || t.subject_code?.toLowerCase().includes(query);
        const matchesClass = t.class_section_name?.toLowerCase().includes(query);
        if (!matchesTitle && !matchesSubj && !matchesClass) return false;
      }

      return true;
    });
  }, [tests, activeTab, selectedClassFilter, selectedSubjectFilter, search]);

  // Status Badge Helper
  const renderStatusBadge = (status) => {
    const MAP = {
      DRAFT: { label: "Draft", variant: "neutral" },
      SCHEDULED: { label: "Scheduled", variant: "indigo" },
      PUBLISHED: { label: "Published / Live", variant: "emerald" },
      ONGOING: { label: "Ongoing", variant: "teal" },
      COMPLETED: { label: "Completed", variant: "violet" },
      ARCHIVED: { label: "Archived", variant: "rose" },
    };
    const s = MAP[status] || { label: status, variant: "neutral" };
    return <Badge variant={s.variant}>{s.label}</Badge>;
  };

  const activeQuestion = formData.questions[activeQuestionTab] || null;

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 transition-colors">
      <Sidebar role="TEACHER" />

      <div className="flex-1 min-w-0 flex flex-col">
        <DashboardHeader
          title="Tests & Examinations"
          subtitle="Create, schedule, administer, and evaluate student online exams"
          actions={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleOpenCreateTest}
                className="flex items-center gap-1.5 rounded-xl bg-linear-to-r from-emerald-600 to-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-md shadow-emerald-600/20 hover:from-emerald-500 hover:to-teal-500 transition-all hover:scale-[1.02]"
              >
                <Plus size={15} />
                <span>Create Test</span>
              </button>
            </div>
          }
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl w-full mx-auto">
          {/* Top KPI Cards */}
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Examinations</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{tests.length}</p>
                <p className="mt-0.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                  Across assigned subjects
                </p>
              </div>
              <div className="size-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <FileCheck2 size={22} />
              </div>
            </Card>

            <Card className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Published / Live</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                  {tests.filter((t) => t.status === "PUBLISHED" || t.status === "ONGOING").length}
                </p>
                <p className="mt-0.5 text-[11px] text-teal-600 dark:text-teal-400 font-semibold">
                  Open for student attempts
                </p>
              </div>
              <div className="size-11 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                <Clock size={22} />
              </div>
            </Card>

            <Card className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Scheduled</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                  {tests.filter((t) => t.status === "SCHEDULED").length}
                </p>
                <p className="mt-0.5 text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold">
                  Future test dates
                </p>
              </div>
              <div className="size-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <Calendar size={22} />
              </div>
            </Card>

            <Card className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Submissions</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                  {tests.reduce((acc, t) => acc + (t.submissions_count || 0), 0)}
                </p>
                <p className="mt-0.5 text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
                  Student test papers
                </p>
              </div>
              <div className="size-11 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <Award size={22} />
              </div>
            </Card>
          </section>

          {/* Action Bar & Tabs */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            {/* Status Tabs */}
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: "all", label: "All Tests" },
                { id: "published", label: "Live / Published" },
                { id: "scheduled", label: "Scheduled" },
                { id: "draft", label: "Drafts" },
                { id: "completed", label: "Completed" },
              ].map((tab) => (
                <button
                  key={tab.id}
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

            {/* Search & Filters */}
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tests..."
                className="w-full sm:w-56"
              />

              <select
                value={selectedClassFilter}
                onChange={(e) => setSelectedClassFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none"
              >
                <option value="">All Classes</option>
                {assignments.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={loadTestsOnly}
                className="flex items-center justify-center size-9 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                title="Refresh list"
              >
                <RefreshCw size={14} />
              </button>
            </div>
          </div>

          {/* Tests List / Grid */}
          {loading ? (
            <LoadingSpinner text="Loading examinations..." />
          ) : filteredTests.length === 0 ? (
            <EmptyState
              icon={FileCheck2}
              title="No examinations found"
              description="You have not created any tests matching the selected criteria. Click 'Create Test' to get started."
              action={
                <button
                  onClick={handleOpenCreateTest}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-4 py-2 text-xs font-semibold hover:bg-emerald-500 shadow-sm transition-all"
                >
                  <Plus size={14} />
                  <span>Create First Test</span>
                </button>
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredTests.map((test) => (
                <Card
                  key={test.id}
                  className="flex flex-col justify-between hover:border-emerald-300 dark:hover:border-emerald-700 transition-all p-5 shadow-xs"
                >
                  <div>
                    {/* Top Row: Subject & Status */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-md border border-emerald-200/60 dark:border-emerald-800">
                        <BookOpen size={12} />
                        {test.subject_name} ({test.subject_code})
                      </span>
                      {renderStatusBadge(test.status)}
                    </div>

                    <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-white line-clamp-1">
                      {test.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      {test.description || "No description provided."}
                    </p>

                    {/* Metadata Grid */}
                    <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">Class Section</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {test.class_section_name}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">Test Date</span>
                        <span className="font-semibold">{test.test_date}</span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">Duration & Marks</span>
                        <span className="font-semibold">
                          {test.duration_minutes} min • {test.total_marks || "0"} marks
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">Questions & Submissions</span>
                        <span className="font-semibold">
                          {test.questions_count || 0} Qs • {test.submissions_count || 0}
                          {test.enrolled_count ? ` / ${test.enrolled_count}` : ""} Subs
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Actions Bar */}
                  <div className="mt-5 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenSubmissions(test)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 px-2.5 py-1 text-xs font-semibold transition-colors"
                        title="View student submissions and evaluate"
                      >
                        <Users size={13} />
                        <span>
                          Submissions ({test.submissions_count || 0}
                          {test.enrolled_count ? ` / ${test.enrolled_count}` : ""})
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleExportCSV(test)}
                        className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                        title="Export CSV"
                      >
                        <Download size={15} />
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      {test.status === "DRAFT" && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(test.id, "PUBLISHED")}
                          className="px-2 py-1 text-xs font-semibold text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-lg"
                        >
                          Publish
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleOpenEditTest(test.id)}
                        className="p-1.5 text-slate-500 hover:text-emerald-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        title="Edit Test"
                      >
                        <Edit3 size={15} />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteTest(test.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                        title="Delete Test"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </main>
      </div>

      {/* ========================================================================= */}
      {/* CREATE / EDIT TEST BUILDER MODAL */}
      {/* ========================================================================= */}
      {testModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-5xl rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4 bg-slate-50/80 dark:bg-slate-950/60">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-md shadow-emerald-600/30">
                  <FileCheck2 size={20} />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {editingTestId ? "Edit Test Examination" : "Create New Examination"}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Configure examination details, question papers, marking scheme, and time windows.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setTestModalOpen(false)}
                className="size-8 rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-700 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body - Scrollable */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Conflict Alert Banner */}
              {conflictWarning && conflictWarning.length > 0 && (
                <div className="rounded-2xl border border-amber-300 bg-amber-50 dark:border-amber-900/60 dark:bg-amber-950/40 p-4 text-xs text-amber-900 dark:text-amber-200">
                  <div className="flex items-center gap-2 font-bold mb-1">
                    <AlertTriangle size={16} className="text-amber-600" />
                    <span>Scheduling Overlap Warning</span>
                  </div>
                  <p>Another test is already scheduled for this class section during the same time window:</p>
                  <ul className="list-disc list-inside mt-1 font-semibold">
                    {conflictWarning.map((c) => (
                      <li key={c.id}>
                        {c.title} ({c.subject}) by {c.teacher} [{c.start_time} - {c.end_time}]
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Step 1: Basic Information */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">1. Basic Test Details</h3>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Test Title *
                    </label>
                    <input
                      type="text"
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      placeholder="e.g. Mid-Term Physics Evaluation 2026"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Class Section *
                    </label>
                    <select
                      value={formData.class_section}
                      onChange={(e) => {
                        const newClass = e.target.value;
                        const cls = assignments.find((c) => String(c.id) === String(newClass));
                        const firstSubj = cls && cls.subjects.length > 0 ? cls.subjects[0].id : "";
                        setFormData({
                          ...formData,
                          class_section: newClass,
                          subject: firstSubj,
                        });
                        checkConflicts(newClass, formData.test_date, formData.start_time, formData.end_time, editingTestId);
                      }}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none"
                    >
                      <option value="">Select assigned class section...</option>
                      {assignments.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Curriculum Subject *
                    </label>
                    <select
                      value={formData.subject}
                      onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none"
                    >
                      <option value="">Select subject...</option>
                      {availableSubjectsForSelectedClass.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.code})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Test Date *
                    </label>
                    <input
                      type="date"
                      value={formData.test_date}
                      onChange={(e) => {
                        const newDate = e.target.value;
                        setFormData({ ...formData, test_date: newDate });
                        checkConflicts(formData.class_section, newDate, formData.start_time, formData.end_time, editingTestId);
                      }}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Start Time (Window Open) *
                    </label>
                    <input
                      type="time"
                      value={formData.start_time}
                      onChange={(e) => {
                        const newTime = e.target.value;
                        setFormData({ ...formData, start_time: newTime });
                        checkConflicts(formData.class_section, formData.test_date, newTime, formData.end_time, editingTestId);
                      }}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      End Time (Window Close) *
                    </label>
                    <input
                      type="time"
                      value={formData.end_time}
                      onChange={(e) => {
                        const newTime = e.target.value;
                        setFormData({ ...formData, end_time: newTime });
                        checkConflicts(formData.class_section, formData.test_date, formData.start_time, newTime, editingTestId);
                      }}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Allowed Duration (Minutes) *
                    </label>
                    <input
                      type="number"
                      min="5"
                      max="300"
                      value={formData.duration_minutes}
                      onChange={(e) => setFormData({ ...formData, duration_minutes: Number(e.target.value) })}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Passing Marks
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={formData.passing_marks}
                      onChange={(e) => setFormData({ ...formData, passing_marks: Number(e.target.value) })}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Student Instructions
                  </label>
                  <textarea
                    rows={2}
                    value={formData.instructions}
                    onChange={(e) => setFormData({ ...formData, instructions: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-800 dark:text-slate-100 focus:outline-none"
                  />
                </div>
              </div>

              {/* Step 2: Test Security & Exam Policies */}
              <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">
                  2. Security & Evaluation Policies
                </h3>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="flex items-center gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.randomize_questions}
                      onChange={(e) => setFormData({ ...formData, randomize_questions: e.target.checked })}
                      className="size-4 rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <div>
                      <span className="text-xs font-bold block text-slate-800 dark:text-slate-200">
                        Shuffle Questions
                      </span>
                      <span className="text-[10px] text-slate-500">Each student receives randomized order</span>
                    </div>
                  </label>

                  <label className="flex items-center gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.randomize_options}
                      onChange={(e) => setFormData({ ...formData, randomize_options: e.target.checked })}
                      className="size-4 rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <div>
                      <span className="text-xs font-bold block text-slate-800 dark:text-slate-200">
                        Shuffle Options
                      </span>
                      <span className="text-[10px] text-slate-500">Shuffles MCQ A/B/C/D choices</span>
                    </div>
                  </label>

                  <label className="flex items-center gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.negative_marking}
                      onChange={(e) => setFormData({ ...formData, negative_marking: e.target.checked })}
                      className="size-4 rounded text-rose-600 focus:ring-rose-500"
                    />
                    <div>
                      <span className="text-xs font-bold block text-slate-800 dark:text-slate-200">
                        Negative Marking
                      </span>
                      <span className="text-[10px] text-slate-500">Deducts negative marks for wrong answers</span>
                    </div>
                  </label>

                  <label className="flex items-center gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.auto_submit_on_expiry}
                      onChange={(e) => setFormData({ ...formData, auto_submit_on_expiry: e.target.checked })}
                      className="size-4 rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <div>
                      <span className="text-xs font-bold block text-slate-800 dark:text-slate-200">
                        Auto-Submit on Expiry
                      </span>
                      <span className="text-[10px] text-slate-500">Submits automatically when time runs out</span>
                    </div>
                  </label>

                  <label className="flex items-center gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.can_review_answers}
                      onChange={(e) => setFormData({ ...formData, can_review_answers: e.target.checked })}
                      className="size-4 rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <div>
                      <span className="text-xs font-bold block text-slate-800 dark:text-slate-200">
                        Allow Solution Review
                      </span>
                      <span className="text-[10px] text-slate-500">Students can view answers after publish</span>
                    </div>
                  </label>

                  <label className="flex items-center gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.results_published}
                      onChange={(e) => setFormData({ ...formData, results_published: e.target.checked })}
                      className="size-4 rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <div>
                      <span className="text-xs font-bold block text-slate-800 dark:text-slate-200">
                        Results Published
                      </span>
                      <span className="text-[10px] text-slate-500">Makes scores visible to students immediately</span>
                    </div>
                  </label>
                </div>
              </div>

              {/* Step 3: Question Paper Builder */}
              <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">
                      3. Question Paper Builder ({formData.questions.length} Questions)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Supports multiple question types: Objective MCQs, Fill in Blanks, Match pairs, Numerical, and
                      Subjective essays.
                    </p>
                  </div>

                  {/* Add Question Dropdown */}
                  <div className="flex items-center gap-2">
                    <select
                      onChange={(e) => {
                        if (e.target.value) {
                          handleAddQuestion(e.target.value);
                          e.target.value = "";
                        }
                      }}
                      className="rounded-xl border border-emerald-500/50 bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 focus:outline-none"
                    >
                      <option value="">+ Add Question Type...</option>
                      {QUESTION_TYPES.map((qt) => (
                        <option key={qt.value} value={qt.value}>
                          + {qt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Question Numbers Tab Strip */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-slate-200 dark:border-slate-800">
                  {formData.questions.map((q, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActiveQuestionTab(idx)}
                      className={`size-8 shrink-0 rounded-lg text-xs font-bold transition-all flex items-center justify-center ${
                        activeQuestionTab === idx
                          ? "bg-emerald-600 text-white shadow-xs"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                      }`}
                    >
                      Q{idx + 1}
                    </button>
                  ))}
                </div>

                {/* Active Question Editor */}
                {activeQuestion && (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/60 p-4 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-800 dark:text-slate-200">
                          Question #{activeQuestionTab + 1}
                        </span>
                        <select
                          value={activeQuestion.question_type}
                          onChange={(e) => {
                            const newType = e.target.value;
                            const replacement = createDefaultQuestion(newType, activeQuestionTab + 1);
                            const updated = [...formData.questions];
                            updated[activeQuestionTab] = {
                              ...replacement,
                              content: activeQuestion.content,
                              marks: activeQuestion.marks,
                            };
                            setFormData({ ...formData, questions: updated });
                          }}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs font-semibold"
                        >
                          {QUESTION_TYPES.map((qt) => (
                            <option key={qt.value} value={qt.value}>
                              {qt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-1.5 text-xs">
                          <span className="font-semibold text-slate-500">Marks:</span>
                          <input
                            type="number"
                            step="0.5"
                            value={activeQuestion.marks}
                            onChange={(e) => {
                              const updated = [...formData.questions];
                              updated[activeQuestionTab].marks = e.target.value;
                              setFormData({ ...formData, questions: updated });
                            }}
                            className="w-16 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs font-bold text-center"
                          />
                        </div>

                        {formData.negative_marking && (
                          <div className="flex items-center gap-1.5 text-xs">
                            <span className="font-semibold text-rose-500">Neg Marks:</span>
                            <input
                              type="number"
                              step="0.25"
                              value={activeQuestion.negative_marks}
                              onChange={(e) => {
                                const updated = [...formData.questions];
                                updated[activeQuestionTab].negative_marks = e.target.value;
                                setFormData({ ...formData, questions: updated });
                              }}
                              className="w-16 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 px-2 py-1 text-xs font-bold text-center"
                            />
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => handleRemoveQuestion(activeQuestionTab)}
                          className="p-1.5 text-rose-500 hover:bg-rose-100 dark:hover:bg-rose-950/50 rounded-lg transition-colors"
                          title="Delete this question"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>

                    {/* Question Content */}
                    <div>
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Question Statement *
                      </label>
                      <textarea
                        rows={3}
                        value={activeQuestion.content}
                        onChange={(e) => {
                          const updated = [...formData.questions];
                          updated[activeQuestionTab].content = e.target.value;
                          setFormData({ ...formData, questions: updated });
                        }}
                        placeholder="Type question text here..."
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 text-xs text-slate-800 dark:text-slate-100 focus:outline-none"
                      />
                    </div>

                    {/* Code Snippet & Math Expression (Collapsible / Optional) */}
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="text-xs font-semibold text-slate-500 block mb-1">
                          Code Snippet (Optional)
                        </label>
                        <textarea
                          rows={2}
                          value={activeQuestion.code_snippet || ""}
                          onChange={(e) => {
                            const updated = [...formData.questions];
                            updated[activeQuestionTab].code_snippet = e.target.value;
                            setFormData({ ...formData, questions: updated });
                          }}
                          placeholder="e.g. def calculate_velocity(t):"
                          className="w-full font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-slate-500 block mb-1">
                          Math Formula (LaTeX / Unicode)
                        </label>
                        <input
                          type="text"
                          value={activeQuestion.math_expression || ""}
                          onChange={(e) => {
                            const updated = [...formData.questions];
                            updated[activeQuestionTab].math_expression = e.target.value;
                            setFormData({ ...formData, questions: updated });
                          }}
                          placeholder="e.g. E = mc^2 or \\int_{0}^{\\infty} x dx"
                          className="w-full font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs"
                        />
                      </div>
                    </div>

                    {/* TYPE-SPECIFIC EDITOR */}
                    {/* 1. MCQ & TRUE/FALSE OPTIONS */}
                    {(activeQuestion.question_type === "MCQ_SINGLE" ||
                      activeQuestion.question_type === "MCQ_MULTIPLE" ||
                      activeQuestion.question_type === "TRUE_FALSE") && (
                      <div className="space-y-2 pt-2">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                          Options & Correct Answer Key *
                        </label>
                        <div className="space-y-2">
                          {(activeQuestion.options || []).map((opt, optIdx) => (
                            <div key={optIdx} className="flex items-center gap-2">
                              <input
                                type={activeQuestion.question_type === "MCQ_MULTIPLE" ? "checkbox" : "radio"}
                                name={`correct_opt_${activeQuestionTab}`}
                                checked={opt.is_correct}
                                onChange={(e) => {
                                  const updated = [...formData.questions];
                                  if (activeQuestion.question_type === "MCQ_MULTIPLE") {
                                    updated[activeQuestionTab].options[optIdx].is_correct = e.target.checked;
                                  } else {
                                    updated[activeQuestionTab].options.forEach((o, i) => {
                                      o.is_correct = i === optIdx;
                                    });
                                  }
                                  setFormData({ ...formData, questions: updated });
                                }}
                                className="size-4 text-emerald-600 focus:ring-emerald-500"
                              />
                              <input
                                type="text"
                                value={opt.text}
                                onChange={(e) => {
                                  const updated = [...formData.questions];
                                  updated[activeQuestionTab].options[optIdx].text = e.target.value;
                                  setFormData({ ...formData, questions: updated });
                                }}
                                placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100"
                              />
                              {activeQuestion.question_type !== "TRUE_FALSE" && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const updated = [...formData.questions];
                                    updated[activeQuestionTab].options = updated[activeQuestionTab].options.filter(
                                      (_, i) => i !== optIdx
                                    );
                                    setFormData({ ...formData, questions: updated });
                                  }}
                                  className="text-slate-400 hover:text-rose-500 p-1"
                                >
                                  <X size={14} />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>

                        {activeQuestion.question_type !== "TRUE_FALSE" && (
                          <button
                            type="button"
                            onClick={() => {
                              const updated = [...formData.questions];
                              const nextOrder = (updated[activeQuestionTab].options || []).length + 1;
                              updated[activeQuestionTab].options.push({
                                order: nextOrder,
                                text: `Option ${String.fromCharCode(64 + nextOrder)}`,
                                is_correct: false,
                              });
                              setFormData({ ...formData, questions: updated });
                            }}
                            className="mt-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                          >
                            + Add Option
                          </button>
                        )}
                      </div>
                    )}

                    {/* 2. NUMERICAL */}
                    {activeQuestion.question_type === "NUMERICAL" && (
                      <div className="grid gap-3 sm:grid-cols-2 pt-2">
                        <div>
                          <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                            Exact Numerical Answer *
                          </label>
                          <input
                            type="number"
                            step="any"
                            value={activeQuestion.numerical_answer || ""}
                            onChange={(e) => {
                              const updated = [...formData.questions];
                              updated[activeQuestionTab].numerical_answer = e.target.value;
                              setFormData({ ...formData, questions: updated });
                            }}
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-bold"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                            Acceptable Margin (± Tolerance)
                          </label>
                          <input
                            type="number"
                            step="any"
                            value={activeQuestion.numerical_tolerance || "0.0"}
                            onChange={(e) => {
                              const updated = [...formData.questions];
                              updated[activeQuestionTab].numerical_tolerance = e.target.value;
                              setFormData({ ...formData, questions: updated });
                            }}
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-bold"
                          />
                        </div>
                      </div>
                    )}

                    {/* 3. FILL IN THE BLANKS */}
                    {activeQuestion.question_type === "FILL_BLANKS" && (
                      <div className="space-y-2 pt-2">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                          Accepted Answers for Blanks (Case-insensitive)
                        </label>
                        <p className="text-[11px] text-slate-500">
                          Enter comma-separated accepted alternatives for each blank position.
                        </p>
                        {(activeQuestion.accepted_blanks || []).map((blankVals, bIdx) => (
                          <div key={bIdx} className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-400">Blank #{bIdx + 1}:</span>
                            <input
                              type="text"
                              value={Array.isArray(blankVals) ? blankVals.join(", ") : blankVals}
                              onChange={(e) => {
                                const updated = [...formData.questions];
                                const vals = e.target.value.split(",").map((v) => v.trim());
                                updated[activeQuestionTab].accepted_blanks[bIdx] = vals;
                                setFormData({ ...formData, questions: updated });
                              }}
                              placeholder="e.g. photosynthesis, light synthesis"
                              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const updated = [...formData.questions];
                                updated[activeQuestionTab].accepted_blanks = updated[
                                  activeQuestionTab
                                ].accepted_blanks.filter((_, i) => i !== bIdx);
                                setFormData({ ...formData, questions: updated });
                              }}
                              className="text-slate-400 hover:text-rose-500"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            const updated = [...formData.questions];
                            if (!updated[activeQuestionTab].accepted_blanks) {
                              updated[activeQuestionTab].accepted_blanks = [];
                            }
                            updated[activeQuestionTab].accepted_blanks.push([""]);
                            setFormData({ ...formData, questions: updated });
                          }}
                          className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                        >
                          + Add Another Blank
                        </button>
                      </div>
                    )}

                    {/* 4. MATCH THE FOLLOWING */}
                    {activeQuestion.question_type === "MATCH_FOLLOWING" && (
                      <div className="space-y-2 pt-2">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                          Matching Pairs (Left Key &rarr; Right Match)
                        </label>
                        <div className="space-y-2">
                          {(activeQuestion.match_pairs || []).map((pair, pIdx) => (
                            <div key={pIdx} className="flex items-center gap-2">
                              <input
                                type="text"
                                value={pair.left || ""}
                                onChange={(e) => {
                                  const updated = [...formData.questions];
                                  updated[activeQuestionTab].match_pairs[pIdx].left = e.target.value;
                                  setFormData({ ...formData, questions: updated });
                                }}
                                placeholder="Left side (e.g. Mitochondria)"
                                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs"
                              />
                              <span className="text-slate-400 font-bold">&rarr;</span>
                              <input
                                type="text"
                                value={pair.right || ""}
                                onChange={(e) => {
                                  const updated = [...formData.questions];
                                  updated[activeQuestionTab].match_pairs[pIdx].right = e.target.value;
                                  setFormData({ ...formData, questions: updated });
                                }}
                                placeholder="Right match (e.g. Powerhouse of the cell)"
                                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = [...formData.questions];
                                  updated[activeQuestionTab].match_pairs = updated[
                                    activeQuestionTab
                                  ].match_pairs.filter((_, i) => i !== pIdx);
                                  setFormData({ ...formData, questions: updated });
                                }}
                                className="text-slate-400 hover:text-rose-500"
                              >
                                <X size={14} />
                              </button>
                            </div>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const updated = [...formData.questions];
                            if (!updated[activeQuestionTab].match_pairs) {
                              updated[activeQuestionTab].match_pairs = [];
                            }
                            updated[activeQuestionTab].match_pairs.push({ left: "", right: "" });
                            setFormData({ ...formData, questions: updated });
                          }}
                          className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                        >
                          + Add Matching Pair
                        </button>
                      </div>
                    )}

                    {/* 5. SHORT / LONG ANSWER */}
                    {(activeQuestion.question_type === "SHORT_ANSWER" ||
                      activeQuestion.question_type === "LONG_ANSWER") && (
                      <div className="pt-2 space-y-3">
                        <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 dark:border-indigo-900/40 dark:bg-indigo-950/20 p-3 text-xs text-indigo-900 dark:text-indigo-200">
                          <p className="font-bold flex items-center gap-1.5">
                            <ShieldCheck size={14} /> Subjective Question Auto-Grading & Guidance
                          </p>
                          <p className="mt-0.5 text-[11px]">
                            If you provide accepted keywords or an answer explanation below, the system will automatically match keywords and calculate marks immediately when the student submits! You can also review or adjust marks manually anytime.
                          </p>
                        </div>

                        {activeQuestion.question_type === "SHORT_ANSWER" && (
                          <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                              Accepted Keywords / Expected Answer Key (Comma-separated)
                            </label>
                            <input
                              type="text"
                              value={
                                Array.isArray(activeQuestion.accepted_keywords)
                                  ? activeQuestion.accepted_keywords.join(", ")
                                  : activeQuestion.accepted_keywords || ""
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                const updated = [...formData.questions];
                                updated[activeQuestionTab].accepted_keywords = val
                                  .split(",")
                                  .map((k) => k.trim())
                                  .filter(Boolean);
                                setFormData({ ...formData, questions: updated });
                              }}
                              placeholder="e.g. mitochondria, powerhouse, ATP"
                              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                            />
                            <p className="text-[10px] text-slate-400 mt-1">
                              When students include these keywords in their response, marks are awarded automatically.
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Explanation */}
                    <div className="pt-2">
                      <label className="text-xs font-semibold text-slate-500 block mb-1">
                        Answer Explanation / Solution Guide (Shown to students post-release)
                      </label>
                      <textarea
                        rows={2}
                        value={activeQuestion.explanation || ""}
                        onChange={(e) => {
                          const updated = [...formData.questions];
                          updated[activeQuestionTab].explanation = e.target.value;
                          setFormData({ ...formData, questions: updated });
                        }}
                        placeholder="Explain the step-by-step reasoning or formula..."
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5 text-xs text-slate-800 dark:text-slate-100 focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between border-t border-slate-200 dark:border-slate-800 px-6 py-4 bg-slate-50 dark:bg-slate-950/80 gap-3">
              <div className="text-xs text-slate-500">
                Total Questions: <strong>{formData.questions.length}</strong> • Total Marks:{" "}
                <strong>
                  {formData.questions.reduce((sum, q) => sum + (parseFloat(q.marks) || 0), 0).toFixed(2)}
                </strong>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTestModalOpen(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveTest("DRAFT")}
                  disabled={savingTest}
                  className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 disabled:opacity-50"
                >
                  Save as Draft
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveTest("PUBLISHED")}
                  disabled={savingTest}
                  className="rounded-xl bg-linear-to-r from-emerald-600 to-teal-600 px-5 py-2 text-xs font-bold text-white shadow-md shadow-emerald-600/25 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50"
                >
                  {savingTest ? "Saving..." : "Save & Publish"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUBMISSIONS & EVALUATION DRAWER / MODAL */}
      {/* ========================================================================= */}
      {submissionsModalOpen && activeTestForSubmissions && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-4xl rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4 bg-slate-50/80 dark:bg-slate-950/60">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-600/30">
                  <Users size={20} />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Submissions: {activeTestForSubmissions.title}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {activeTestForSubmissions.class_section_name} • {activeTestForSubmissions.subject_name} • Total:{" "}
                    {submissionsList.length} Students ({submittedCount} Submitted, {notSubmittedCount} Not Submitted)
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAutoCalculateMarks}
                  disabled={calculatingMarks || submittedCount === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 text-white px-3 py-1.5 text-xs font-semibold hover:bg-indigo-500 shadow-xs disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  title="Automatically recalculate and award marks based on teacher's answers and keywords"
                >
                  <Sparkles size={14} className={calculatingMarks ? "animate-spin" : ""} />
                  <span>{calculatingMarks ? "Calculating..." : "Auto-Calculate Marks"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handlePublishResults(activeTestForSubmissions.id)}
                  className="rounded-xl bg-emerald-600 text-white px-3 py-1.5 text-xs font-semibold hover:bg-emerald-500 shadow-xs"
                >
                  Publish Results to Class
                </button>

                <button
                  type="button"
                  onClick={() => setSubmissionsModalOpen(false)}
                  className="size-8 rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Submissions Filter & Search Bar */}
            <div className="px-6 py-3 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/50 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setSubmissionFilter("all")}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    submissionFilter === "all"
                      ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  All ({submissionsList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSubmissionFilter("submitted")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    submissionFilter === "submitted"
                      ? "bg-emerald-600 text-white shadow-xs"
                      : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  <span className="size-2 rounded-full bg-emerald-400" />
                  Submitted ({submittedCount})
                </button>
                <button
                  type="button"
                  onClick={() => setSubmissionFilter("not_submitted")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    submissionFilter === "not_submitted"
                      ? "bg-rose-600 text-white shadow-xs"
                      : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  <span className="size-2 rounded-full bg-rose-400" />
                  Not Submitted ({notSubmittedCount})
                </button>
              </div>

              <div className="relative min-w-[200px] max-w-xs">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search student or roll..."
                  value={submissionSearch}
                  onChange={(e) => setSubmissionSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            {/* Submissions Table */}
            <div className="flex-1 overflow-y-auto p-6">
              {loadingSubmissions ? (
                <LoadingSpinner text="Loading student submissions..." />
              ) : submissionsList.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="No enrolled students found"
                  description="No active students are currently enrolled in this class section."
                />
              ) : filteredSubmissionsList.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  No students match the current filter "{submissionFilter}".
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] font-bold">
                      <tr>
                        <th className="px-4 py-3">Student Name</th>
                        <th className="px-4 py-3">Roll / ID</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Evaluation</th>
                        <th className="px-4 py-3 text-right">Marks</th>
                        <th className="px-4 py-3 text-right">Percentage</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredSubmissionsList.map((sub) => {
                        const isSub = Boolean(
                          sub.is_submitted ||
                          sub.status === "SUBMITTED" ||
                          sub.status === "EVALUATED" ||
                          sub.status === "TIMED_OUT"
                        );
                        return (
                          <tr key={sub.id || sub.student_id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                            <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                              <div>{sub.student_name}</div>
                              {sub.submitted_at && (
                                <div className="text-[10px] text-slate-400 font-normal">
                                  {new Date(sub.submitted_at).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-slate-500 font-mono">
                              {sub.student_admission_number || sub.admission_number || "-"}
                            </td>
                            <td className="px-4 py-3">
                              {sub.status === "EVALUATED" ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300">
                                  <CheckCircle2 size={10} /> Evaluated
                                </span>
                              ) : sub.status === "SUBMITTED" ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-100 text-teal-800 dark:bg-teal-950/80 dark:text-teal-300">
                                  <Check size={10} /> Submitted
                                </span>
                              ) : sub.status === "TIMED_OUT" ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300">
                                  <Clock size={10} /> Timed Out
                                </span>
                              ) : sub.status === "IN_PROGRESS" ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                                  <RotateCcw size={10} className="animate-spin" /> In Progress
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900/40">
                                  <XCircle size={10} /> Not Submitted
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              {isSub ? (
                                <span
                                  className={`text-[11px] font-semibold ${
                                    sub.evaluation_status === "COMPLETED"
                                      ? "text-emerald-600 dark:text-emerald-400"
                                      : "text-amber-600 dark:text-amber-400"
                                  }`}
                                >
                                  {sub.evaluation_status === "COMPLETED" ? "Completed" : "Pending Review"}
                                </span>
                              ) : (
                                <span className="text-slate-400 text-[11px]">-</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right font-bold text-slate-800 dark:text-slate-200">
                              {isSub ? (
                                <span>
                                  {sub.total_marks_obtained}{" "}
                                  <span className="text-[10px] text-slate-400 font-normal">
                                    / {activeTestForSubmissions.total_marks || "0"}
                                  </span>
                                </span>
                              ) : (
                                <span className="text-slate-400 text-xs font-normal">-</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right font-bold text-emerald-600">
                              {isSub ? `${sub.percentage}%` : <span className="text-slate-400 text-xs font-normal">-</span>}
                            </td>
                            <td className="px-4 py-3 text-right space-x-1">
                              {sub.attempt_id ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEvaluate(sub.attempt_id || sub.id)}
                                    className="px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 rounded-lg hover:bg-emerald-100 transition-colors"
                                  >
                                    Grade / View
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReopenTargetAttempt(sub);
                                      setReopenReason("");
                                    }}
                                    className="px-2 py-1 text-xs font-semibold text-amber-700 bg-amber-50 dark:bg-amber-950/60 rounded-lg hover:bg-amber-100 transition-colors"
                                    title="Reopen test attempt with extra minutes"
                                  >
                                    Reopen
                                  </button>
                                </>
                              ) : (
                                <span className="text-[11px] text-slate-400 italic px-2">No Attempt</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* EVALUATION MODAL (Grade Subjective Questions) */}
      {/* ========================================================================= */}
      {evaluateModalOpen && currentSubmissionDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-4xl rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4 bg-slate-50 dark:bg-slate-950">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Grading: {currentSubmissionDetail.student_name}
                </h3>
                <p className="text-xs text-slate-500">
                  Attempt #{currentSubmissionDetail.id} • Submitted at {currentSubmissionDetail.submitted_at || "—"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEvaluateModalOpen(false)}
                className="size-8 rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Overall Teacher Feedback
                </label>
                <textarea
                  rows={2}
                  value={currentSubmissionDetail.overall_feedback || ""}
                  onChange={(e) =>
                    setCurrentSubmissionDetail({ ...currentSubmissionDetail, overall_feedback: e.target.value })
                  }
                  placeholder="Well-structured answers. Pay more attention to formula definitions."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 text-xs"
                />
              </div>

              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Student Answers Breakdown ({currentSubmissionDetail.answers?.length || 0})
                </h4>

                {(currentSubmissionDetail.answers || []).map((ans, idx) => (
                  <div
                    key={ans.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        Q{idx + 1}: {ans.question_type}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-slate-500 font-semibold">Award Marks:</span>
                        <input
                          type="number"
                          step="0.5"
                          value={ans.marks_awarded}
                          onChange={(e) => {
                            const updated = [...currentSubmissionDetail.answers];
                            updated[idx].marks_awarded = e.target.value;
                            setCurrentSubmissionDetail({ ...currentSubmissionDetail, answers: updated });
                          }}
                          className="w-20 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-xs font-bold text-center bg-slate-50 dark:bg-slate-800"
                        />
                        <span className="text-slate-400">/ {ans.question_max_marks}</span>
                      </div>
                    </div>

                    <p className="font-semibold text-slate-700 dark:text-slate-300">{ans.question_content}</p>

                    {/* Student's Answer */}
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-2.5 font-mono text-[11px] text-slate-800 dark:text-slate-200">
                      <span className="font-bold text-slate-400 block mb-1">Student Answer:</span>
                      {ans.text_response || ans.numerical_response || JSON.stringify(ans.json_response) || "No response submitted."}
                    </div>

                    {/* Specific Feedback */}
                    <input
                      type="text"
                      value={ans.feedback || ""}
                      onChange={(e) => {
                        const updated = [...currentSubmissionDetail.answers];
                        updated[idx].feedback = e.target.value;
                        setCurrentSubmissionDetail({ ...currentSubmissionDetail, answers: updated });
                      }}
                      placeholder="Add feedback for this question..."
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end border-t border-slate-200 dark:border-slate-800 px-6 py-4 bg-slate-50 dark:bg-slate-950 gap-2">
              <button
                type="button"
                onClick={() => setEvaluateModalOpen(false)}
                className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEvaluation}
                disabled={savingEvaluation}
                className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-500 shadow-md shadow-emerald-600/20 disabled:opacity-50"
              >
                {savingEvaluation ? "Saving..." : "Save Evaluation"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* REOPEN ATTEMPT MODAL */}
      {/* ========================================================================= */}
      {reopenTargetAttempt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300 flex items-center justify-center">
                <RotateCcw size={20} />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Reopen Test Attempt</h3>
                <p className="text-xs text-slate-500">Student: {reopenTargetAttempt.student_name}</p>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Extra Time Allowed (Minutes) *
              </label>
              <input
                type="number"
                min="5"
                max="120"
                value={reopenExtraMinutes}
                onChange={(e) => setReopenExtraMinutes(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Official Audit Reason *
              </label>
              <textarea
                rows={3}
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder="e.g. Technical network disconnection during question 4. Authorized extra 15 minutes."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-xs"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReopenTargetAttempt(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReopenAttempt}
                disabled={submittingReopen}
                className="rounded-xl bg-amber-600 text-white px-5 py-2 text-xs font-bold hover:bg-amber-500 shadow-md shadow-amber-600/20 disabled:opacity-50"
              >
                {submittingReopen ? "Reopening..." : "Reopen & Grant Time"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
