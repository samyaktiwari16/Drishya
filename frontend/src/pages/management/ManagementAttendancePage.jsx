import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  UserCheck,
  Calendar,
  Users,
  CheckCircle,
  XCircle,
  Clock,
  ShieldAlert,
  Settings,
  FileSpreadsheet,
  RotateCcw,
  Search,
  Filter,
  Eye,
  Sliders,
  Sparkles,
  History,
  Download,
  AlertTriangle,
  ChevronRight,
  TrendingUp,
  School,
} from "lucide-react";
import { toast } from "sonner";
import Sidebar from "../../components/Sidebar";
import { Card, Badge, LoadingSpinner, EmptyState, SearchInput } from "../../components/UIComponents";
import StudentAttendanceDetailModal from "../../components/StudentAttendanceDetailModal";
import SessionReopenModal from "../../components/SessionReopenModal";
import RecordCorrectionModal from "../../components/RecordCorrectionModal";
import attendanceApi from "../../services/attendanceApi";
import api from "../../services/api";

export default function ManagementAttendancePage() {
  const [activeTab, setActiveTab] = useState("overview"); // overview, students, sessions, reports, settings, permissions, audit
  const [loading, setLoading] = useState(false);

  // Data states
  const [summary, setSummary] = useState(null);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split("T")[0]);
  const [students, setStudents] = useState([]);
  const [studentSearch, setStudentSearch] = useState("");
  const [studentClassFilter, setStudentClassFilter] = useState("");
  const [lowAttendanceOnly, setLowAttendanceOnly] = useState(false);

  const [classesList, setClassesList] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [reports, setReports] = useState([]);
  const [settings, setSettings] = useState(null);
  const [periods, setPeriods] = useState([]);
  const [teacherPerms, setTeacherPerms] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  // Modals
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [reopenSessionTarget, setReopenSessionTarget] = useState(null);
  const [correctRecordTarget, setCorrectRecordTarget] = useState(null);

  useEffect(() => {
    loadClasses();
    loadSettings();
  }, []);

  useEffect(() => {
    if (activeTab === "overview") loadSummary();
    if (activeTab === "students") loadStudents();
    if (activeTab === "sessions") loadSessions();
    if (activeTab === "reports") loadReports();
    if (activeTab === "settings") {
      loadSettings();
      loadPeriods();
    }
    if (activeTab === "permissions") loadTeacherPermissions();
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

  const loadSettings = async () => {
    try {
      const res = await attendanceApi.getSettings();
      setSettings(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const loadSummary = async () => {
    setLoading(true);
    try {
      const res = await attendanceApi.getSummary({ date: selectedDate });
      setSummary(res.data);
    } catch (err) {
      toast.error("Failed to load attendance summary.");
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

      const res = await attendanceApi.getStudents(params);
      setStudents(res.data);
    } catch (err) {
      toast.error("Failed to load students attendance.");
    } finally {
      setLoading(false);
    }
  };

  const loadSessions = async () => {
    setLoading(true);
    try {
      const res = await attendanceApi.getSessions();
      setSessions(res.data);
    } catch (err) {
      toast.error("Failed to load attendance sessions.");
    } finally {
      setLoading(false);
    }
  };

  const loadReports = async () => {
    setLoading(true);
    try {
      const res = await attendanceApi.getReports();
      setReports(res.data);
    } catch (err) {
      toast.error("Failed to load attendance reports.");
    } finally {
      setLoading(false);
    }
  };

  const loadPeriods = async () => {
    try {
      const res = await attendanceApi.getPeriods();
      setPeriods(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const loadTeacherPermissions = async () => {
    setLoading(true);
    try {
      const res = await attendanceApi.getTeacherPermissions();
      setTeacherPerms(res.data);
    } catch (err) {
      toast.error("Failed to load teacher permissions.");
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

  // Handlers
  const handleUpdateSettings = async (patch) => {
    try {
      const res = await attendanceApi.updateSettings(patch);
      setSettings(res.data);
      toast.success("Attendance settings updated successfully.");
    } catch (err) {
      toast.error("Failed to update settings.");
    }
  };

  const handleTeacherPermToggle = async (teacherId, field, value) => {
    try {
      await attendanceApi.updateTeacherPermission(teacherId, { [field]: value });
      setTeacherPerms((prev) =>
        prev.map((t) => (t.teacher_id === teacherId ? { ...t, [field]: value } : t))
      );
      toast.success("Teacher attendance permission updated.");
    } catch (err) {
      toast.error("Failed to update teacher permission.");
    }
  };

  const handleExportCSV = async () => {
    try {
      const res = await attendanceApi.getManagementExportBlob();
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `school_attendance_${new Date().toISOString().split("T")[0]}.csv`);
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
      <Sidebar role="MANAGEMENT" />

      <main className="flex-1 p-6 lg:p-10 space-y-8 max-w-7xl mx-auto">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                <UserCheck size={14} />
                Attendance App
              </span>
              <span className="text-xs text-slate-400 font-medium">
                Active Mode:{" "}
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  {settings?.attendance_mode === "EVERY_PERIOD" ? "Every-Period" : "Class-Teacher Daily"}
                </span>
              </span>
            </div>
            <h1 className="mt-2 text-2xl lg:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              School-Attendance Management
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Complete oversight, live sessions, audit tracking, and cross-class attendance configuration.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleExportCSV}
              className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors shadow-xs"
            >
              <Download size={15} />
              Export CSV
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
          {[
            { id: "overview", label: "Overview & Stats", icon: TrendingUp },
            { id: "students", label: "All Students Attendance", icon: Users },
            { id: "sessions", label: "Attendance Sessions", icon: Calendar },
            { id: "reports", label: "Class Reports", icon: FileSpreadsheet },
            { id: "settings", label: "Settings & Periods", icon: Sliders },
            { id: "permissions", label: "Teacher Permissions", icon: UserCheck },
            { id: "audit", label: "Audit Logs", icon: History },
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
        {/* TAB 1: OVERVIEW & STATS                                                   */}
        {/* ========================================================================= */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            {/* Date Picker Bar */}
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
                School Enrollment:{" "}
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {summary?.total_enrolled_students || 0} active students
                </span>
              </div>
            </div>

            {loading ? (
              <LoadingSpinner text="Computing school-wide attendance metrics..." />
            ) : summary ? (
              <>
                {/* Metric Cards */}
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                  <Card className="text-center">
                    <span className="text-[11px] font-bold text-slate-500 uppercase">Attendance %</span>
                    <div className="mt-1 text-2xl font-black text-emerald-600 dark:text-emerald-400">
                      {summary.overall_percentage}%
                    </div>
                    <span className="text-[10px] text-slate-400">Recorded sessions</span>
                  </Card>

                  <Card className="text-center bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-100 dark:border-emerald-900/40">
                    <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 uppercase">Present</span>
                    <div className="mt-1 text-2xl font-black text-emerald-700 dark:text-emerald-300">
                      {summary.present_count}
                    </div>
                    <span className="text-[10px] text-emerald-600/70">Students</span>
                  </Card>

                  <Card className="text-center bg-rose-50/40 dark:bg-rose-950/20 border-rose-100 dark:border-rose-900/40">
                    <span className="text-[11px] font-bold text-rose-700 dark:text-rose-400 uppercase">Absent</span>
                    <div className="mt-1 text-2xl font-black text-rose-700 dark:text-rose-300">
                      {summary.absent_count}
                    </div>
                    <span className="text-[10px] text-rose-600/70">Students</span>
                  </Card>

                  <Card className="text-center bg-amber-50/40 dark:bg-amber-950/20 border-amber-100 dark:border-amber-900/40">
                    <span className="text-[11px] font-bold text-amber-800 dark:text-amber-400 uppercase">Late</span>
                    <div className="mt-1 text-2xl font-black text-amber-800 dark:text-amber-300">
                      {summary.late_count}
                    </div>
                    <span className="text-[10px] text-amber-700/70">Arrivals</span>
                  </Card>

                  <Card className="text-center bg-teal-50/40 dark:bg-teal-950/20 border-teal-100 dark:border-teal-900/40">
                    <span className="text-[11px] font-bold text-teal-700 dark:text-teal-400 uppercase">Excused</span>
                    <div className="mt-1 text-2xl font-black text-teal-700 dark:text-teal-300">
                      {summary.excused_count}
                    </div>
                    <span className="text-[10px] text-teal-600/70">Medical/Approved</span>
                  </Card>

                  <Card className="text-center bg-rose-50/60 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800">
                    <span className="text-[11px] font-bold text-rose-800 dark:text-rose-300 uppercase">Low Attendance</span>
                    <div className="mt-1 text-2xl font-black text-rose-800 dark:text-rose-300">
                      {summary.low_attendance_count}
                    </div>
                    <span className="text-[10px] text-rose-700/70 font-semibold">&lt; {summary.low_attendance_threshold}%</span>
                  </Card>
                </div>

                {/* Completed vs Pending Classes */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <Card>
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        <CheckCircle size={18} className="text-emerald-600" />
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          Completed Attendance Classes ({summary.completed_classes_count})
                        </h3>
                      </div>
                      <Badge variant="emerald">{summary.completed_sessions_count} sessions finalized</Badge>
                    </div>
                    <div className="mt-4 text-xs text-slate-500">
                      {summary.completed_classes_count === 0 ? (
                        <p className="italic">No class sections have finalized attendance yet for {selectedDate}.</p>
                      ) : (
                        <p className="text-emerald-700 dark:text-emerald-400 font-medium">
                          {summary.completed_classes_count} out of {summary.total_active_classes} class sections finalized.
                        </p>
                      )}
                    </div>
                  </Card>

                  <Card>
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        <Clock size={18} className="text-amber-600" />
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          Classes with Pending Attendance ({summary.pending_classes_count})
                        </h3>
                      </div>
                      <Badge variant="amber">{summary.open_sessions_count} in-progress</Badge>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {summary.pending_classes?.length === 0 ? (
                        <p className="text-xs text-emerald-600 font-semibold">
                          All class sections have submitted attendance for this date!
                        </p>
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

                {/* 7-Day Attendance Trend */}
                <Card>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                    <TrendingUp size={16} className="text-emerald-600" />
                    Attendance Trends (Past 7 Days)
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
                          <span className="text-base font-black text-slate-900 dark:text-white">
                            {t.percentage}%
                          </span>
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
        {/* TAB 2: ALL STUDENTS SEARCH & DIRECTORY                                    */}
        {/* ========================================================================= */}
        {activeTab === "students" && (
          <div className="space-y-4">
            {/* Search and Filters Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex-1 max-w-md">
                <SearchInput
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Search student name, username, or admission number..."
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
                  <span>Low Attendance Only (&lt;75%)</span>
                </label>

                <button
                  onClick={loadStudents}
                  className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700 transition-colors shadow-xs"
                >
                  Filter
                </button>
              </div>
            </div>

            {loading ? (
              <LoadingSpinner text="Searching student attendance records..." />
            ) : students.length === 0 ? (
              <EmptyState title="No students found" description="No student records match the specified search or filter." />
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/70 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Adm No.</th>
                      <th className="px-4 py-3 font-semibold">Student Name</th>
                      <th className="px-4 py-3 font-semibold">Class & Section</th>
                      <th className="px-4 py-3 font-semibold text-center">Total</th>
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
                        <td className="px-4 py-3 font-bold text-indigo-600 dark:text-indigo-400">
                          {s.admission_number}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                          {s.student_name}
                          {!s.is_active && (
                            <span className="ml-2 rounded bg-slate-200 px-1 py-0.5 text-[9px] text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                              Inactive
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                          {s.class_section_name}
                        </td>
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
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-500"
                          >
                            <Eye size={12} />
                            View History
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
        {/* TAB 3: ATTENDANCE SESSIONS MANAGEMENT                                     */}
        {/* ========================================================================= */}
        {activeTab === "sessions" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Recorded Attendance Sessions ({sessions.length})
              </h3>
              <Badge variant="emerald">Authorized for Management Reopening</Badge>
            </div>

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
                      <th className="px-4 py-3 font-semibold">Code</th>
                      <th className="px-4 py-3 font-semibold">Conducted By</th>
                      <th className="px-4 py-3 font-semibold text-center">Summary (P/A/L/E)</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {sessions.map((sess) => (
                      <tr key={sess.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{sess.date}</td>
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-300 font-medium">
                          {sess.class_section_name}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                          {sess.period ? `Period ${sess.period}` : "Daily Class Teacher"}
                        </td>
                        <td className="px-4 py-3">
                          {sess.status === "FINALIZED" ? (
                            <Badge variant="emerald">Finalized</Badge>
                          ) : sess.status === "OPEN" ? (
                            <Badge variant="amber">Open / In Progress</Badge>
                          ) : (
                            <Badge variant="neutral">{sess.status}</Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                          {sess.code || "—"}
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
                              Reopen
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">Active</span>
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
        {/* TAB 4: CLASS REPORTS                                                      */}
        {/* ========================================================================= */}
        {activeTab === "reports" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Class-Wise Attendance Summaries</h3>
                <p className="text-xs text-slate-500">Aggregated attendance percentages and totals per class section.</p>
              </div>
              <button
                onClick={handleExportCSV}
                className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700 shadow-xs"
              >
                <Download size={14} />
                Download Report
              </button>
            </div>

            {loading ? (
              <LoadingSpinner text="Generating reports..." />
            ) : reports.length === 0 ? (
              <EmptyState title="No report data" description="No attendance data to generate class reports." />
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
                          <span className="text-sm font-black text-indigo-600 dark:text-indigo-400">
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
        {/* TAB 5: SETTINGS & PERIODS CONFIGURATION                                   */}
        {/* ========================================================================= */}
        {activeTab === "settings" && settings && (
          <div className="space-y-6">
            {/* School Mode Switcher */}
            <Card>
              <div className="flex items-center gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:bg-emerald-400/10 dark:text-emerald-400">
                  <Sliders size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Active School Attendance Mode</h3>
                  <p className="text-xs text-slate-500">
                    Switching modes preserves all historical records. Only the chosen mode is used for future sessions.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 mt-4">
                <div
                  onClick={() => handleUpdateSettings({ attendance_mode: "CLASS_TEACHER" })}
                  className={`relative p-5 rounded-2xl border cursor-pointer transition-all ${
                    settings.attendance_mode === "CLASS_TEACHER"
                      ? "border-emerald-600 bg-emerald-50/50 dark:border-emerald-500 dark:bg-emerald-950/30 ring-2 ring-emerald-500/20"
                      : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-white">Mode A: Class-Teacher Daily</span>
                    {settings.attendance_mode === "CLASS_TEACHER" && (
                      <Badge variant="emerald">Active</Badge>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Attendance is taken once per school day by the assigned Class Teacher. Suitable for primary and middle school grades.
                  </p>
                </div>

                <div
                  onClick={() => handleUpdateSettings({ attendance_mode: "EVERY_PERIOD" })}
                  className={`relative p-5 rounded-2xl border cursor-pointer transition-all ${
                    settings.attendance_mode === "EVERY_PERIOD"
                      ? "border-emerald-600 bg-emerald-50/50 dark:border-emerald-500 dark:bg-emerald-950/30 ring-2 ring-emerald-500/20"
                      : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-white">Mode B: Every-Period Attendance</span>
                    {settings.attendance_mode === "EVERY_PERIOD" && (
                      <Badge variant="emerald">Active</Badge>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Attendance is taken separately for each period by the subject teacher or allocated faculty. Supports detailed subject-wise tracking.
                  </p>
                </div>
              </div>
            </Card>

            {/* Attendance Rules & Policies */}
            <Card>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">
                Session & Verification Parameters
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Code Validity Duration (Minutes)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    value={settings.code_validity_minutes}
                    onChange={(e) =>
                      setSettings({ ...settings, code_validity_minutes: parseInt(e.target.value) || 10 })
                    }
                    onBlur={() =>
                      handleUpdateSettings({ code_validity_minutes: settings.code_validity_minutes })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                  <span className="text-[10px] text-slate-400">Duration before student code expires</span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Low-Attendance Alert Threshold (%)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    step="0.5"
                    value={settings.low_attendance_threshold}
                    onChange={(e) =>
                      setSettings({ ...settings, low_attendance_threshold: e.target.value })
                    }
                    onBlur={() =>
                      handleUpdateSettings({ low_attendance_threshold: settings.low_attendance_threshold })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                  <span className="text-[10px] text-slate-400">Triggers alert below this attendance %</span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Late Arrival Weight Credit (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="10"
                    value={settings.late_credit_percentage}
                    onChange={(e) =>
                      setSettings({ ...settings, late_credit_percentage: e.target.value })
                    }
                    onBlur={() =>
                      handleUpdateSettings({ late_credit_percentage: settings.late_credit_percentage })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                  <span className="text-[10px] text-slate-400">100% = 1 full present; 50% = 0.5 present</span>
                </div>
              </div>

              {/* Toggles */}
              <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-slate-900 dark:text-white">Allow Student Self-Check-in</span>
                    <p className="text-[11px] text-slate-500">Allow students to enter teacher attendance codes from their portal</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.allow_student_checkin}
                    onChange={(e) => handleUpdateSettings({ allow_student_checkin: e.target.checked })}
                    className="size-5 rounded text-emerald-600 focus:ring-emerald-500"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-slate-900 dark:text-white">Count Excused Absences as Attended</span>
                    <p className="text-[11px] text-slate-500">Medical or school-approved leaves are credited in percentage formula</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.excused_counts_as_present}
                    onChange={(e) => handleUpdateSettings({ excused_counts_as_present: e.target.checked })}
                    className="size-5 rounded text-emerald-600 focus:ring-emerald-500"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-slate-900 dark:text-white">Global School-Wide Teacher Read Access</span>
                    <p className="text-[11px] text-slate-500">Enable read-only visibility for all teachers across every school class</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.allow_teachers_school_wide_read}
                    onChange={(e) => handleUpdateSettings({ allow_teachers_school_wide_read: e.target.checked })}
                    className="size-5 rounded text-emerald-600 focus:ring-emerald-500"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-slate-900 dark:text-white">Allow Teachers to Export CSV Reports</span>
                    <p className="text-[11px] text-slate-500">Grant faculty permission to download attendance spreadsheet reports</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.allow_teachers_export}
                    onChange={(e) => handleUpdateSettings({ allow_teachers_export: e.target.checked })}
                    className="size-5 rounded text-emerald-600 focus:ring-emerald-500"
                  />
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 6: TEACHER PERMISSIONS                                                */}
        {/* ========================================================================= */}
        {activeTab === "permissions" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Individual Faculty Access Scopes</h3>
                <p className="text-xs text-slate-500">
                  Principal or Head Management can selectively grant individual teachers school-wide read or export privileges.
                </p>
              </div>
            </div>

            {loading ? (
              <LoadingSpinner text="Loading teacher permission overrides..." />
            ) : teacherPerms.length === 0 ? (
              <EmptyState title="No teachers registered" description="Register faculty to configure attendance permissions." />
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/70 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Employee ID</th>
                      <th className="px-4 py-3 font-semibold">Teacher Name</th>
                      <th className="px-4 py-3 font-semibold">Username</th>
                      <th className="px-4 py-3 font-semibold text-center">School-Wide Read Access</th>
                      <th className="px-4 py-3 font-semibold text-center">Export CSV Permission</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {teacherPerms.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="px-4 py-3 font-bold text-emerald-600 dark:text-emerald-400">{t.employee_id}</td>
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{t.teacher_name}</td>
                        <td className="px-4 py-3 text-slate-500">{t.username}</td>
                        <td className="px-4 py-3 text-center">
                          <label className="inline-flex items-center cursor-pointer">
                            <input
                              type="checkbox"
                              checked={t.has_school_wide_read_access}
                              onChange={(e) =>
                                handleTeacherPermToggle(t.teacher_id, "has_school_wide_read_access", e.target.checked)
                              }
                              className="size-4 rounded text-emerald-600 focus:ring-emerald-500"
                            />
                            <span className="ml-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                              {t.has_school_wide_read_access ? "Granted" : "Assigned Only"}
                            </span>
                          </label>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <label className="inline-flex items-center cursor-pointer">
                            <input
                              type="checkbox"
                              checked={t.can_export_attendance}
                              onChange={(e) =>
                                handleTeacherPermToggle(t.teacher_id, "can_export_attendance", e.target.checked)
                              }
                              className="size-4 rounded text-emerald-600 focus:ring-emerald-500"
                            />
                            <span className="ml-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                              {t.can_export_attendance ? "Allowed" : "Disabled"}
                            </span>
                          </label>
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
        {/* TAB 7: AUDIT LOGS                                                         */}
        {/* ========================================================================= */}
        {activeTab === "audit" && (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Institutional Attendance Audit Trail ({auditLogs.length})
            </h3>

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
                          <span className="font-bold text-indigo-600 dark:text-indigo-400">{log.action}</span>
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
          role="MANAGEMENT"
          onRecordCorrect={(rec) => setCorrectRecordTarget(rec)}
        />

        <SessionReopenModal
          isOpen={!!reopenSessionTarget}
          session={reopenSessionTarget}
          onClose={() => setReopenSessionTarget(null)}
          role="MANAGEMENT"
          onSuccess={() => {
            loadSessions();
            loadSummary();
          }}
        />

        <RecordCorrectionModal
          isOpen={!!correctRecordTarget}
          record={correctRecordTarget}
          onClose={() => setCorrectRecordTarget(null)}
          role="MANAGEMENT"
          onSuccess={() => {
            loadStudents();
            loadSummary();
          }}
        />
      </main>
    </div>
  );
}
