import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ClipboardList,
  Award,
  Upload,
  CheckCircle2,
  Clock,
  BookOpen,
  Calendar,
  User,
  FileText,
  Download,
  AlertCircle,
  RefreshCw,
  TrendingUp,
  FileUp,
  Sparkles,
  MessageSquareQuote,
} from "lucide-react";
import { toast } from "sonner";
import api from "../../services/api";
import examinationsApi from "../../services/examinationsApi";
import Sidebar from "../../components/Sidebar";
import DashboardHeader from "../../components/DashboardHeader";
import StatCard from "../../components/StatCard";
import Modal from "../../components/Modal";
import ResponsiveTabs from "../../components/ResponsiveTabs";
import { Card, Badge, EmptyState, LoadingSpinner } from "../../components/UIComponents";

export default function StudentAssignmentsMarksPage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("assignments"); // 'assignments' | 'marks'
  const [assignFilter, setAssignFilter] = useState("ALL"); // 'ALL' | 'PENDING' | 'SUBMITTED'

  // Data states
  const [assignments, setAssignments] = useState([]);
  const [marks, setMarks] = useState([]);
  const [reportRemarks, setReportRemarks] = useState([]);
  const [loading, setLoading] = useState(true);

  // Submission Modal state
  const [submittingAssign, setSubmittingAssign] = useState(null);
  const [submissionFile, setSubmissionFile] = useState(null);
  const [submissionNotes, setSubmissionNotes] = useState("");
  const [isUploading, setIsUploading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [assignRes, marksRes, remarksRes] = await Promise.allSettled([
        api.get("/student/assignments/"),
        api.get("/student/my-marks/"),
        examinationsApi.getReportCardRemarks().catch(() => ({ data: { results: [] } })),
      ]);

      if (assignRes.status === "fulfilled") {
        const loaded = Array.isArray(assignRes.value.data) ? assignRes.value.data : assignRes.value.data?.results || [];
        setAssignments(loaded);
      }

      if (marksRes.status === "fulfilled") {
        const loadedMarks = Array.isArray(marksRes.value.data) ? marksRes.value.data : marksRes.value.data?.results || [];
        setMarks(loadedMarks);
      }

      if (remarksRes.status === "fulfilled") {
        const remList = remarksRes.value?.data?.results || [];
        setReportRemarks(Array.isArray(remList) ? remList : []);
      }
    } catch {
      toast.error("Failed to load student academic records.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Open submission modal for an assignment
  const handleOpenSubmitModal = (assignment) => {
    const isPastDue =
      assignment?.is_past_due ||
      (assignment?.due_date ? new Date(assignment.due_date) < new Date() : false);
    if (isPastDue) {
      toast.error("The due date for this assignment has passed. Submissions are locked.");
      return;
    }
    setSubmittingAssign(assignment);
    setSubmissionFile(null);
    setSubmissionNotes(assignment.submission?.notes || "");
  };

  // Upload or update assignment submission
  const handleSubmitAssignment = async (e) => {
    e.preventDefault();
    if (!submittingAssign) return;

    const isPastDue =
      submittingAssign.is_past_due ||
      (submittingAssign.due_date ? new Date(submittingAssign.due_date) < new Date() : false);
    if (isPastDue) {
      toast.error("The due date for this assignment has passed. Submissions are locked.");
      setSubmittingAssign(null);
      return;
    }

    if (!submissionFile && !submissionNotes.trim()) {
      toast.error("Please attach a document or provide text notes.");
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("assignment", submittingAssign.id);
      if (submissionFile) {
        formData.append("file", submissionFile);
      }
      if (submissionNotes) {
        formData.append("notes", submissionNotes.trim());
      }

      await api.post("/student/assignments/upload/", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      toast.success("Assignment submitted successfully!");
      setSubmittingAssign(null);
      loadData();
    } catch (err) {
      const msg = err.response?.data?.detail || err.response?.data?.file?.[0] || "Failed to submit assignment.";
      toast.error(msg);
    } finally {
      setIsUploading(false);
    }
  };

  // Filtered assignments
  const filteredAssignments = useMemo(() => {
    if (assignFilter === "PENDING") {
      return assignments.filter((a) => a.status === "PENDING");
    }
    if (assignFilter === "SUBMITTED") {
      return assignments.filter((a) => a.status === "SUBMITTED" || a.status === "GRADED");
    }
    return assignments;
  }, [assignments, assignFilter]);

  // Overall marks calculations
  const performanceStats = useMemo(() => {
    if (marks.length === 0) return { avgPct: 0, passCount: 0, highestMark: 0 };
    const validMarks = marks.filter((m) => m.marks_obtained !== null && !isNaN(Number(m.marks_obtained)));

    if (validMarks.length === 0) return { avgPct: 0, passCount: 0, highestMark: 0 };

    let totalObtained = 0;
    let totalMax = 0;
    let highest = 0;

    validMarks.forEach((m) => {
      const ob = Number(m.marks_obtained);
      const mx = Number(m.total_marks || 100);
      totalObtained += ob;
      totalMax += mx;
      if (ob > highest) highest = ob;
    });

    const avg = totalMax > 0 ? ((totalObtained / totalMax) * 100).toFixed(1) : 0;
    return {
      avgPct: avg,
      totalTests: marks.length,
      highestMark: highest,
    };
  }, [marks]);

  const pendingCount = assignments.filter((a) => a.status === "PENDING").length;
  const submittedCount = assignments.filter((a) => a.status === "SUBMITTED" || a.status === "GRADED").length;

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      <Sidebar role="STUDENT" isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 min-w-0 flex flex-col">
        <DashboardHeader
          title="Assignments & Report Card"
          subtitle="Submit assignments assigned to your class, track deadlines, and review your evaluation marks."
          onOpenSidebar={() => setSidebarOpen(true)}
          actions={
            <button
              type="button"
              onClick={loadData}
              className="flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 transition-colors"
              title="Refresh"
            >
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            </button>
          }
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto w-full">
          {/* Summary Stat Cards */}
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              title="Pending Homework"
              value={pendingCount}
              subtitle="Assignments awaiting submission"
              icon={ClipboardList}
              colorScheme="rose"
            />
            <StatCard
              title="Submitted Work"
              value={submittedCount}
              subtitle="Completed and turned in"
              icon={CheckCircle2}
              colorScheme="emerald"
            />
            <StatCard
              title="Overall Academic Score"
              value={`${performanceStats.avgPct}%`}
              subtitle={`Across ${marks.length} evaluated tests`}
              icon={Award}
              colorScheme="emerald"
            />
          </div>

          {/* Tab Navigation */}
          <ResponsiveTabs
            tabs={[
              { id: "assignments", label: "1. Class Assignments", icon: ClipboardList, count: assignments.length },
              { id: "marks", label: "2. My Test Marks & Grades", icon: Award, count: marks.length },
            ]}
            activeTab={activeTab}
            onChangeTab={setActiveTab}
            variant="emerald"
            className="border-b border-slate-200 dark:border-slate-800"
          />

          {loading ? (
            <LoadingSpinner text="Loading assignments and academic records..." />
          ) : (
            <>
              {/* TAB 1: ASSIGNMENTS & SUBMISSION */}
              {activeTab === "assignments" && (
                <div className="space-y-4">
                  {/* Filter Pills */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                      <button
                        type="button"
                        onClick={() => setAssignFilter("ALL")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer ${
                          assignFilter === "ALL"
                            ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400"
                        }`}
                      >
                        All ({assignments.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setAssignFilter("PENDING")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer ${
                          assignFilter === "PENDING"
                            ? "bg-rose-600 text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400"
                        }`}
                      >
                        Pending ({pendingCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => setAssignFilter("SUBMITTED")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer ${
                          assignFilter === "SUBMITTED"
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400"
                        }`}
                      >
                        Submitted ({submittedCount})
                      </button>
                    </div>

                    <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                      Showing {filteredAssignments.length} assignments
                    </span>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredAssignments.map((a) => {
                      const isSubmitted = a.status === "SUBMITTED" || a.status === "GRADED";
                      const due = new Date(a.due_date);
                      const isPastDue = a.is_past_due || (a.due_date ? due < new Date() : false);
                      const isOverdue = isPastDue && !isSubmitted;

                      return (
                        <Card key={a.id} className="flex flex-col justify-between">
                          <div>
                            <div className="flex items-start justify-between gap-2 mb-2">
                              <Badge variant="emerald">
                                {a.subject?.name || "Subject"}
                              </Badge>

                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                  a.status === "GRADED"
                                    ? "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300"
                                    : isSubmitted
                                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                    : isOverdue
                                    ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                                    : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                                }`}
                              >
                                {a.status === "GRADED"
                                  ? `Graded: ${a.marks_obtained}/${a.max_marks || 100}`
                                  : isSubmitted
                                  ? "Submitted"
                                  : isOverdue
                                  ? "Overdue"
                                  : "Pending"}
                              </span>
                            </div>

                            <h4 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-1">
                              {a.title}
                            </h4>

                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-3">
                              {a.description || "No instructions provided."}
                            </p>

                            <div className="mt-3 space-y-1.5 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-3">
                              <div className="flex items-center justify-between">
                                <span className="flex items-center gap-1">
                                  <User size={13} className="text-slate-400" />
                                  Teacher:
                                </span>
                                <span className="font-bold text-slate-800 dark:text-slate-200">
                                  {a.teacher_name}
                                </span>
                              </div>

                              <div className="flex items-center justify-between">
                                <span className="flex items-center gap-1">
                                  <Clock size={13} className="text-slate-400" />
                                  Due Date:
                                </span>
                                <span
                                  className={`font-semibold ${
                                    isOverdue ? "text-rose-600 dark:text-rose-400 font-bold" : "text-slate-800 dark:text-slate-200"
                                  }`}
                                >
                                  {due.toLocaleDateString(undefined, {
                                    month: "short",
                                    day: "numeric",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </span>
                              </div>

                              {a.marks_obtained != null && (
                                <div className="flex items-center justify-between pt-1">
                                  <span className="font-semibold text-teal-700 dark:text-teal-400">Score:</span>
                                  <span className="font-bold text-teal-700 dark:text-teal-300">
                                    {a.marks_obtained} / {a.max_marks || 100}
                                  </span>
                                </div>
                              )}
                              {a.remarks && (
                                <p className="text-[11px] italic text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 rounded-lg px-2 py-1">
                                  &ldquo;{a.remarks}&rdquo;
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                            {isSubmitted ? (
                              <div className="flex items-center gap-2 w-full justify-between">
                                <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                  <CheckCircle2 size={13} />
                                  <span>Turned in</span>
                                </span>

                                {isPastDue ? (
                                  <span className="text-[11px] font-semibold text-rose-500 flex items-center gap-1">
                                    <AlertCircle size={12} /> Deadline Passed
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenSubmitModal(a)}
                                    className="text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                                  >
                                    Update Submission
                                  </button>
                                )}
                              </div>
                            ) : isPastDue ? (
                              <div className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 py-2 text-xs font-bold text-rose-600 dark:text-rose-400 cursor-not-allowed">
                                <AlertCircle size={14} />
                                <span>Due Date Passed (Locked)</span>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOpenSubmitModal(a)}
                                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-500 transition-colors cursor-pointer"
                              >
                                <Upload size={14} />
                                <span>Submit Assignment</span>
                              </button>
                            )}
                          </div>
                        </Card>
                      );
                    })}
                  </div>

                  {filteredAssignments.length === 0 && (
                    <EmptyState
                      icon={ClipboardList}
                      title="No assignments to show"
                      description="You currently have no assignments matching this filter."
                    />
                  )}
                </div>
              )}

              {/* TAB 2: MY TEST MARKS & REPORT CARD */}
              {activeTab === "marks" && (
                <div className="space-y-4">
                  {/* Teacher-Approved Report-Card Remarks */}
                  {reportRemarks.length > 0 && (
                    <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-gradient-to-br from-emerald-50/80 via-white to-teal-50/70 dark:from-emerald-950/30 dark:via-slate-900 dark:to-teal-950/30 p-5 shadow-xs space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <MessageSquareQuote size={16} className="text-emerald-600 dark:text-emerald-400" />
                          <span>Official Report-Card Remarks</span>
                        </h3>
                        <Badge variant="emerald">Teacher Approved</Badge>
                      </div>
                      <div className="grid gap-3 md:grid-cols-2">
                        {reportRemarks.map((rem) => {
                          const snap = rem.stats_snapshot || {};
                          const hl = snap.highlights || {};
                          return (
                            <div
                              key={rem.id}
                              className="rounded-xl border border-emerald-200/70 dark:border-emerald-800/60 bg-white/90 dark:bg-slate-900/90 p-4 space-y-2"
                            >
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-bold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider">
                                  {rem.term_label}
                                </span>
                                <span className="text-slate-400">
                                  Approved by {rem.approved_by_name || "Instructor"}
                                </span>
                              </div>
                              <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200 font-medium">
                                &ldquo;{rem.teacher_remark}&rdquo;
                              </p>
                              <div className="flex flex-wrap gap-1.5 pt-1 text-[10px]">
                                {snap.overall_percentage != null && (
                                  <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-semibold text-slate-700 dark:text-slate-300">
                                    Overall: {snap.overall_percentage}%
                                  </span>
                                )}
                                {hl.best_improved && (
                                  <span className="rounded-md bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                                    +{hl.best_improved.delta}% in {hl.best_improved.subject}
                                  </span>
                                )}
                                {hl.focus_subject && (
                                  <span className="rounded-md bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 font-semibold text-amber-700 dark:text-amber-300">
                                    Focus: {hl.focus_subject.subject}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Evaluation Results & Test Marks
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Official marks recorded by your instructors for classroom tests.
                      </p>
                    </div>

                    <Badge variant="emerald">{marks.length} Tests Evaluated</Badge>
                  </div>

                  <Card noPadding>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs min-w-[560px]">
                        <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-bold uppercase tracking-wider">
                          <tr>
                            <th className="px-5 py-3.5">Subject</th>
                            <th className="px-5 py-3.5">Assessment Name</th>
                            <th className="px-5 py-3.5">Marks Obtained</th>
                            <th className="px-5 py-3.5">Performance Grade</th>
                            <th className="px-5 py-3.5">Teacher Remarks</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                          {marks.map((m) => {
                            const valNum = Number(m.marks_obtained);
                            const maxNum = Number(m.test?.total_marks || m.total_marks || 100);
                            const pct = !isNaN(valNum) ? ((valNum / maxNum) * 100).toFixed(0) : null;
                            const isDistinction = pct !== null && pct >= 75;
                            const isPassing = pct !== null && pct >= 40;

                            return (
                              <tr key={m.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                                <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white">
                                  {m.subject_name || m.test?.subject?.name || "Subject"}
                                </td>
                                <td className="px-5 py-3.5 font-semibold text-slate-800 dark:text-slate-200">
                                  {m.test_name || m.test?.name || "Classroom Test"}
                                </td>
                                <td className="px-5 py-3.5">
                                  <span className="font-bold text-sm text-slate-900 dark:text-white">
                                    {m.marks_obtained}
                                  </span>
                                  <span className="text-slate-400 text-xs"> / {maxNum}</span>
                                </td>
                                <td className="px-5 py-3.5">
                                  {pct !== null ? (
                                    <span
                                      className={`inline-block font-bold px-2 py-0.5 rounded-md text-[11px] ${
                                        isDistinction
                                          ? "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300"
                                          : isPassing
                                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                          : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                                      }`}
                                    >
                                      {pct}% {isDistinction ? "• Distinction" : isPassing ? "• Passed" : "• Needs Work"}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">N/A</span>
                                  )}
                                </td>
                                <td className="px-5 py-3.5 text-slate-600 dark:text-slate-400">
                                  {m.remarks || "—"}
                                </td>
                              </tr>
                            );
                          })}

                          {marks.length === 0 && (
                            <tr>
                              <td colSpan={5} className="p-8 text-center text-slate-500 dark:text-slate-400">
                                No test marks have been posted for your profile yet.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* SUBMISSION MODAL */}
      <Modal
        isOpen={Boolean(submittingAssign)}
        onClose={() => setSubmittingAssign(null)}
        title={`Submit: ${submittingAssign?.title || "Assignment"}`}
        subtitle={`Subject: ${submittingAssign?.subject?.name || "Subject"} • Due: ${
          submittingAssign ? new Date(submittingAssign.due_date).toLocaleDateString() : ""
        }`}
      >
        <form onSubmit={handleSubmitAssignment} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Attach Homework Document / File (Optional if notes provided)
            </label>
            <div className="flex flex-col items-center justify-center p-5 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/50 dark:bg-slate-900/50 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors">
              <FileUp size={24} className="text-slate-400 mb-2" />
              <input
                type="file"
                onChange={(e) => setSubmissionFile(e.target.files?.[0] || null)}
                className="text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                PDF, Word (.docx), JPG, PNG, ZIP accepted (Max 30MB)
              </p>
            </div>
            {submittingAssign?.submission?.file && (
              <p className="mt-2 text-xs text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                <CheckCircle2 size={13} />
                <span>Existing file on file: </span>
                <a
                  href={submittingAssign.submission.file}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline ml-1"
                >
                  View current upload
                </a>
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Submission Notes / Answers
            </label>
            <textarea
              rows={4}
              value={submissionNotes}
              onChange={(e) => setSubmissionNotes(e.target.value)}
              placeholder="Type your answer, report summary, or message to the instructor..."
              className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setSubmittingAssign(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isUploading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-500 disabled:opacity-50"
            >
              <Upload size={14} />
              <span>{isUploading ? "Uploading..." : "Confirm & Submit"}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
