import { useState, useEffect, useCallback } from "react";
import {
  X,
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ShieldAlert,
  History,
  User,
  BookOpen,
  Filter,
} from "lucide-react";
import { Badge, LoadingSpinner, EmptyState } from "./UIComponents";
import attendanceApi from "../services/attendanceApi";

export default function StudentAttendanceDetailModal({
  isOpen,
  onClose,
  studentId,
  role = "MANAGEMENT",
  onRecordCorrect = null,
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;

      let res;
      if (role === "PRINCIPAL") {
        res = await attendanceApi.getPrincipalStudentHistory(studentId, params);
      } else if (role === "TEACHER") {
        res = await attendanceApi.getTeacherStudentHistory(studentId, params);
      } else {
        res = await attendanceApi.getManagementStudentHistory(studentId, params);
      }
      setData(res.data);
    } catch (err) {
      console.error("Failed to load student attendance history", err);
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, role, studentId]);

  useEffect(() => {
    if (isOpen && studentId) {
      loadHistory();
    } else {
      setData(null);
      setDateFrom("");
      setDateTo("");
    }
  }, [isOpen, studentId, loadHistory]);

  if (!isOpen) return null;

  const stats = data?.stats;
  const student = data?.student;
  const history = data?.history || [];
  const auditLogs = data?.audit_logs || [];

  const getStatusBadge = (status) => {
    switch (status) {
      case "PRESENT":
        return <Badge variant="emerald">Present</Badge>;
      case "LATE":
        return <Badge variant="amber">Late</Badge>;
      case "EXCUSED":
        return <Badge variant="indigo">Excused</Badge>;
      case "ABSENT":
        return <Badge variant="rose">Absent</Badge>;
      default:
        return <Badge variant="neutral">{status || "Unmarked"}</Badge>;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="relative flex max-h-[90vh] w-full max-w-4xl flex-col rounded-3xl border border-slate-200/90 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4.5 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
          <div className="flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-600 dark:bg-indigo-400/10 dark:text-indigo-400">
              <User size={22} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {student?.student_name || "Student Attendance Profile"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Admission No: <span className="font-semibold text-slate-700 dark:text-slate-300">{student?.admission_number}</span> • Class:{" "}
                <span className="font-semibold text-slate-700 dark:text-slate-300">{student?.class_section_name || "N/A"}</span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex size-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <LoadingSpinner text="Loading student attendance history..." />
          ) : data ? (
            <>
              {/* Stats Cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40 text-center">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Attendance</span>
                  <div className={`mt-1 text-2xl font-black ${
                    stats?.is_low_attendance
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-emerald-600 dark:text-emerald-400"
                  }`}>
                    {stats?.attendance_percentage}%
                  </div>
                  <span className="text-[10px] text-slate-400 font-medium">
                    {stats?.is_low_attendance ? "Below Threshold" : "Good Standing"}
                  </span>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-emerald-50/50 p-4 dark:border-emerald-950/40 dark:bg-emerald-950/20 text-center">
                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">Present</span>
                  <div className="mt-1 text-2xl font-black text-emerald-700 dark:text-emerald-300">
                    {stats?.present_count}
                  </div>
                  <span className="text-[10px] text-emerald-600/70 dark:text-emerald-400/60 font-medium">Sessions</span>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-rose-50/50 p-4 dark:border-rose-950/40 dark:bg-rose-950/20 text-center">
                  <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-400 uppercase tracking-wider">Absent</span>
                  <div className="mt-1 text-2xl font-black text-rose-700 dark:text-rose-300">
                    {stats?.absent_count}
                  </div>
                  <span className="text-[10px] text-rose-600/70 dark:text-rose-400/60 font-medium">Sessions</span>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-amber-50/50 p-4 dark:border-amber-950/40 dark:bg-amber-950/20 text-center">
                  <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-400 uppercase tracking-wider">Late</span>
                  <div className="mt-1 text-2xl font-black text-amber-800 dark:text-amber-300">
                    {stats?.late_count}
                  </div>
                  <span className="text-[10px] text-amber-700/70 dark:text-amber-400/60 font-medium">Arrivals</span>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-indigo-50/50 p-4 dark:border-indigo-950/40 dark:bg-indigo-950/20 text-center">
                  <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-400 uppercase tracking-wider">Excused</span>
                  <div className="mt-1 text-2xl font-black text-indigo-700 dark:text-indigo-300">
                    {stats?.excused_count}
                  </div>
                  <span className="text-[10px] text-indigo-600/70 dark:text-indigo-400/60 font-medium">Absences</span>
                </div>
              </div>

              {/* Consecutive Absences Alert */}
              {stats?.consecutive_absent_days > 1 && (
                <div className="flex items-center gap-3 rounded-2xl border border-rose-300/80 bg-rose-50/80 p-3.5 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                  <ShieldAlert size={18} className="text-rose-600 shrink-0" />
                  <div>
                    <span className="font-bold">Chronic Absenteeism Warning:</span> This student has been absent for{" "}
                    <span className="font-extrabold underline">{stats.consecutive_absent_days} consecutive school days</span>.
                  </div>
                </div>
              )}

              {/* Filter controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/30">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <Filter size={15} className="text-slate-400" />
                  <span>Filter Date Range:</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  />
                  <span className="text-xs text-slate-400">to</span>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  />
                  <button
                    onClick={loadHistory}
                    className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors shadow-xs"
                  >
                    Apply
                  </button>
                </div>
              </div>

              {/* History Table */}
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                  <Calendar size={16} className="text-indigo-500" />
                  Attendance Session Records ({history.length})
                </h3>

                {history.length === 0 ? (
                  <EmptyState title="No records found" description="No attendance sessions recorded for the selected range." />
                ) : (
                  <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100/70 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Date</th>
                          <th className="px-4 py-3 font-semibold">Session / Period</th>
                          <th className="px-4 py-3 font-semibold">Subject</th>
                          <th className="px-4 py-3 font-semibold">Status</th>
                          <th className="px-4 py-3 font-semibold">Source</th>
                          <th className="px-4 py-3 font-semibold">Marked By</th>
                          {onRecordCorrect && (
                            <th className="px-4 py-3 font-semibold text-right">Action</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {history.map((r) => (
                          <tr key={r.record_id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                            <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{r.date}</td>
                            <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                              {r.period ? `Period ${r.period}` : "Daily Attendance"}
                            </td>
                            <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{r.subject_name || "General"}</td>
                            <td className="px-4 py-3">{getStatusBadge(r.status)}</td>
                            <td className="px-4 py-3">
                              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                                {r.source === "STUDENT_CODE" ? "Self Check-In Code" : "Teacher Manual"}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                              {r.marked_by || "System"}
                              {r.correction_reason && (
                                <div className="text-[10px] text-indigo-600 dark:text-indigo-400 italic">
                                  Reason: {r.correction_reason}
                                </div>
                              )}
                            </td>
                            {onRecordCorrect && (
                              <td className="px-4 py-3 text-right">
                                <button
                                  onClick={() => onRecordCorrect(r)}
                                  className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50 dark:border-slate-700 dark:text-indigo-400 dark:hover:bg-slate-800 transition-colors"
                                >
                                  Correct
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Audit Trail (Management / Principal only) */}
              {auditLogs.length > 0 && (
                <div className="pt-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                    <History size={16} className="text-slate-400" />
                    Audit Correction Trail
                  </h3>
                  <div className="space-y-2">
                    {auditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="flex items-center justify-between rounded-xl border border-slate-200/70 bg-slate-50/50 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/30"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">{log.action}:</span>
                          {log.previous_status && (
                            <span className="text-slate-400 line-through">{log.previous_status}</span>
                          )}
                          <span className="font-bold text-indigo-600 dark:text-indigo-400">{log.new_status}</span>
                          <span className="text-slate-500 text-[11px]">by {log.actor_name}</span>
                          {log.reason && (
                            <span className="text-slate-400 italic text-[11px]">({log.reason})</span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400">
                          {new Date(log.timestamp).toLocaleDateString()} {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
