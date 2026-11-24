import { useState, useEffect } from "react";
import {
  ShieldCheck,
  Calendar,
  Users,
  CheckCircle,
  XCircle,
  Clock,
  ShieldAlert,
  FileSpreadsheet,
  RotateCcw,
  Search,
  Eye,
  History,
  Download,
  TrendingUp,
  School,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import Sidebar from "../../components/Sidebar";
import { Card, Badge, LoadingSpinner, EmptyState, SearchInput } from "../../components/UIComponents";
import StudentAttendanceDetailModal from "../../components/StudentAttendanceDetailModal";
import SessionReopenModal from "../../components/SessionReopenModal";
import RecordCorrectionModal from "../../components/RecordCorrectionModal";
import attendanceApi from "../../services/attendanceApi";
import api from "../../services/api";

export default function PrincipalAttendancePage() {
  const [activeTab, setActiveTab] = useState("overview"); // overview, students, reports, sessions, audit
  const [loading, setLoading] = useState(false);

  const [summary, setSummary] = useState(null);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split("T")[0]);
  const [students, setStudents] = useState([]);
  const [studentSearch, setStudentSearch] = useState("");
  const [studentClassFilter, setStudentClassFilter] = useState("");
  const [lowAttendanceOnly, setLowAttendanceOnly] = useState(false);

  const [classesList, setClassesList] = useState([]);
  const [reports, setReports] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  // Modals
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [reopenSessionTarget, setReopenSessionTarget] = useState(null);
  const [correctRecordTarget, setCorrectRecordTarget] = useState(null);

  useEffect(() => {
    loadClasses();
  }, []);

  useEffect(() => {
    if (activeTab === "overview") loadSummary();
    if (activeTab === "students") loadStudents();
    if (activeTab === "reports") loadReports();
    if (activeTab === "sessions") loadSessions();
    if (activeTab === "audit") loadAuditLogs();
  }, [activeTab, selectedDate]);

  const loadClasses = async () => {
    try {
      const res = await api.get("/management/class-sections/");
      setClassesList(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const loadSummary = async () => {
    setLoading(true);
    try {
      const res = await attendanceApi.getPrincipalSummary({ date: selectedDate });
      setSummary(res.data);
    } catch (err) {
      toast.error("Failed to load principal attendance summary.");
    } finally {
      setLoading(false);
    }
  };

  const loadStudents = async () => {
    setLoading(true);
    try {
      const params = {};
      if (studentSearch) params.search = studentSearch;
      if (studentClassFilter) params.class_section = studentClassFilter;
      if (lowAttendanceOnly) params.low_attendance = "true";

      const res = await attendanceApi.getPrincipalStudents(params);
      setStudents(res.data);
    } catch (err) {
      toast.error("Failed to load students.");
    } finally {
      setLoading(false);
    }
  };

  const loadReports = async () => {
    setLoading(true);
    try {
      const res = await attendanceApi.getPrincipalReports();
      setReports(res.data);
    } catch (err) {
      toast.error("Failed to load class reports.");
    } finally {
      setLoading(false);
    }
  };

  const loadSessions = async () => {
    setLoading(true);
    try {
      const res = await attendanceApi.getPrincipalSessions();
      setSessions(res.data);
    } catch (err) {
      toast.error("Failed to load sessions.");
    } finally {
      setLoading(false);
    }
  };

  const loadAuditLogs = async () => {
    setLoading(true);
    try {
      const res = await attendanceApi.getPrincipalAuditLogs();
      setAuditLogs(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleExportCSV = async () => {
    try {
      const res = await attendanceApi.getPrincipalExportBlob();
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `principal_attendance_report_${selectedDate}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success("Attendance report downloaded.");
    } catch (err) {
      toast.error("Failed to export report.");
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      <Sidebar role="PRINCIPAL" />

      <main className="flex-1 p-6 lg:p-10 space-y-8 max-w-7xl mx-auto">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                <ShieldCheck size={14} />
                Executive Governance
              </span>
              <span className="text-xs text-slate-400 font-medium">
                Active Mode: <span className="font-bold text-slate-700 dark:text-slate-300">{summary?.attendance_mode === "EVERY_PERIOD" ? "Every-Period" : "Class-Teacher Daily"}</span>
              </span>
            </div>
            <h1 className="mt-2 text-2xl lg:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Principal Attendance Control
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Institutional oversight, chronic absenteeism tracking, session audit logs, and governance reports.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleExportCSV}
              className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition-colors shadow-xs"
            >
              <Download size={15} />
              Export School Report
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
          {[
            { id: "overview", label: "Executive Overview", icon: TrendingUp },
            { id: "students", label: "Students Directory & Search", icon: Users },
            { id: "reports", label: "Class Comparisons", icon: FileSpreadsheet },
            { id: "sessions", label: "Sessions Review", icon: Calendar },
            { id: "audit", label: "Audit & Corrections Trail", icon: History },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                  active
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                }`}
              >
                <Icon size={15} />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* ========================================================================= */}
        {/* TAB 1: EXECUTIVE OVERVIEW                                                 */}
        {/* ========================================================================= */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 shadow-xs">
              <div className="flex items-center gap-3">
                <Calendar size={18} className="text-emerald-600 dark:text-emerald-400" />
                <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                  Select Attendance Date:
                </span>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
              </div>

              <div className="text-xs text-slate-500">
                School Enrollment: <span className="font-bold text-slate-800 dark:text-slate-200">{summary?.total_enrolled_students || 0} students</span>
              </div>
            </div>

            {loading ? (
              <LoadingSpinner text="Compiling executive metrics..." />
            ) : summary ? (
              <>
                {/* Metric Cards */}
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                  <Card className="text-center border-emerald-200 dark:border-emerald-800">
                    <span className="text-[11px] font-bold text-slate-500 uppercase">School Attendance</span>
                    <div className="mt-1 text-2xl font-black text-emerald-600 dark:text-emerald-400">
                      {summary.overall_percentage}%
                    </div>
                    <span className="text-[10px] text-slate-400">Recorded sessions</span>
                  </Card>

                  <Card className="text-center bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-100">
                    <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 uppercase">Present</span>
                    <div className="mt-1 text-2xl font-black text-emerald-700 dark:text-emerald-300">
                      {summary.present_count}
                    </div>
                    <span className="text-[10px] text-emerald-600/70">Students</span>
                  </Card>

                  <Card className="text-center bg-rose-50/40 dark:bg-rose-950/20 border-rose-100">
                    <span className="text-[11px] font-bold text-rose-700 dark:text-rose-400 uppercase">Absent</span>
                    <div className="mt-1 text-2xl font-black text-rose-700 dark:text-rose-300">
                      {summary.absent_count}
                    </div>
                    <span className="text-[10px] text-rose-600/70">Students</span>
                  </Card>

                  <Card className="text-center bg-amber-50/40 dark:bg-amber-950/20 border-amber-100">
                    <span className="text-[11px] font-bold text-amber-800 dark:text-amber-400 uppercase">Late</span>
                    <div className="mt-1 text-2xl font-black text-amber-800 dark:text-amber-300">
                      {summary.late_count}
                    </div>
                    <span className="text-[10px] text-amber-700/70">Arrivals</span>
                  </Card>

                  <Card className="text-center bg-indigo-50/40 dark:bg-indigo-950/20 border-indigo-100">
                    <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-400 uppercase">Excused</span>
                    <div className="mt-1 text-2xl font-black text-indigo-700 dark:text-indigo-300">
                      {summary.excused_count}
                    </div>
                    <span className="text-[10px] text-indigo-600/70">Approved</span>
                  </Card>

                  <Card className="text-center bg-rose-50/60 dark:bg-rose-950/30 border-rose-200">
                    <span className="text-[11px] font-bold text-rose-800 dark:text-rose-300 uppercase">Low Attendance</span>
                    <div className="mt-1 text-2xl font-black text-rose-800 dark:text-rose-300">
                      {summary.low_attendance_count}
                    </div>
                    <span className="text-[10px] text-rose-700/70 font-semibold">&lt; {summary.low_attendance_threshold}%</span>
                  </Card>
                </div>

                {/* Submissions Overview */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <Card>
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        <CheckCircle size={18} className="text-emerald-600" />
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          Completed Classes ({summary.completed_classes_count})
                        </h3>
                      </div>
                      <Badge variant="emerald">{summary.completed_sessions_count} Sessions Finalized</Badge>
                    </div>
                    <p className="mt-4 text-xs text-slate-500">
                      Faculty have finalized attendance for {summary.completed_classes_count} out of {summary.total_active_classes} class sections.
                    </p>
                  </Card>

                  <Card>
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        <Clock size={18} className="text-amber-600" />
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          Unsubmitted Attendance ({summary.pending_classes_count})
                        </h3>
                      </div>
                      <Badge variant="amber">{summary.pending_classes_count} Pending</Badge>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {summary.pending_classes?.length === 0 ? (
                        <p className="text-xs text-emerald-600 font-semibold">All classes submitted attendance for {selectedDate}.</p>
                      ) : (
                        summary.pending_classes?.map((c) => (
                          <span
                            key={c.id}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-300"
                          >
                            {c.standard} - {c.section}
                          </span>
                        ))
                      )}
                    </div>
                  </Card>
                </div>

                {/* 7-Day Trend */}
                <Card>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                    <TrendingUp size={16} className="text-emerald-600" />
                    7-Day Attendance Trend
                  </h3>
                  <div className="grid grid-cols-7 gap-2 text-center">
                    {summary.trends?.map((t) => (
                      <div
                        key={t.date}
                        className={`rounded-2xl border p-3 flex flex-col justify-between ${
                          t.date === selectedDate
                            ? "border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30 ring-2 ring-emerald-500/20"
                            : "border-slate-200 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-900/50"
                        }`}
                      >
                        <span className="text-[10px] font-bold uppercase text-slate-400">{t.day_name}</span>
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">{t.date.slice(5)}</span>
                        <div className="my-2">
                          <span className="text-base font-black text-slate-900 dark:text-white">{t.percentage}%</span>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          <span className="text-emerald-600 font-bold">{t.present}P</span> •{" "}
                          <span className="text-rose-600 font-bold">{t.absent}A</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              </>
            ) : null}
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 2: STUDENTS DIRECTORY & SEARCH                                        */}
        {/* ========================================================================= */}
        {activeTab === "students" && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex-1 max-w-md">
                <SearchInput
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Search student name, username, admission number..."
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={studentClassFilter}
                  onChange={(e) => setStudentClassFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <option value="">All Classes & Sections</option>
                  {classesList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.standard} - {c.section}
                    </option>
                  ))}
                </select>

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={lowAttendanceOnly}
                    onChange={(e) => setLowAttendanceOnly(e.target.checked)}
                    className="size-4 rounded text-rose-600 focus:ring-rose-500"
                  />
                  <span>Low Attendance Alerts Only</span>
                </label>

                <button
                  onClick={loadStudents}
                  className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 shadow-xs"
                >
                  Apply Filter
                </button>
              </div>
            </div>

            {loading ? (
              <LoadingSpinner text="Searching student directory..." />
            ) : students.length === 0 ? (
              <EmptyState title="No students found" description="No student records match search criteria." />
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/70 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Adm No.</th>
                      <th className="px-4 py-3 font-semibold">Student Name</th>
                      <th className="px-4 py-3 font-semibold">Class Section</th>
                      <th className="px-4 py-3 font-semibold text-center">Sessions</th>
                      <th className="px-4 py-3 font-semibold text-center text-emerald-600">Present</th>
                      <th className="px-4 py-3 font-semibold text-center text-rose-600">Absent</th>
                      <th className="px-4 py-3 font-semibold text-center text-amber-600">Late</th>
                      <th className="px-4 py-3 font-semibold text-center text-indigo-600">Excused</th>
                      <th className="px-4 py-3 font-semibold text-right">Attendance %</th>
                      <th className="px-4 py-3 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {students.map((s) => (
                      <tr
                        key={s.student_id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                        onClick={() => setSelectedStudentId(s.student_id)}
                      >
                        <td className="px-4 py-3 font-bold text-emerald-600 dark:text-emerald-400">{s.admission_number}</td>
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                          {s.student_name}
                          {s.consecutive_absent_days > 1 && (
                            <span className="ml-2 inline-flex items-center gap-0.5 rounded-full bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                              {s.consecutive_absent_days}d absent
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{s.class_section_name}</td>
                        <td className="px-4 py-3 text-center text-slate-500">{s.total_applicable_sessions}</td>
                        <td className="px-4 py-3 text-center font-bold text-emerald-600">{s.present_count}</td>
                        <td className="px-4 py-3 text-center font-bold text-rose-600">{s.absent_count}</td>
                        <td className="px-4 py-3 text-center font-bold text-amber-600">{s.late_count}</td>
                        <td className="px-4 py-3 text-center font-bold text-indigo-600">{s.excused_count}</td>
                        <td className="px-4 py-3 text-right">
                          <span
                            className={`font-black text-sm ${
                              s.is_low_attendance
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-emerald-600 dark:text-emerald-400"
                            }`}
                          >
                            {s.attendance_percentage}%
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedStudentId(s.student_id);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          >
                            <Eye size={12} />
                            Details
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 3: CLASS COMPARISONS                                                  */}
        {/* ========================================================================= */}
        {activeTab === "reports" && (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Comparative Class & Section Reports</h3>

            {loading ? (
              <LoadingSpinner text="Generating comparison report..." />
            ) : reports.length === 0 ? (
              <EmptyState title="No report data" description="No records available." />
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/70 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Class Section</th>
                      <th className="px-4 py-3 font-semibold">Class Teacher</th>
                      <th className="px-4 py-3 font-semibold text-center">Enrolled</th>
                      <th className="px-4 py-3 font-semibold text-center">Sessions Conducted</th>
                      <th className="px-4 py-3 font-semibold text-center text-emerald-600">Present</th>
                      <th className="px-4 py-3 font-semibold text-center text-rose-600">Absent</th>
                      <th className="px-4 py-3 font-semibold text-center text-amber-600">Late</th>
                      <th className="px-4 py-3 font-semibold text-center text-indigo-600">Excused</th>
                      <th className="px-4 py-3 font-semibold text-right">Attendance %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {reports.map((r) => (
                      <tr key={r.class_section_id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">{r.class_name}</td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{r.class_teacher_name}</td>
                        <td className="px-4 py-3 text-center text-slate-500 font-semibold">{r.total_enrolled}</td>
                        <td className="px-4 py-3 text-center font-bold text-slate-700 dark:text-slate-300">{r.total_sessions_conducted}</td>
                        <td className="px-4 py-3 text-center font-bold text-emerald-600">{r.present_count}</td>
                        <td className="px-4 py-3 text-center font-bold text-rose-600">{r.absent_count}</td>
                        <td className="px-4 py-3 text-center font-bold text-amber-600">{r.late_count}</td>
                        <td className="px-4 py-3 text-center font-bold text-indigo-600">{r.excused_count}</td>
                        <td className="px-4 py-3 text-right">
                          <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                            {r.attendance_percentage}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 4: SESSIONS REVIEW                                                    */}
        {/* ========================================================================= */}
        {activeTab === "sessions" && (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Sessions Review & Executive Reopening</h3>

            {loading ? (
              <LoadingSpinner text="Loading sessions..." />
            ) : sessions.length === 0 ? (
              <EmptyState title="No sessions recorded" description="No attendance sessions have been created yet." />
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/70 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Date</th>
                      <th className="px-4 py-3 font-semibold">Class Section</th>
                      <th className="px-4 py-3 font-semibold">Type / Period</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold">Conducted By</th>
                      <th className="px-4 py-3 font-semibold text-center">Summary (P/A/L/E)</th>
                      <th className="px-4 py-3 font-semibold text-right">Executive Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {sessions.map((sess) => (
                      <tr key={sess.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{sess.date}</td>
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-300 font-medium">{sess.class_section_name}</td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                          {sess.period ? `Period ${sess.period}` : "Daily Class Teacher"}
                        </td>
                        <td className="px-4 py-3">
                          {sess.status === "FINALIZED" ? (
                            <Badge variant="emerald">Finalized</Badge>
                          ) : sess.status === "OPEN" ? (
                            <Badge variant="amber">In Progress</Badge>
                          ) : (
                            <Badge variant="neutral">{sess.status}</Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-500">{sess.created_by_name}</td>
                        <td className="px-4 py-3 text-center text-slate-600 font-medium">
                          <span className="text-emerald-600 font-bold">{sess.present_count}P</span> /{" "}
                          <span className="text-rose-600 font-bold">{sess.absent_count}A</span> /{" "}
                          <span className="text-amber-600 font-bold">{sess.late_count}L</span> /{" "}
                          <span className="text-indigo-600 font-bold">{sess.excused_count}E</span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {sess.status === "FINALIZED" ? (
                            <button
                              onClick={() => setReopenSessionTarget(sess)}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300 transition-colors"
                            >
                              <RotateCcw size={12} />
                              Reopen Session
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">Open</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 5: AUDIT TRAIL                                                        */}
        {/* ========================================================================= */}
        {activeTab === "audit" && (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Institutional Audit & Corrections Trail</h3>

            {loading ? (
              <LoadingSpinner text="Loading audit trail..." />
            ) : auditLogs.length === 0 ? (
              <EmptyState title="No audit events" description="Audit logs will appear here when records are modified or sessions reopened." />
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/70 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Timestamp</th>
                      <th className="px-4 py-3 font-semibold">Action</th>
                      <th className="px-4 py-3 font-semibold">Student</th>
                      <th className="px-4 py-3 font-semibold">Status Change</th>
                      <th className="px-4 py-3 font-semibold">Actor</th>
                      <th className="px-4 py-3 font-semibold">Reason / IP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="px-4 py-3 text-slate-400 font-mono text-[11px]">
                          {new Date(log.timestamp).toLocaleString()}
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">{log.action}</span>
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-200">
                          {log.student_name ? `${log.student_name} (${log.admission_number})` : "—"}
                        </td>
                        <td className="px-4 py-3">
                          {log.previous_status && (
                            <span className="line-through text-slate-400 mr-1.5">{log.previous_status}</span>
                          )}
                          {log.new_status && (
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">{log.new_status}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-700 dark:text-slate-300">
                          {log.actor_name}
                        </td>
                        <td className="px-4 py-3 text-slate-500 italic">
                          {log.reason || "—"} {log.ip_address && <span className="text-slate-400">({log.ip_address})</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Modals */}
        <StudentAttendanceDetailModal
          isOpen={!!selectedStudentId}
          studentId={selectedStudentId}
          onClose={() => setSelectedStudentId(null)}
          role="PRINCIPAL"
          onRecordCorrect={(rec) => setCorrectRecordTarget(rec)}
        />

        <SessionReopenModal
          isOpen={!!reopenSessionTarget}
          session={reopenSessionTarget}
          onClose={() => setReopenSessionTarget(null)}
          role="PRINCIPAL"
          onSuccess={() => {
            loadSessions();
            loadSummary();
          }}
        />

        <RecordCorrectionModal
          isOpen={!!correctRecordTarget}
          record={correctRecordTarget}
          onClose={() => setCorrectRecordTarget(null)}
          role="PRINCIPAL"
          onSuccess={() => {
            loadStudents();
            loadSummary();
          }}
        />
      </main>
    </div>
  );
}
