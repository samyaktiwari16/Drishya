import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  UserCheck,
  Calendar,
  Users,
  CheckCircle,
  XCircle,
  Clock,
  Play,
  Eye,
  FileSpreadsheet,
  Download,
  Plus,
  ShieldCheck,
  Sparkles,
  School,
  Filter,
} from "lucide-react";
import { toast } from "sonner";
import Sidebar from "../../components/Sidebar";
import { Card, Badge, LoadingSpinner, EmptyState, SearchInput } from "../../components/UIComponents";
import StudentAttendanceDetailModal from "../../components/StudentAttendanceDetailModal";
import attendanceApi from "../../services/attendanceApi";

export default function TeacherAttendancePage() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("classes"); // classes, students, reports
  const [loading, setLoading] = useState(false);

  const [classesData, setClassesData] = useState(null);
  const [studentsData, setStudentsData] = useState(null);
  const [reportsData, setReportsData] = useState(null);
  const [sessions, setSessions] = useState([]);

  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState(null);

  // New Session Modal State
  const [newSessionModalOpen, setNewSessionModalOpen] = useState(false);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [selectedPeriod, setSelectedPeriod] = useState("1");
  const [selectedSubjectId, setSelectedSubjectId] = useState("");
  const [enableCode, setEnableCode] = useState(true);
  const [creatingSession, setCreatingSession] = useState(false);

  useEffect(() => {
    loadClasses();
    loadSessions();
  }, []);

  useEffect(() => {
    if (activeTab === "classes") {
      loadClasses();
      loadSessions();
    }
    if (activeTab === "students") loadStudents();
    if (activeTab === "reports") loadReports();
  }, [activeTab]);

  const loadClasses = async () => {
    setLoading(true);
    try {
      const res = await attendanceApi.getTeacherClasses();
      setClassesData(res.data);
    } catch (err) {
      toast.error("Failed to load assigned classes.");
    } finally {
      setLoading(false);
    }
  };

  const loadSessions = async () => {
    try {
      const res = await attendanceApi.getTeacherSessions();
      setSessions(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const loadStudents = async () => {
    setLoading(true);
    try {
      const params = {};
      if (search) params.search = search;
      if (classFilter) params.class_section = classFilter;

      const res = await attendanceApi.getTeacherStudents(params);
      setStudentsData(res.data);
    } catch (err) {
      toast.error("Failed to load students.");
    } finally {
      setLoading(false);
    }
  };

  const loadReports = async () => {
    setLoading(true);
    try {
      const res = await attendanceApi.getTeacherReports();
      setReportsData(res.data);
    } catch (err) {
      toast.error("Failed to load attendance reports.");
    } finally {
      setLoading(false);
    }
  };

  const handleStartSession = async (e) => {
    e.preventDefault();
    if (!selectedClassId) {
      toast.error("Please select a class section.");
      return;
    }

    setCreatingSession(true);
    try {
      const payload = {
        class_section: selectedClassId,
        enable_code: enableCode,
      };
      if (classesData?.attendance_mode === "EVERY_PERIOD") {
        payload.period = parseInt(selectedPeriod);
        if (selectedSubjectId) payload.subject = selectedSubjectId;
      }

      const res = await attendanceApi.createTeacherSession(payload);
      toast.success("Attendance session created.");
      setNewSessionModalOpen(false);
      navigate(`/teacher/attendance/session/${res.data.id}`);
    } catch (err) {
      if (err.response?.status === 409 && err.response?.data?.existing_session_id) {
        toast.info("Resuming existing session for today.");
        setNewSessionModalOpen(false);
        navigate(`/teacher/attendance/session/${err.response.data.existing_session_id}`);
      } else {
        toast.error(err.response?.data?.error || "Failed to start attendance session.");
      }
    } finally {
      setCreatingSession(false);
    }
  };

  const handleExportCSV = async () => {
    try {
      const res = await attendanceApi.getTeacherExportBlob();
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `teacher_attendance_report.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success("Report downloaded successfully.");
    } catch (err) {
      toast.error("Export permission required or error generating report.");
    }
  };

  const isEveryPeriod = classesData?.attendance_mode === "EVERY_PERIOD";
  const myClasses = classesData?.classes || [];

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      <Sidebar role="TEACHER" />

      <main className="flex-1 p-6 lg:p-10 space-y-8 max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800">
                <UserCheck size={14} />
                Faculty Portal
              </span>
              <span className="text-xs text-slate-400 font-medium">
                Mode:{" "}
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  {isEveryPeriod ? "Every-Period Attendance" : "Class-Teacher Daily"}
                </span>
              </span>
            </div>
            <h1 className="mt-2 text-2xl lg:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Class Attendance
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Conduct attendance sessions, generate student check-in codes, mark manual attendance, and view reports.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setNewSessionModalOpen(true)}
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 transition-colors shadow-xs"
            >
              <Plus size={16} />
              Take Attendance
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
          {[
            { id: "classes", label: "My Classes & Sessions", icon: School },
            { id: "students", label: "Student Attendance Search", icon: Users },
            { id: "reports", label: "Class Reports", icon: FileSpreadsheet },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                  active
                    ? "bg-indigo-600 text-white shadow-xs"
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
        {/* TAB 1: MY CLASSES & SESSIONS                                              */}
        {/* ========================================================================= */}
        {activeTab === "classes" && (
          <div className="space-y-6">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white mb-3">
                Assigned Class Sections ({myClasses.length})
              </h2>
              {loading ? (
                <LoadingSpinner text="Loading assigned classes..." />
              ) : myClasses.length === 0 ? (
                <EmptyState title="No assigned classes" description="You have not been assigned to any class sections yet." />
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {myClasses.map((c) => (
                    <Card key={c.id} className="flex flex-col justify-between hover:border-indigo-300 dark:hover:border-indigo-700 transition-all">
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-base font-extrabold text-slate-900 dark:text-white">
                            {c.standard} - Section {c.section}
                          </span>
                          {c.is_class_teacher ? (
                            <Badge variant="indigo">Class Teacher</Badge>
                          ) : (
                            <Badge variant="neutral">Subject Faculty</Badge>
                          )}
                        </div>

                        {c.subjects?.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-2 mb-4">
                            {c.subjects.map((sub) => (
                              <span
                                key={sub.id}
                                className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                              >
                                {sub.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 mt-4 flex items-center justify-between">
                        <span className="text-[11px] text-slate-400">
                          {c.can_take_attendance ? "Authorized to mark" : "View-only allocation"}
                        </span>
                        {c.can_take_attendance && (
                          <button
                            onClick={() => {
                              setSelectedClassId(c.id);
                              setNewSessionModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 shadow-xs"
                          >
                            <Play size={13} />
                            Start Attendance
                          </button>
                        )}
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>

            {/* Recent Sessions conducted */}
            <div className="pt-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                <Calendar size={16} className="text-indigo-600" />
                Recent Attendance Sessions ({sessions.length})
              </h3>

              {sessions.length === 0 ? (
                <EmptyState title="No sessions conducted yet" description="Start a session using the button above." />
              ) : (
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 shadow-xs">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100/70 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Date</th>
                        <th className="px-4 py-3 font-semibold">Class Section</th>
                        <th className="px-4 py-3 font-semibold">Period / Type</th>
                        <th className="px-4 py-3 font-semibold">Code</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                        <th className="px-4 py-3 font-semibold text-center">Summary (P/A/L/E)</th>
                        <th className="px-4 py-3 font-semibold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {sessions.map((sess) => (
                        <tr key={sess.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{sess.date}</td>
                          <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{sess.class_section_name}</td>
                          <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                            {sess.period ? `Period ${sess.period}` : "Daily Attendance"}
                          </td>
                          <td className="px-4 py-3 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                            {sess.code || "—"}
                          </td>
                          <td className="px-4 py-3">
                            {sess.status === "FINALIZED" ? (
                              <Badge variant="emerald">Finalized</Badge>
                            ) : (
                              <Badge variant="amber">In Progress</Badge>
                            )}
                          </td>
                          <td className="px-4 py-3 text-center text-slate-600 font-medium">
                            <span className="text-emerald-600 font-bold">{sess.present_count}P</span> /{" "}
                            <span className="text-rose-600 font-bold">{sess.absent_count}A</span> /{" "}
                            <span className="text-amber-600 font-bold">{sess.late_count}L</span> /{" "}
                            <span className="text-indigo-600 font-bold">{sess.excused_count}E</span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              onClick={() => navigate(`/teacher/attendance/session/${sess.id}`)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            >
                              <Eye size={12} />
                              {sess.status === "FINALIZED" ? "View Roster" : "Open Session"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 2: STUDENT ATTENDANCE SEARCH                                          */}
        {/* ========================================================================= */}
        {activeTab === "students" && (
          <div className="space-y-4">
            {studentsData?.has_school_wide_read && (
              <div className="flex items-center gap-2 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-3 text-xs text-indigo-800 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300">
                <Sparkles size={16} className="text-indigo-600 shrink-0" />
                <span>
                  <strong className="font-bold">School-Wide Read Access Enabled:</strong> You have been authorized by Management to search and view attendance across all school classes.
                </span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex-1 max-w-md">
                <SearchInput
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search student name or admission number..."
                />
              </div>

              <div className="flex items-center gap-3">
                <select
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <option value="">All Authorized Classes</option>
                  {myClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.standard} - {c.section}
                    </option>
                  ))}
                </select>

                <button
                  onClick={loadStudents}
                  className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700 shadow-xs"
                >
                  Search
                </button>
              </div>
            </div>

            {loading ? (
              <LoadingSpinner text="Loading students..." />
            ) : studentsData?.students?.length === 0 ? (
              <EmptyState title="No students found" description="No students match the criteria in your authorized scope." />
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
                      <th className="px-4 py-3 font-semibold text-right">Attendance %</th>
                      <th className="px-4 py-3 font-semibold text-right">History</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {studentsData?.students?.map((s) => (
                      <tr
                        key={s.student_id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                        onClick={() => setSelectedStudentId(s.student_id)}
                      >
                        <td className="px-4 py-3 font-bold text-indigo-600 dark:text-indigo-400">{s.admission_number}</td>
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{s.student_name}</td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{s.class_section_name}</td>
                        <td className="px-4 py-3 text-center text-slate-500">{s.total_applicable_sessions}</td>
                        <td className="px-4 py-3 text-center font-bold text-emerald-600">{s.present_count}</td>
                        <td className="px-4 py-3 text-center font-bold text-rose-600">{s.absent_count}</td>
                        <td className="px-4 py-3 text-center font-bold text-amber-600">{s.late_count}</td>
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
                            View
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
        {/* TAB 3: CLASS REPORTS                                                      */}
        {/* ========================================================================= */}
        {activeTab === "reports" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Class Attendance Summaries</h3>
                <p className="text-xs text-slate-500">Aggregated attendance percentages for your authorized classes.</p>
              </div>

              {reportsData?.can_export && (
                <button
                  onClick={handleExportCSV}
                  className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700 shadow-xs"
                >
                  <Download size={14} />
                  Export CSV
                </button>
              )}
            </div>

            {loading ? (
              <LoadingSpinner text="Loading reports..." />
            ) : reportsData?.summaries?.length === 0 ? (
              <EmptyState title="No report data" description="No attendance records found for your classes." />
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/70 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Class Section</th>
                      <th className="px-4 py-3 font-semibold text-center">Enrolled</th>
                      <th className="px-4 py-3 font-semibold text-center">Sessions Held</th>
                      <th className="px-4 py-3 font-semibold text-center text-emerald-600">Present</th>
                      <th className="px-4 py-3 font-semibold text-center text-rose-600">Absent</th>
                      <th className="px-4 py-3 font-semibold text-center text-amber-600">Late</th>
                      <th className="px-4 py-3 font-semibold text-right">Attendance %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {reportsData?.summaries?.map((r) => (
                      <tr key={r.class_section_id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">{r.class_name}</td>
                        <td className="px-4 py-3 text-center text-slate-500 font-semibold">{r.total_enrolled}</td>
                        <td className="px-4 py-3 text-center font-bold text-slate-700 dark:text-slate-300">{r.total_sessions}</td>
                        <td className="px-4 py-3 text-center font-bold text-emerald-600">{r.present_count}</td>
                        <td className="px-4 py-3 text-center font-bold text-rose-600">{r.absent_count}</td>
                        <td className="px-4 py-3 text-center font-bold text-amber-600">{r.late_count}</td>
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

        {/* Start Attendance Modal */}
        {newSessionModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <div className="relative w-full max-w-md rounded-3xl border border-slate-200/90 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">Take Attendance</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Launch a live code check-in or manual roster sheet for your class.
              </p>

              <form onSubmit={handleStartSession} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Select Class Section <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    value={selectedClassId}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="">-- Choose Class --</option>
                    {myClasses
                      .filter((c) => c.can_take_attendance)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.standard} - Section {c.section} {c.is_class_teacher ? "(Class Teacher)" : ""}
                        </option>
                      ))}
                  </select>
                </div>

                {isEveryPeriod && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Period Number <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={selectedPeriod}
                        onChange={(e) => setSelectedPeriod(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        {[1, 2, 3, 4, 5, 6, 7, 8].map((p) => (
                          <option key={p} value={p}>
                            Period {p}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Subject (Optional)
                      </label>
                      <select
                        value={selectedSubjectId}
                        onChange={(e) => setSelectedSubjectId(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        <option value="">General</option>
                        {myClasses
                          .find((c) => c.id === parseInt(selectedClassId))
                          ?.subjects?.map((sub) => (
                            <option key={sub.id} value={sub.id}>
                              {sub.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>
                )}

                <div className="pt-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enableCode}
                      onChange={(e) => setEnableCode(e.target.checked)}
                      className="size-4 rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Generate live self-check-in code for students
                    </span>
                  </label>
                  <p className="text-[10px] text-slate-400 mt-1 pl-6">
                    You can still mark students manually or override their statuses at any time.
                  </p>
                </div>

                <div className="flex justify-end gap-2.5 pt-4">
                  <button
                    type="button"
                    onClick={() => setNewSessionModalOpen(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creatingSession}
                    className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 transition-colors shadow-xs disabled:opacity-50"
                  >
                    {creatingSession ? "Creating..." : "Launch Session"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Student History Modal */}
        <StudentAttendanceDetailModal
          isOpen={!!selectedStudentId}
          studentId={selectedStudentId}
          onClose={() => setSelectedStudentId(null)}
          role="TEACHER"
        />
      </main>
    </div>
  );
}
