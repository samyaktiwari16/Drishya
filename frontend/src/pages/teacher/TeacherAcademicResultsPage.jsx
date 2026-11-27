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
} from "lucide-react";
import { toast } from "sonner";
import api from "../../services/api";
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

  const userRole = (
    localStorage.getItem("role") ||
    sessionStorage.getItem("role") ||
    "TEACHER"
  ).toUpperCase();
  const isPrincipal = userRole === "PRINCIPAL";

  const loadMarks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/teacher/my-marks/");
      const list = Array.isArray(res.data) ? res.data : res.data?.results || [];
      setMarksData(list);
    } catch {
      toast.error("Failed to load student academic marks and evaluations.");
    } finally {
      setLoading(false);
    }
  }, []);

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
  const handleSaveEvaluation = async (evaluationPayload) => {
    try {
      await api.post(
        `/tests/${inspectTestId}/submissions/${inspectSubmissionId}/evaluate/`,
        evaluationPayload
      );
      toast.success("Evaluation and marks saved successfully!");
      setInspectModalOpen(false);
      loadMarks();
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to save submission evaluation.");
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
          submissionData={inspectSubmissionData}
          loading={inspectLoading}
          readOnly={false}
          onSaveEvaluation={handleSaveEvaluation}
        />
      )}
    </div>
  );
}
