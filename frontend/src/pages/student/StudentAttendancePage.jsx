import { useState, useEffect } from "react";
import {
  UserCheck,
  Calendar,
  CheckCircle2,
  XCircle,
  Clock,
  Sparkles,
  ShieldAlert,
  ArrowRight,
  Filter,
} from "lucide-react";
import { toast } from "sonner";
import Sidebar from "../../components/Sidebar";
import { Card, Badge, LoadingSpinner, EmptyState } from "../../components/UIComponents";
import attendanceApi from "../../services/attendanceApi";

export default function StudentAttendancePage() {
  const [summaryData, setSummaryData] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  // Self Check-in Code input
  const [code, setCode] = useState("");
  const [submittingCode, setSubmittingCode] = useState(false);

  // History filters
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [sumRes, histRes] = await Promise.all([
        attendanceApi.getStudentSummary(),
        attendanceApi.getStudentHistory(),
      ]);
      setSummaryData(sumRes.data);
      setHistory(histRes.data.history || []);
    } catch (err) {
      toast.error("Failed to load attendance details.");
    } finally {
      setLoading(false);
    }
  };

  const handleFilterHistory = async () => {
    try {
      const params = {};
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;
      const res = await attendanceApi.getStudentHistory(params);
      setHistory(res.data.history || []);
    } catch (err) {
      toast.error("Failed to filter history.");
    }
  };

  const handleSubmitCode = async (e) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) {
      toast.error("Please enter the code provided by your teacher.");
      return;
    }

    setSubmittingCode(true);
    try {
      const res = await attendanceApi.submitStudentCode({ code: cleanCode });
      toast.success(res.data.message || "Attendance marked successfully!");
      setCode("");
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.error || "Invalid, expired, or unavailable attendance code.");
    } finally {
      setSubmittingCode(false);
    }
  };

  const stats = summaryData?.stats;

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      <Sidebar role="STUDENT" />

      <main className="flex-1 p-6 lg:p-10 space-y-8 max-w-6xl mx-auto">
        {/* Header */}
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
            <UserCheck size={14} />
            Student Self-Service
          </span>
          <h1 className="mt-2 text-2xl lg:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            My Attendance
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Submit your attendance code, view attendance percentage, and track your attendance record history.
          </p>
        </div>

        {loading ? (
          <LoadingSpinner text="Loading attendance summary..." />
        ) : (
          <>
            {/* Top Row: Attendance Percentage Hero + Code Entry Card */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Overall Percentage Card */}
              <Card className="flex flex-col justify-between border-emerald-200/80 bg-gradient-to-br from-emerald-500/5 via-white to-white dark:border-emerald-900/40 dark:from-emerald-950/20 dark:via-slate-900 dark:to-slate-900">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    My Attendance Standing
                  </span>
                  <div className="mt-4 flex items-baseline gap-2">
                    <span
                      className={`text-5xl font-black ${
                        stats?.is_low_attendance
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      {stats?.attendance_percentage || 100}%
                    </span>
                  </div>
                  <div className="mt-2">
                    {stats?.is_low_attendance ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-xs font-bold text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800">
                        <ShieldAlert size={12} /> Low Attendance Alert (&lt;{stats.low_attendance_threshold}%)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800">
                        <CheckCircle2 size={12} /> Good Academic Standing
                      </span>
                    )}
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
                  Admission No: <span className="font-semibold text-slate-700 dark:text-slate-300">{summaryData?.admission_number}</span> • Class:{" "}
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{summaryData?.class_section_name}</span>
                </div>
              </Card>

              {/* Submit Code Card */}
              <Card className="lg:col-span-2 border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center gap-2 mb-2">
                  <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:bg-emerald-400/10 dark:text-emerald-400">
                    <Sparkles size={18} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      Enter Attendance Code
                    </h3>
                    <p className="text-xs text-slate-500">
                      If your teacher generated an attendance code on the board, enter it below to mark yourself Present.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSubmitCode} className="mt-4 flex flex-col sm:flex-row items-stretch gap-3">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      maxLength={10}
                      value={code}
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                      placeholder="e.g. 7K9X2M"
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 px-4 py-3 font-mono text-lg font-bold tracking-widest text-slate-800 placeholder-slate-400 uppercase focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submittingCode || !code.trim()}
                    className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3 text-xs font-bold text-white hover:bg-emerald-500 shadow-emerald-600/25 transition-colors shadow-xs disabled:opacity-50"
                  >
                    <ArrowRight size={16} />
                    {submittingCode ? "Verifying..." : "Submit Code"}
                  </button>
                </form>

                <p className="mt-3 text-[11px] text-slate-400">
                  Note: Codes expire after 10 minutes. If you missed entering the code, please ask your teacher to mark you manually.
                </p>
              </Card>
            </div>

            {/* Metric Counters */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 text-center shadow-xs">
                <span className="text-[10px] font-bold uppercase text-slate-400">Total Applicable Sessions</span>
                <div className="mt-1 text-2xl font-black text-slate-800 dark:text-slate-100">
                  {stats?.total_applicable_sessions || 0}
                </div>
              </div>
              <div className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-4 dark:border-emerald-950/40 dark:bg-emerald-950/20 text-center shadow-xs">
                <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400">Present</span>
                <div className="mt-1 text-2xl font-black text-emerald-700 dark:text-emerald-300">
                  {stats?.present_count || 0}
                </div>
              </div>
              <div className="rounded-2xl border border-rose-100 bg-rose-50/50 p-4 dark:border-rose-950/40 dark:bg-rose-950/20 text-center shadow-xs">
                <span className="text-[10px] font-bold uppercase text-rose-700 dark:text-rose-400">Absent</span>
                <div className="mt-1 text-2xl font-black text-rose-700 dark:text-rose-300">
                  {stats?.absent_count || 0}
                </div>
              </div>
              <div className="rounded-2xl border border-amber-100 bg-amber-50/50 p-4 dark:border-amber-950/40 dark:bg-amber-950/20 text-center shadow-xs">
                <span className="text-[10px] font-bold uppercase text-amber-800 dark:text-amber-400">Late / Excused</span>
                <div className="mt-1 text-2xl font-black text-amber-800 dark:text-amber-300">
                  {(stats?.late_count || 0) + (stats?.excused_count || 0)}
                </div>
              </div>
            </div>

            {/* Attendance History Section */}
            <Card>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800 mb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Calendar size={18} className="text-emerald-600 dark:text-emerald-400" />
                    My Attendance History ({history.length})
                  </h3>
                  <p className="text-xs text-slate-500">Chronological record of every session and recorded status.</p>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  />
                  <span className="text-xs text-slate-400">to</span>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  />
                  <button
                    onClick={handleFilterHistory}
                    className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 shadow-emerald-600/25 shadow-xs transition-colors"
                  >
                    Filter
                  </button>
                </div>
              </div>

              {history.length === 0 ? (
                <EmptyState title="No attendance history" description="No attendance sessions have been logged for your class in this range." />
              ) : (
                <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100/70 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Date</th>
                        <th className="px-4 py-3 font-semibold">Session / Period</th>
                        <th className="px-4 py-3 font-semibold">Subject</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                        <th className="px-4 py-3 font-semibold text-right">Verification Source</th>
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
                          <td className="px-4 py-3">
                            {r.status === "PRESENT" ? (
                              <Badge variant="emerald">Present</Badge>
                            ) : r.status === "LATE" ? (
                              <Badge variant="amber">Late</Badge>
                            ) : r.status === "EXCUSED" ? (
                              <Badge variant="teal">Excused</Badge>
                            ) : (
                              <Badge variant="rose">Absent</Badge>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              {r.source === "STUDENT_CODE" ? "Self Check-In Code" : "Teacher Manual"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        )}
      </main>
    </div>
  );
}
