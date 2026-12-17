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
  BookOpen,
  Sparkles,
  RefreshCw,
  Eye,
  ShieldCheck,
  X,
  Users,
  Download,
  School,
  TrendingUp,
  BarChart3,
} from "lucide-react";
import { toast } from "sonner";
import Sidebar from "../../components/Sidebar";
import DashboardHeader from "../../components/DashboardHeader";
import { Card, Badge, LoadingSpinner, EmptyState, SearchInput } from "../../components/UIComponents";
import examinationsApi from "../../services/examinationsApi";
import api from "../../services/api";
import AcademicPerformanceSection from "../../components/AcademicPerformanceSection";
import StudentAnswerInspectionModal from "../../components/StudentAnswerInspectionModal";

export default function ManagementExaminationsPage() {
  const navigate = useNavigate();

  const userRole = (
    localStorage.getItem("role") ||
    sessionStorage.getItem("role") ||
    "MANAGEMENT"
  ).toUpperCase();
  const isPrincipal = userRole === "PRINCIPAL";

  const [tests, setTests] = useState([]);
  const [classesList, setClassesList] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);

  // Filters
  const [statusFilter, setStatusFilter] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [search, setSearch] = useState("");

  // Details Modal
  const [selectedTest, setSelectedTest] = useState(null);
  const [testSubmissions, setTestSubmissions] = useState([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);

  // Main Tabs & Answer Inspection State
  const [activeMainTab, setActiveMainTab] = useState("performance"); // "performance" | "governance"
  const [inspectSubmission, setInspectSubmission] = useState(null);
  const [inspectModalOpen, setInspectModalOpen] = useState(false);

  const handleInspectStudentSubmission = async (testId, attemptId) => {
    if (!testId || !attemptId) {
      toast.info("No submission attempt details found.");
      return;
    }
    try {
      const res = await examinationsApi.getSubmissionDetail(testId, attemptId);
      setInspectSubmission(res.data);
      setInspectModalOpen(true);
    } catch (err) {
      toast.error("Failed to load student's marked answers.");
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [testsRes, classesRes, analyticsRes] = await Promise.allSettled([
        examinationsApi.getManagementTests(),
        api.get("/management/class-sections/"),
        examinationsApi.getManagementAnalytics(),
      ]);

      if (testsRes.status === "fulfilled") setTests(testsRes.value.data);
      if (classesRes.status === "fulfilled") setClassesList(classesRes.value.data);
      if (analyticsRes.status === "fulfilled") setAnalytics(analyticsRes.value.data);
    } catch (err) {
      toast.error("Failed to load examinations management data.");
    } finally {
      setLoading(false);
    }
  };

  // Filtered Tests
  const filteredTests = useMemo(() => {
    const selectedClassObj = classesList.find((c) => String(c.id) === String(classFilter));
    const selectedClassLabel = selectedClassObj ? `${selectedClassObj.standard} - ${selectedClassObj.section}` : "";

    return tests.filter((t) => {
      if (statusFilter && t.status !== statusFilter) return false;
      if (classFilter) {
        const clsStr = String(t.class_section_name || t.class_section || "");
        if (clsStr !== String(classFilter) && clsStr !== selectedClassLabel) return false;
      }
      if (search) {
        const q = search.toLowerCase();
        const matchTitle = t.title?.toLowerCase().includes(q);
        const matchSubj = (t.subject_name || t.subject || "").toLowerCase().includes(q);
        const matchTeacher = (t.teacher_name || t.teacher || "").toLowerCase().includes(q);
        const matchClass = (t.class_section_name || t.class_section || "").toLowerCase().includes(q);
        if (!matchTitle && !matchSubj && !matchTeacher && !matchClass) return false;
      }
      return true;
    });
  }, [tests, statusFilter, classFilter, search, classesList]);

  // View Test Submissions
  const handleOpenDetails = async (test) => {
    setSelectedTest(test);
    setLoadingSubmissions(true);
    try {
      const res = await examinationsApi.getSubmissions(test.id);
      const list = Array.isArray(res.data) ? res.data : (res.data?.students || []);
      setTestSubmissions(list);
    } catch (err) {
      toast.error("Failed to load submissions for this test.");
    } finally {
      setLoadingSubmissions(false);
    }
  };

  // Export Results CSV
  const handleExportCSV = async (test) => {
    try {
      const res = await examinationsApi.exportResultsCSV(test.id);
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `school_examination_${test.id}_${test.title.replace(/\s+/g, "_")}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success("Examination results CSV exported!");
    } catch (err) {
      toast.error("Failed to export results CSV.");
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 transition-colors">
      <Sidebar role={isPrincipal ? "PRINCIPAL" : "MANAGEMENT"} />

      <div className="flex-1 min-w-0 flex flex-col">
        <DashboardHeader
          title={isPrincipal ? "Examinations Governance" : "Examinations Oversight"}
          subtitle="School-wide monitoring of test evaluations, schedules, and student performance metrics"
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl w-full mx-auto">
          {/* Main Top Tab Switcher */}
          <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit">
            <button
              type="button"
              onClick={() => setActiveMainTab("performance")}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeMainTab === "performance"
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              <BarChart3 size={15} className="text-emerald-600" />
              <span>Academic Performance & Analytics</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveMainTab("governance")}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeMainTab === "governance"
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              <FileCheck2 size={15} className="text-indigo-600" />
              <span>Scheduled Exams & Governance</span>
            </button>
          </div>

          {activeMainTab === "performance" ? (
            <AcademicPerformanceSection isPrincipal={isPrincipal} />
          ) : (
            <>
              {/* Top KPI Metrics */}
              <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total School Exams</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                  {analytics?.total_tests ?? tests.length}
                </p>
                <p className="mt-0.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                  Created across all grades
                </p>
              </div>
              <div className="size-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <FileCheck2 size={22} />
              </div>
            </Card>

            <Card className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Active / Live Tests</p>
                <p className="mt-1 text-2xl font-bold text-teal-600 dark:text-teal-400">
                  {analytics?.active_tests ?? tests.filter((t) => t.status === "PUBLISHED" || t.status === "ONGOING").length}
                </p>
                <p className="mt-0.5 text-[11px] text-teal-600 dark:text-teal-400 font-semibold">
                  Available for students
                </p>
              </div>
              <div className="size-11 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                <Clock size={22} />
              </div>
            </Card>

            <Card className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Submissions</p>
                <p className="mt-1 text-2xl font-bold text-indigo-600 dark:text-indigo-400">
                  {analytics?.total_submissions ?? tests.reduce((acc, t) => acc + (t.submissions_count || 0), 0)}
                </p>
                <p className="mt-0.5 text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold">
                  Evaluated student attempts
                </p>
              </div>
              <div className="size-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <Users size={22} />
              </div>
            </Card>

            <Card className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">School Pass Rate</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                  {analytics?.pass_percentage != null ? `${analytics.pass_percentage}%` : "0%"}
                </p>
                <p className="mt-0.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                  Overall institutional benchmark
                </p>
              </div>
              <div className="size-11 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <Award size={22} />
              </div>
            </Card>
          </section>

          {/* Filters & Action Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search examination title, teacher, subject..."
                className="w-full sm:w-72"
              />

              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none"
              >
                <option value="">All Class Sections</option>
                {classesList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.standard} - {c.section}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none"
              >
                <option value="">All Statuses</option>
                <option value="PUBLISHED">Published / Live</option>
                <option value="SCHEDULED">Scheduled</option>
                <option value="ONGOING">Ongoing</option>
                <option value="COMPLETED">Completed</option>
                <option value="DRAFT">Draft</option>
              </select>
            </div>

            <button
              type="button"
              onClick={loadData}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RefreshCw size={14} />
              <span>Refresh</span>
            </button>
          </div>

          {/* Tests Table */}
          {loading ? (
            <LoadingSpinner text="Loading examinations overview..." />
          ) : filteredTests.length === 0 ? (
            <EmptyState
              icon={FileCheck2}
              title="No examinations found"
              description="No tests match the specified search or filter criteria."
            />
          ) : (
            <div className="overflow-x-auto rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-5 py-3.5">Test Title</th>
                    <th className="px-4 py-3.5">Class Section</th>
                    <th className="px-4 py-3.5">Subject</th>
                    <th className="px-4 py-3.5">Faculty In-charge</th>
                    <th className="px-4 py-3.5">Date & Time</th>
                    <th className="px-4 py-3.5 text-center">Marks</th>
                    <th className="px-4 py-3.5 text-center">Submissions</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredTests.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white">
                        {t.title}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-slate-700 dark:text-slate-300">
                        {t.class_section_name || t.class_section}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-emerald-700 dark:text-emerald-400">
                        {t.subject_name || t.subject}
                        {t.subject_code ? ` (${t.subject_code})` : ""}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">{t.teacher_name || t.teacher}</td>
                      <td className="px-4 py-3.5 text-slate-500 whitespace-nowrap">
                        {t.test_date} ({t.start_time?.substring(0, 5)}
                        {t.end_time ? ` - ${t.end_time.substring(0, 5)}` : ""})
                      </td>
                      <td className="px-4 py-3.5 text-center font-bold">
                        {t.total_marks || "0"}
                      </td>
                      <td className="px-4 py-3.5 text-center font-bold text-indigo-600">
                        {t.submissions_count || 0}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            t.status === "PUBLISHED" || t.status === "ONGOING"
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                              : t.status === "SCHEDULED"
                              ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300"
                              : t.status === "COMPLETED"
                              ? "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300"
                              : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          {t.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => handleOpenDetails(t)}
                          className="px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 rounded-lg hover:bg-emerald-100"
                        >
                          Overview
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportCSV(t)}
                          className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                          title="Export CSV"
                        >
                          <Download size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
            </>
          )}
        </main>
      </div>

      {/* ========================================================================= */}
      {/* TEST SUBMISSIONS OVERVIEW MODAL */}
      {/* ========================================================================= */}
      {selectedTest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-4xl rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4 bg-slate-50 dark:bg-slate-950">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-600/30">
                  <FileCheck2 size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">{selectedTest.title}</h3>
                  <p className="text-xs text-slate-500">
                    {selectedTest.class_section_name || selectedTest.class_section} • {selectedTest.subject_name || selectedTest.subject} • Faculty: {selectedTest.teacher_name || selectedTest.teacher}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExportCSV(selectedTest)}
                  className="rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Download size={13} />
                  <span>Export CSV</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedTest(null)}
                  className="size-8 rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Submissions List */}
            <div className="flex-1 overflow-y-auto p-6">
              {loadingSubmissions ? (
                <LoadingSpinner text="Retrieving class submissions..." />
              ) : testSubmissions.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="No submissions recorded yet"
                  description="Students have not yet completed attempts for this examination."
                />
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] font-bold">
                      <tr>
                        <th className="px-4 py-3">Student Name</th>
                        <th className="px-4 py-3">ID / Roll</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Evaluation</th>
                        <th className="px-4 py-3 text-right">Marks Obtained</th>
                        <th className="px-4 py-3 text-right">Percentage</th>
                        <th className="px-4 py-3 text-center">Result</th>
                        <th className="px-4 py-3 text-right">Marked Answers</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {testSubmissions.map((sub) => (
                        <tr key={sub.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">{sub.student_name}</td>
                          <td className="px-4 py-3 font-mono text-slate-500">{sub.student_admission_number || sub.admission_number}</td>
                          <td className="px-4 py-3">
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800">
                              {sub.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-600 dark:text-slate-400">
                            {sub.evaluation_status}
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-slate-800 dark:text-slate-200">
                            {sub.total_marks_obtained}
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-emerald-600">
                            {sub.percentage}%
                          </td>
                          <td className="px-4 py-3 text-center">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                sub.passed
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                  : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                              }`}
                            >
                              {sub.passed ? "PASSED" : "FAILED"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {sub.attempt_id ? (
                              <button
                                type="button"
                                onClick={() => handleInspectStudentSubmission(selectedTest.id, sub.attempt_id)}
                                className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 px-2 py-1 text-xs font-bold transition-colors"
                              >
                                <Eye size={12} />
                                <span>Answers</span>
                              </button>
                            ) : (
                              <span className="text-slate-400 text-xs italic">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Student Marked Answers Inspection Modal */}
      <StudentAnswerInspectionModal
        isOpen={inspectModalOpen && Boolean(inspectSubmission)}
        onClose={() => setInspectModalOpen(false)}
        submissionDetail={inspectSubmission}
        readOnly={true}
      />
    </div>
  );
}
