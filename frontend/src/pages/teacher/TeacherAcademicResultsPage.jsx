import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Award,
  Search,
  ClipboardList,
  FileCheck2,
  Eye,
  Edit3,
  Download,
  ArrowLeft,
  RefreshCw,
  Users,
  Sparkles,
  ChevronRight,
  BookOpen,
  CheckCircle2,
  AlertCircle,
  X,
  TrendingUp,
  Wand2,
  Send,
  RotateCcw,
  ShieldCheck,
  MessageSquareQuote,
} from "lucide-react";
import { toast } from "sonner";
import api from "../../services/api";
import examinationsApi from "../../services/examinationsApi";
import Sidebar from "../../components/Sidebar";
import DashboardHeader from "../../components/DashboardHeader";
import StudentAnswerInspectionModal from "../../components/StudentAnswerInspectionModal";

export default function TeacherAcademicResultsPage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [marksData, setMarksData] = useState([]);
  const [studentSearch, setStudentSearch] = useState("");
  const [submissionFilter, setSubmissionFilter] = useState("all"); // "all" | "submitted" | "not_submitted"
  const [classFilter, setClassFilter] = useState("all");

  // Grading Modal State
  const [gradingModalOpen, setGradingModalOpen] = useState(false);
  const [gradingStudent, setGradingStudent] = useState(null);
  const [gradingType, setGradingType] = useState("test"); // "test" | "assignment"
  const [gradingTargetId, setGradingTargetId] = useState("");
  const [gradingMarks, setGradingMarks] = useState("");
  const [gradingRemarks, setGradingRemarks] = useState("");
  const [isSavingGrade, setIsSavingGrade] = useState(false);

  // Student Answers Inspection Modal State
  const [inspectModalOpen, setInspectModalOpen] = useState(false);
  const [inspectSubmissionData, setInspectSubmissionData] = useState(null);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [inspectTestId, setInspectTestId] = useState(null);
  const [inspectSubmissionId, setInspectSubmissionId] = useState(null);

  // Auto-Generated Report-Card Remarks State
  const [termLabel, setTermLabel] = useState("Current Term");
  const [remarkTone, setRemarkTone] = useState("constructive");
  const [useAiPolishOnBatch, setUseAiPolishOnBatch] = useState(false);
  const [remarksByStudent, setRemarksByStudent] = useState({});
  const [remarkDraftTexts, setRemarkDraftTexts] = useState({});
  const [busyRemarkStudents, setBusyRemarkStudents] = useState({});
  const [bulkGeneratingRemarks, setBulkGeneratingRemarks] = useState(false);

  const userRole = (
    localStorage.getItem("role") ||
    sessionStorage.getItem("role") ||
    "TEACHER"
  ).toUpperCase();
  const isPrincipal = userRole === "PRINCIPAL";

  const syncRemarksState = (list) => {
    const map = {};
    const drafts = {};
    (list || []).forEach((r) => {
      map[r.student_id] = r;
      drafts[r.student_id] = r.teacher_remark || r.ai_polished_draft || r.template_draft || "";
    });
    setRemarksByStudent(map);
    setRemarkDraftTexts(drafts);
  };

  const loadMarks = useCallback(async () => {
    setLoading(true);
    try {
      const [marksRes, remarksRes] = await Promise.allSettled([
        api.get("/teacher/my-marks/"),
        examinationsApi.getReportCardRemarks({ term_label: termLabel }),
      ]);
      if (marksRes.status === "fulfilled") {
        const list = Array.isArray(marksRes.value.data)
          ? marksRes.value.data
          : marksRes.value.data?.results || [];
        setMarksData(list);
      } else {
        toast.error("Failed to load student academic marks and evaluations.");
      }
      if (remarksRes.status === "fulfilled") {
        syncRemarksState(remarksRes.value.data?.results || []);
      }
    } catch {
      toast.error("Failed to load student academic marks and evaluations.");
    } finally {
      setLoading(false);
    }
  }, [termLabel]);

  useEffect(() => {
    loadMarks();
  }, [loadMarks]);

  // Distinct classes available in data
  const availableClasses = useMemo(() => {
    const set = new Set();
    marksData.forEach((s) => {
      if (s.class_section) set.add(s.class_section);
    });
    return Array.from(set);
  }, [marksData]);

  // Filtered marks list
  const filteredMarks = useMemo(() => {
    let list = marksData;

    if (classFilter !== "all") {
      list = list.filter((s) => s.class_section === classFilter);
    }

    if (studentSearch.trim()) {
      const q = studentSearch.toLowerCase().trim();
      list = list.filter(
        (s) =>
          (s.student_name && s.student_name.toLowerCase().includes(q)) ||
          (s.admission_number && s.admission_number.toLowerCase().includes(q)) ||
          (s.class_section && s.class_section.toLowerCase().includes(q))
      );
    }

    if (submissionFilter === "submitted") {
      list = list.filter((s) =>
        (s.marks || []).some(
          (m) =>
            m.is_submitted ||
            m.status === "SUBMITTED" ||
            m.status === "EVALUATED" ||
            m.status === "TIMED_OUT" ||
            m.marks_obtained != null
        )
      );
    } else if (submissionFilter === "not_submitted") {
      list = list.filter((s) =>
        (s.marks || []).some(
          (m) =>
            !m.is_submitted &&
            m.status !== "SUBMITTED" &&
            m.status !== "EVALUATED" &&
            m.status !== "TIMED_OUT" &&
            m.marks_obtained == null
        )
      );
    }

    return list;
  }, [marksData, studentSearch, submissionFilter, classFilter]);

  // Aggregate Stats
  const stats = useMemo(() => {
    const totalStudents = marksData.length;
    let submittedTests = 0;
    let totalAssignmentsGraded = 0;
    let totalPercentage = 0;
    let percentageCount = 0;

    marksData.forEach((s) => {
      (s.marks || []).forEach((m) => {
        if (m.is_submitted || m.status === "SUBMITTED" || m.status === "EVALUATED" || m.status === "TIMED_OUT") {
          submittedTests++;
        }
      });
      (s.assignments || []).forEach((a) => {
        if (a.marks_obtained != null || a.status === "GRADED") {
          totalAssignmentsGraded++;
        }
      });
      if (s.overall_percentage != null && !isNaN(Number(s.overall_percentage))) {
        totalPercentage += Number(s.overall_percentage);
        percentageCount++;
      }
    });

    const avgScore = percentageCount > 0 ? (totalPercentage / percentageCount).toFixed(1) : 0;
    return { totalStudents, submittedTests, totalAssignmentsGraded, avgScore };
  }, [marksData]);

  // Open Grading Modal
  const handleOpenGradingModal = (student) => {
    setGradingStudent(student);
    if (student.marks && student.marks.length > 0) {
      setGradingType("test");
      setGradingTargetId(String(student.marks[0].test_id));
      setGradingMarks(student.marks[0].marks_obtained ?? "");
      setGradingRemarks(student.marks[0].remarks ?? "");
    } else if (student.assignments && student.assignments.length > 0) {
      setGradingType("assignment");
      setGradingTargetId(String(student.assignments[0].assignment_id));
      setGradingMarks(student.assignments[0].marks_obtained ?? "");
      setGradingRemarks(student.assignments[0].remarks ?? "");
    } else {
      setGradingType("test");
      setGradingTargetId("");
      setGradingMarks("");
      setGradingRemarks("");
    }
    setGradingModalOpen(true);
  };

  // Save Marks (Tests & Assignments)
  const handleSaveMarks = async (e) => {
    e.preventDefault();
    if (!gradingStudent || !gradingTargetId) {
      toast.error("Please select a test or assignment to grade.");
      return;
    }
    if (gradingMarks === "" || isNaN(Number(gradingMarks))) {
      toast.error("Please enter marks obtained.");
      return;
    }

    setIsSavingGrade(true);
    try {
      if (gradingType === "test") {
        await api.post("/teacher/testmarks/create/", {
          student: gradingStudent.student_id,
          test: String(gradingTargetId).startsWith("exam_") ? gradingTargetId : Number(gradingTargetId),
          marks_obtained: Number(gradingMarks),
          remarks: gradingRemarks.trim(),
        });
      } else {
        await api.post("/teacher/assignments/grade/", {
          student_id: gradingStudent.student_id,
          assignment_id: Number(gradingTargetId),
          marks_obtained: Number(gradingMarks),
          remarks: gradingRemarks.trim(),
        });
      }

      toast.success(`Marks saved successfully for ${gradingStudent.student_name}!`);
      setGradingModalOpen(false);
      loadMarks();
    } catch (err) {
      const msg =
        err.response?.data?.detail ||
        err.response?.data?.marks_obtained?.[0] ||
        "Failed to save marks.";
      toast.error(msg);
    } finally {
      setIsSavingGrade(false);
    }
  };

  // Inspect Student Marked Answers
  const handleInspectStudentAnswers = async (testId, attemptId) => {
    if (!testId || !attemptId) {
      toast.error("No attempt ID found for this test submission.");
      return;
    }
    setInspectTestId(testId);
    setInspectSubmissionId(attemptId);
    setInspectLoading(true);
    setInspectModalOpen(true);

    try {
      const res = await api.get(`/tests/${testId}/submissions/${attemptId}/`);
      setInspectSubmissionData(res.data);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Could not retrieve student marked answers.");
      setInspectModalOpen(false);
    } finally {
      setInspectLoading(false);
    }
  };

  // Save Evaluation from Inspection Modal
  const handleSaveEvaluation = async (subToSave) => {
    try {
      const qList = subToSave?.all_questions_review || subToSave?.answers || [];
      const evaluations = qList
        .filter((a) => a.id && !String(a.id).startsWith("unanswered_"))
        .map((a) => ({
          answer_id: a.id,
          marks_awarded: a.marks_awarded,
          feedback: a.feedback || "",
        }));

      await api.post(
        `/tests/${inspectTestId}/submissions/${inspectSubmissionId}/evaluate/`,
        {
          overall_feedback: subToSave?.overall_feedback || "",
          evaluations,
          finalize: true,
        }
      );
      toast.success("Evaluation and marks saved successfully!");
      setInspectModalOpen(false);
      loadMarks();
    } catch (err) {
      toast.error(err.response?.data?.error || err.response?.data?.detail || "Failed to save submission evaluation.");
      throw err;
    }
  };

  // Report-Card Remark Handlers (Template-First -> Optional LLM Polish -> Teacher Approve/Publish)
  const handleGenerateStudentRemark = async (studentId, polishWithLlm = false) => {
    setBusyRemarkStudents((prev) => ({ ...prev, [studentId]: true }));
    try {
      const res = await examinationsApi.generateReportCardRemarks({
        student_id: studentId,
        term_label: termLabel,
        polish_with_llm: polishWithLlm,
        tone: remarkTone,
      });
      const created = res.data?.results?.[0];
      if (created) {
        setRemarksByStudent((prev) => ({ ...prev, [studentId]: created }));
        setRemarkDraftTexts((prev) => ({
          ...prev,
          [studentId]: created.teacher_remark || created.ai_polished_draft || created.template_draft || "",
        }));
      }
      if (polishWithLlm && res.data?.llm && !res.data.llm.llm_used) {
        toast.info(res.data.llm.fallback_reason || "Using deterministic template draft (AI unavailable).");
      } else {
        toast.success(
          polishWithLlm
            ? "Template generated + AI polish applied (Draft ready for review)."
            : "Template-first remark draft generated (ready for review)."
        );
      }
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to generate report-card remark.");
    } finally {
      setBusyRemarkStudents((prev) => ({ ...prev, [studentId]: false }));
    }
  };

  const handleBulkGenerateRemarks = async () => {
    const ids = filteredMarks.map((s) => s.student_id).filter(Boolean);
    if (ids.length === 0) {
      toast.error("No students matching the current filter.");
      return;
    }
    setBulkGeneratingRemarks(true);
    try {
      const res = await examinationsApi.generateReportCardRemarks({
        student_ids: ids,
        term_label: termLabel,
        polish_with_llm: useAiPolishOnBatch,
        tone: remarkTone,
      });
      const updatedList = res.data?.results || [];
      setRemarksByStudent((prev) => {
        const next = { ...prev };
        updatedList.forEach((r) => {
          next[r.student_id] = r;
        });
        return next;
      });
      setRemarkDraftTexts((prev) => {
        const next = { ...prev };
        updatedList.forEach((r) => {
          next[r.student_id] = r.teacher_remark || r.ai_polished_draft || r.template_draft || "";
        });
        return next;
      });
      toast.success(`Generated ${updatedList.length} report-card draft remark(s) for review.`);
      if (useAiPolishOnBatch && res.data?.llm && !res.data.llm.llm_used) {
        toast.info(res.data.llm.fallback_reason || "Using deterministic template rules.");
      }
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to generate batch remarks.");
    } finally {
      setBulkGeneratingRemarks(false);
    }
  };

  const handleRemarkAction = async (studentId, action) => {
    const remarkObj = remarksByStudent[studentId];
    if (!remarkObj) {
      toast.error("Generate a template draft first.");
      return;
    }
    const textValue = (remarkDraftTexts[studentId] ?? remarkObj.teacher_remark ?? "").trim();
    if ((action === "approve" || action === "publish") && !textValue) {
      toast.error("Remark text cannot be empty before approval or publishing.");
      return;
    }
    setBusyRemarkStudents((prev) => ({ ...prev, [studentId]: true }));
    try {
      const res = await examinationsApi.approveReportCardRemark(remarkObj.id, {
        teacher_remark: textValue,
        action,
      });
      setRemarksByStudent((prev) => ({ ...prev, [studentId]: res.data }));
      setRemarkDraftTexts((prev) => ({ ...prev, [studentId]: res.data.teacher_remark || "" }));
      const msgMap = {
        save_draft: "Draft remark saved.",
        approve: "Remark approved (ready to publish).",
        publish: "Report-card remark approved & published to student!",
        unpublish: "Remark unpublished from student view.",
      };
      toast.success(msgMap[action] || "Remark updated.");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to update remark status.");
    } finally {
      setBusyRemarkStudents((prev) => ({ ...prev, [studentId]: false }));
    }
  };

  const handlePublishAllApprovedRemarks = async () => {
    const approvedIds = filteredMarks
      .map((s) => remarksByStudent[s.student_id])
      .filter((r) => r && r.status === "APPROVED" && (r.teacher_remark || "").trim())
      .map((r) => r.id);

    if (approvedIds.length === 0) {
      toast.info("Approve one or more draft remarks first before bulk publishing.");
      return;
    }
    setBulkGeneratingRemarks(true);
    try {
      const res = await examinationsApi.publishBulkReportCardRemarks({ remark_ids: approvedIds });
      toast.success(`Published ${res.data?.published_count || approvedIds.length} approved remark(s)!`);
      loadMarks();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to publish approved remarks.");
    } finally {
      setBulkGeneratingRemarks(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 transition-colors">
      <Sidebar
        role={isPrincipal ? "PRINCIPAL" : "TEACHER"}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <DashboardHeader
          title="Student Academic Results & Evaluations"
          subtitle="Inspect online examination marked answers, grade assignments, and manage class score sheets"
          onOpenSidebar={() => setSidebarOpen(true)}
          actions={
            <div className="flex items-center gap-2">
              <Link
                to="/teacher/examinations"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <FileCheck2 size={14} className="text-emerald-600 dark:text-emerald-400" />
                <span>Examinations</span>
              </Link>
              <button
                type="button"
                onClick={loadMarks}
                disabled={loading}
                className="flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors"
                title="Refresh Results"
              >
                <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
              </button>
            </div>
          }
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {/* Breadcrumb Navigation */}
          <div className="flex items-center justify-between">
            <Link
              to={isPrincipal ? "/principal/dashboard" : "/teacher/dashboard"}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-emerald-600 dark:text-slate-400 dark:hover:text-emerald-400 transition-colors"
            >
              <ArrowLeft size={14} />
              <span>Back to Dashboard</span>
            </Link>

            <span className="text-xs text-slate-400">
              Showing <strong>{filteredMarks.length}</strong> of {marksData.length} Students
            </span>
          </div>

          {/* 4 KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <motion.div
              whileHover={{ y: -2 }}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Total Students
                </span>
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/60 p-2 text-emerald-600 dark:text-emerald-400">
                  <Users size={16} />
                </div>
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
                {loading ? "…" : stats.totalStudents}
              </p>
              <span className="text-[10px] text-slate-400">Enrolled across class sections</span>
            </motion.div>

            <motion.div
              whileHover={{ y: -2 }}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Test Submissions
                </span>
                <div className="rounded-xl bg-teal-50 dark:bg-teal-950/60 p-2 text-teal-600 dark:text-teal-400">
                  <FileCheck2 size={16} />
                </div>
              </div>
              <p className="mt-2 text-2xl font-bold text-teal-600 dark:text-teal-400">
                {loading ? "…" : stats.submittedTests}
              </p>
              <span className="text-[10px] text-slate-400">Online test attempts recorded</span>
            </motion.div>

            <motion.div
              whileHover={{ y: -2 }}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Graded Assignments
                </span>
                <div className="rounded-xl bg-indigo-50 dark:bg-indigo-950/60 p-2 text-indigo-600 dark:text-indigo-400">
                  <ClipboardList size={16} />
                </div>
              </div>
              <p className="mt-2 text-2xl font-bold text-indigo-600 dark:text-indigo-400">
                {loading ? "…" : stats.totalAssignmentsGraded}
              </p>
              <span className="text-[10px] text-slate-400">Homework & assignments assessed</span>
            </motion.div>

            <motion.div
              whileHover={{ y: -2 }}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Average Score
                </span>
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/60 p-2 text-amber-600 dark:text-amber-400">
                  <TrendingUp size={16} />
                </div>
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
                {loading ? "…" : `${stats.avgScore}%`}
              </p>
              <span className="text-[10px] text-slate-400">Overall class performance average</span>
            </motion.div>
          </div>

          {/* Search, Status Tabs & Filters Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
            {/* Status Tabs */}
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700 text-xs">
              <button
                type="button"
                onClick={() => setSubmissionFilter("all")}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                  submissionFilter === "all"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                All Students
              </button>
              <button
                type="button"
                onClick={() => setSubmissionFilter("submitted")}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                  submissionFilter === "submitted"
                    ? "bg-teal-600 text-white shadow-xs"
                    : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                Submitted Tests
              </button>
              <button
                type="button"
                onClick={() => setSubmissionFilter("not_submitted")}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                  submissionFilter === "not_submitted"
                    ? "bg-rose-600 text-white shadow-xs"
                    : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                Not Submitted
              </button>
            </div>

            {/* Class Filter & Search */}
            <div className="flex flex-wrap items-center gap-3">
              {availableClasses.length > 0 && (
                <select
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 py-2 px-3 text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none focus:border-emerald-500"
                >
                  <option value="all">All Class Sections</option>
                  {availableClasses.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              )}

              <div className="relative min-w-[220px]">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Search student or roll no..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          </div>

          {/* Auto-Generated Report-Card Remarks Studio Bar */}
          <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/50 bg-gradient-to-r from-emerald-50/80 via-white to-teal-50/70 dark:from-emerald-950/30 dark:via-slate-900 dark:to-teal-950/30 p-4 shadow-xs">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="rounded-xl bg-emerald-600 p-2.5 text-white shadow-xs shrink-0">
                  <MessageSquareQuote size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Auto-Generated Report-Card Remarks</span>
                    <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/70 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      Template-First • Human Approved
                    </span>
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Rule thresholds convert marks, subject trends, assignments, and attendance into instant comments. Optionally polish with AI, then edit &amp; approve before students see them.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={termLabel}
                  onChange={(e) => setTermLabel(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                  title="Report Card Term"
                >
                  <option value="Current Term">Current Term</option>
                  <option value="Term 1">Term 1</option>
                  <option value="Mid-Term">Mid-Term</option>
                  <option value="Term 2">Term 2</option>
                  <option value="Final Term">Final Term</option>
                </select>

                <select
                  value={remarkTone}
                  onChange={(e) => setRemarkTone(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                  title="AI Polish Tone"
                >
                  <option value="constructive">Tone: Constructive</option>
                  <option value="encouraging">Tone: Encouraging</option>
                  <option value="formal">Tone: Formal</option>
                </select>

                <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useAiPolishOnBatch}
                    onChange={(e) => setUseAiPolishOnBatch(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>AI Polish Pass</span>
                </label>

                <button
                  type="button"
                  onClick={handleBulkGenerateRemarks}
                  disabled={bulkGeneratingRemarks || filteredMarks.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-500 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Wand2 size={14} className={bulkGeneratingRemarks ? "animate-spin" : ""} />
                  <span>{bulkGeneratingRemarks ? "Generating..." : "Generate Class Drafts"}</span>
                </button>

                <button
                  type="button"
                  onClick={handlePublishAllApprovedRemarks}
                  disabled={bulkGeneratingRemarks}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-teal-300 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/60 px-3.5 py-2 text-xs font-bold text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/50 transition-colors cursor-pointer"
                >
                  <Send size={13} />
                  <span>Publish Approved</span>
                </button>
              </div>
            </div>
          </div>

          {/* Student Academic Results List */}
          <div className="space-y-4">
            {loading ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center text-xs text-slate-400">
                <RefreshCw size={24} className="animate-spin mx-auto text-emerald-600 mb-2" />
                <p>Loading student academic results & evaluation dossiers...</p>
              </div>
            ) : filteredMarks.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center text-xs text-slate-400">
                <Award className="mx-auto text-slate-300 dark:text-slate-600 mb-2" size={36} />
                <p className="font-bold text-slate-700 dark:text-slate-300 text-sm">No student evaluations found</p>
                <p className="mt-1">Students will appear once assigned to your classes or when tests and assignments are created.</p>
              </div>
            ) : (
              filteredMarks.map((student) => {
                const hasTests = student.marks && student.marks.length > 0;
                const hasAssignments = student.assignments && student.assignments.length > 0;

                return (
                  <motion.div
                    key={student.student_id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs hover:border-emerald-300 dark:hover:border-emerald-700 transition-all"
                  >
                    {/* Student Dossier Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-3">
                        <div className="size-11 rounded-2xl bg-linear-to-tr from-emerald-500 to-teal-600 text-white flex items-center justify-center font-bold text-sm shadow-md shadow-emerald-500/20">
                          {student.student_name ? student.student_name.charAt(0).toUpperCase() : "S"}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-base font-bold text-slate-900 dark:text-white">
                              {student.student_name}
                            </h4>
                            <span className="font-mono text-xs bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md text-slate-600 dark:text-slate-300 font-semibold border border-slate-200/60 dark:border-slate-700/60">
                              {student.admission_number}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Class Section: <strong className="text-emerald-700 dark:text-emerald-400">{student.class_section}</strong>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 self-end sm:self-center">
                        {student.overall_percentage != null && (
                          <div className="text-right">
                            <span className="text-[10px] uppercase font-bold text-slate-400 block">Performance</span>
                            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800">
                              {student.overall_percentage}% Avg
                            </span>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => handleOpenGradingModal(student)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-500 transition-colors cursor-pointer"
                        >
                          <Edit3 size={13} />
                          <span>Provide Marks</span>
                        </button>
                      </div>
                    </div>

                    {/* Tests & Assignments Grids */}
                    <div className="mt-4 grid gap-4 lg:grid-cols-2">
                      {/* Tests & Quizzes */}
                      <div className="rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-950/40 p-4">
                        <span className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5 mb-3">
                          <FileCheck2 size={14} className="text-emerald-600" />
                          Tests & Online Exams
                        </span>

                        {!hasTests ? (
                          <p className="text-xs text-slate-400 italic">No tests recorded for this student.</p>
                        ) : (
                          <div className="space-y-2">
                            {student.marks.map((m, idx) => {
                              const isSub = m.is_submitted || m.status === "SUBMITTED" || m.status === "EVALUATED" || m.status === "TIMED_OUT";
                              const isEval = m.status === "EVALUATED";
                              const isInProg = m.status === "IN_PROGRESS";

                              return (
                                <div
                                  key={m.test_id || idx}
                                  className="flex items-center justify-between text-xs py-2 px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800"
                                >
                                  <div className="min-w-0 pr-2">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="font-semibold text-slate-800 dark:text-slate-200">{m.test_name}</span>
                                      <span className="text-[10px] text-slate-400">({m.subject})</span>
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                          isEval
                                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                            : isSub
                                            ? "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300"
                                            : isInProg
                                            ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                                            : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                                        }`}
                                      >
                                        {isEval
                                          ? "Evaluated"
                                          : isSub
                                          ? (m.status === "TIMED_OUT" ? "Submitted (Time Expired)" : "Submitted")
                                          : isInProg
                                          ? "In Progress"
                                          : "Not Submitted"}
                                      </span>
                                    </div>
                                    {m.remarks && (
                                      <p className="text-[10px] text-slate-500 italic mt-0.5">"{m.remarks}"</p>
                                    )}
                                  </div>

                                  <div className="text-right shrink-0 flex items-center gap-2">
                                    {m.marks_obtained != null ? (
                                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                        {m.marks_obtained} / {m.total_marks}
                                      </span>
                                    ) : isSub ? (
                                      <span className="text-[10px] font-semibold text-teal-600 dark:text-teal-400">Submitted</span>
                                    ) : isInProg ? (
                                      <span className="text-[10px] font-semibold text-amber-600">In Progress</span>
                                    ) : (
                                      <span className="text-[10px] font-medium text-rose-500">Not Submitted</span>
                                    )}

                                    {m.attempt_id && isSub && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleInspectStudentAnswers(
                                            m.raw_test_id || String(m.test_id).replace("exam_", ""),
                                            m.attempt_id
                                          )
                                        }
                                        className="inline-flex items-center gap-1 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 px-2.5 py-1 text-[11px] font-bold border border-indigo-200 dark:border-indigo-800 transition-colors cursor-pointer"
                                        title="View student's marked answers"
                                      >
                                        <Eye size={12} />
                                        <span>Answers</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Assignments & Homework */}
                      <div className="rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-950/40 p-4">
                        <span className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5 mb-3">
                          <ClipboardList size={14} className="text-teal-600" />
                          Assignments & Homework
                        </span>

                        {!hasAssignments ? (
                          <p className="text-xs text-slate-400 italic">No assignments posted for this student.</p>
                        ) : (
                          <div className="space-y-2">
                            {student.assignments.map((a, idx) => (
                              <div
                                key={a.assignment_id || idx}
                                className="flex items-center justify-between text-xs py-2 px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800"
                              >
                                <div className="min-w-0 pr-2">
                                  <span className="font-semibold text-slate-800 dark:text-slate-200 truncate block">
                                    {a.assignment_title}
                                  </span>
                                  <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                                    <span>{a.subject}</span>
                                    {a.status && (
                                      <span
                                        className={`px-1 rounded text-[9px] font-bold ${
                                          a.status === "GRADED"
                                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                            : a.status === "SUBMITTED"
                                            ? "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300"
                                            : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                                        }`}
                                      >
                                        {a.status}
                                      </span>
                                    )}
                                    {a.file && (
                                      <a
                                        href={a.file}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-0.5"
                                      >
                                        <Download size={10} /> File
                                      </a>
                                    )}
                                  </div>
                                  {a.remarks && (
                                    <p className="text-[10px] text-slate-500 italic mt-0.5">"{a.remarks}"</p>
                                  )}
                                </div>
                                <div className="text-right shrink-0">
                                  {a.marks_obtained != null ? (
                                    <span className="font-bold text-teal-600 dark:text-teal-400">
                                      {a.marks_obtained} / {a.max_marks || 100}
                                    </span>
                                  ) : (
                                    <span className="text-[11px] font-medium text-slate-400">
                                      {a.status === "SUBMITTED" ? "Needs Grading" : "Pending"}
                                    </span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Auto-Generated Report-Card Remark (Teacher Review & Approval Gate) */}
                    {(() => {
                      const rem = remarksByStudent[student.student_id];
                      const draftVal = remarkDraftTexts[student.student_id] ?? "";
                      const isBusy = Boolean(busyRemarkStudents[student.student_id]);
                      const statsSnap = rem?.stats_snapshot || {};
                      const hl = statsSnap.highlights || {};

                      return (
                        <div className="mt-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-200/60 dark:border-slate-800">
                            <div className="flex flex-wrap items-center gap-2">
                              <MessageSquareQuote size={15} className="text-emerald-600 dark:text-emerald-400" />
                              <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                                Report-Card Remark ({termLabel})
                              </span>
                              {rem ? (
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                                    rem.status === "PUBLISHED"
                                      ? "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
                                      : rem.status === "APPROVED"
                                      ? "bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800"
                                      : "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800"
                                  }`}
                                >
                                  {rem.status === "PUBLISHED"
                                    ? "Published to Student"
                                    : rem.status === "APPROVED"
                                    ? "Teacher Approved"
                                    : "Draft • Needs Review"}
                                </span>
                              ) : (
                                <span className="rounded-full bg-slate-200/70 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                  Not Generated
                                </span>
                              )}
                              {rem?.generation_mode && (
                                <span className="text-[10px] text-slate-400 font-medium">
                                  • {rem.generation_mode.replace("_", " ")}
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleGenerateStudentRemark(student.student_id, false)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-emerald-400 hover:text-emerald-600 disabled:opacity-50 transition-colors cursor-pointer"
                              >
                                <Wand2 size={12} className="text-emerald-600" />
                                <span>{rem ? "Regenerate Template" : "Template Draft"}</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleGenerateStudentRemark(student.student_id, true)}
                                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 px-2.5 py-1 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 disabled:opacity-50 transition-colors cursor-pointer"
                                title="Run optional LLM polish pass grounded strictly on computed stats"
                              >
                                <Sparkles size={12} />
                                <span>AI Polish</span>
                              </button>
                            </div>
                          </div>

                          {/* Verified DB Stat Highlights */}
                          {rem && (
                            <div className="mt-2.5 flex flex-wrap gap-1.5 text-[10px]">
                              {statsSnap.overall_percentage != null && (
                                <span className="rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2 py-0.5 font-semibold text-slate-700 dark:text-slate-300">
                                  Overall: {statsSnap.overall_percentage}%
                                </span>
                              )}
                              {hl.best_improved && (
                                <span className="rounded-md bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                                  Improved +{hl.best_improved.delta}% in {hl.best_improved.subject}
                                </span>
                              )}
                              {hl.focus_subject && (
                                <span className="rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-2 py-0.5 font-semibold text-amber-700 dark:text-amber-300">
                                  Needs Practice: {hl.focus_subject.subject} ({hl.focus_subject.avg_percentage}%)
                                </span>
                              )}
                              {statsSnap.attendance_percentage != null && (
                                <span className="rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2 py-0.5 font-semibold text-slate-700 dark:text-slate-300">
                                  Attendance: {statsSnap.attendance_percentage}%
                                </span>
                              )}
                            </div>
                          )}

                          {rem ? (
                            <div className="mt-3 space-y-2.5">
                              <textarea
                                rows={2}
                                value={draftVal}
                                onChange={(e) =>
                                  setRemarkDraftTexts((prev) => ({
                                    ...prev,
                                    [student.student_id]: e.target.value,
                                  }))
                                }
                                placeholder="Edit or approve the report-card remark before publishing..."
                                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                              />
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  {rem.template_draft && draftVal !== rem.template_draft && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setRemarkDraftTexts((prev) => ({
                                          ...prev,
                                          [student.student_id]: rem.template_draft,
                                        }))
                                      }
                                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                                    >
                                      <RotateCcw size={11} />
                                      <span>Reset to Template</span>
                                    </button>
                                  )}
                                  {rem.approved_by_name && (
                                    <span className="text-[10px] text-slate-400">
                                      Reviewed by {rem.approved_by_name}
                                    </span>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleRemarkAction(student.student_id, "save_draft")}
                                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                                  >
                                    Save Draft
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleRemarkAction(student.student_id, "approve")}
                                    className="inline-flex items-center gap-1 rounded-lg border border-teal-300 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/60 px-2.5 py-1 text-[11px] font-bold text-teal-700 dark:text-teal-300 hover:bg-teal-100 disabled:opacity-50 cursor-pointer"
                                  >
                                    <ShieldCheck size={12} />
                                    <span>Approve</span>
                                  </button>
                                  {rem.status === "PUBLISHED" ? (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleRemarkAction(student.student_id, "unpublish")}
                                      className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-2.5 py-1 text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                                    >
                                      Unpublish
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleRemarkAction(student.student_id, "publish")}
                                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-[11px] font-bold text-white shadow-xs hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                                    >
                                      <Send size={11} />
                                      <span>Approve &amp; Publish</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          ) : (
                            <p className="mt-2.5 text-[11px] text-slate-500 dark:text-slate-400">
                              Click <strong>Template Draft</strong> to compute subject score deltas, assignment completion, and attendance into a ready-to-edit report-card remark.
                            </p>
                          )}
                        </div>
                      );
                    })()}
                  </motion.div>
                );
              })
            )}
          </div>
        </main>
      </div>

      {/* Provide Marks Modal */}
      {gradingModalOpen && gradingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Edit3 size={18} className="text-emerald-600" />
                <span>Provide Marks & Evaluation</span>
              </h3>
              <button
                type="button"
                onClick={() => setGradingModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveMarks} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="text-slate-500 block mb-1">Student</label>
                <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold text-slate-900 dark:text-white">
                  {gradingStudent.student_name} ({gradingStudent.admission_number}) - Class {gradingStudent.class_section}
                </div>
              </div>

              {/* Type Switcher: Test vs Assignment */}
              <div>
                <label className="text-slate-500 block mb-1 font-semibold">Evaluation Target</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setGradingType("test");
                      if (gradingStudent.marks?.[0]) {
                        setGradingTargetId(String(gradingStudent.marks[0].test_id));
                        setGradingMarks(gradingStudent.marks[0].marks_obtained ?? "");
                        setGradingRemarks(gradingStudent.marks[0].remarks ?? "");
                      }
                    }}
                    className={`py-2 rounded-xl font-bold border transition-all ${
                      gradingType === "test"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-700"
                        : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    Test / Exam
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setGradingType("assignment");
                      if (gradingStudent.assignments?.[0]) {
                        setGradingTargetId(String(gradingStudent.assignments[0].assignment_id));
                        setGradingMarks(gradingStudent.assignments[0].marks_obtained ?? "");
                        setGradingRemarks(gradingStudent.assignments[0].remarks ?? "");
                      }
                    }}
                    className={`py-2 rounded-xl font-bold border transition-all ${
                      gradingType === "assignment"
                        ? "bg-teal-50 text-teal-700 border-teal-300 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-700"
                        : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    Assignment
                  </button>
                </div>
              </div>

              {/* Target Selector */}
              <div>
                <label className="text-slate-500 block mb-1 font-semibold">
                  Select {gradingType === "test" ? "Test" : "Assignment"}
                </label>
                {gradingType === "test" ? (
                  !gradingStudent.marks?.length ? (
                    <p className="text-slate-400 italic">No tests found for this student.</p>
                  ) : (
                    <select
                      value={gradingTargetId}
                      onChange={(e) => {
                        setGradingTargetId(e.target.value);
                        const found = gradingStudent.marks.find((m) => String(m.test_id) === e.target.value);
                        if (found) {
                          setGradingMarks(found.marks_obtained ?? "");
                          setGradingRemarks(found.remarks ?? "");
                        }
                      }}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5 text-xs text-slate-900 dark:text-white"
                    >
                      {gradingStudent.marks.map((m) => (
                        <option key={m.test_id} value={m.test_id}>
                          {m.test_name} ({m.subject}) - Total: {m.total_marks} marks
                        </option>
                      ))}
                    </select>
                  )
                ) : !gradingStudent.assignments?.length ? (
                  <p className="text-slate-400 italic">No assignments found for this student.</p>
                ) : (
                  <select
                    value={gradingTargetId}
                    onChange={(e) => {
                      setGradingTargetId(e.target.value);
                      const found = gradingStudent.assignments.find((a) => String(a.assignment_id) === e.target.value);
                      if (found) {
                        setGradingMarks(found.marks_obtained ?? "");
                        setGradingRemarks(found.remarks ?? "");
                      }
                    }}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5 text-xs text-slate-900 dark:text-white"
                  >
                    {gradingStudent.assignments.map((a) => (
                      <option key={a.assignment_id} value={a.assignment_id}>
                        {a.assignment_title} ({a.subject}) - Max: {a.max_marks || 100}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Marks Obtained */}
              <div>
                <label className="text-slate-500 block mb-1 font-semibold">Marks Obtained</label>
                <input
                  type="number"
                  step="0.5"
                  required
                  value={gradingMarks}
                  onChange={(e) => setGradingMarks(e.target.value)}
                  placeholder="Enter marks (e.g. 85)"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5 text-xs text-slate-900 dark:text-white"
                />
              </div>

              {/* Remarks */}
              <div>
                <label className="text-slate-500 block mb-1 font-semibold">Feedback / Remarks</label>
                <textarea
                  rows={2}
                  value={gradingRemarks}
                  onChange={(e) => setGradingRemarks(e.target.value)}
                  placeholder="e.g. Excellent work, keep it up!"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5 text-xs text-slate-900 dark:text-white"
                />
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setGradingModalOpen(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingGrade || !gradingTargetId}
                  className="rounded-xl bg-linear-to-r from-emerald-600 to-teal-600 px-5 py-2 text-xs font-bold text-white shadow-md shadow-emerald-600/30 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50"
                >
                  {isSavingGrade ? "Saving..." : "Save Marks"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Student Marked Answers Inspection Modal */}
      {inspectModalOpen && (
        <StudentAnswerInspectionModal
          isOpen={inspectModalOpen}
          onClose={() => setInspectModalOpen(false)}
          submissionDetail={inspectSubmissionData}
          readOnly={false}
          onSaveEvaluation={handleSaveEvaluation}
        />
      )}
    </div>
  );
}
