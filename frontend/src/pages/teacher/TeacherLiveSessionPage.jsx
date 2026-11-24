import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import {
  ArrowLeft,
  Copy,
  RotateCw,
  XCircle,
  CheckCircle2,
  Clock,
  Sparkles,
  Users,
  Save,
  Check,
  AlertCircle,
  HelpCircle,
  ShieldCheck,
  Eye,
} from "lucide-react";
import { toast } from "sonner";
import Sidebar from "../../components/Sidebar";
import { Card, Badge, LoadingSpinner, EmptyState } from "../../components/UIComponents";
import attendanceApi from "../../services/attendanceApi";

export default function TeacherLiveSessionPage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();

  const [sessionData, setSessionData] = useState(null);
  const [roster, setRoster] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [secondsRemaining, setSecondsRemaining] = useState(0);
  const [activeView, setActiveView] = useState("roster"); // 'roster' or 'code'
  const [finalizeConfirmOpen, setFinalizeConfirmOpen] = useState(false);

  useEffect(() => {
    loadSession();
    // Auto-refresh roster every 6 seconds if session is open and code is active
    const interval = setInterval(() => {
      loadSessionSilent();
    }, 6000);
    return () => clearInterval(interval);
  }, [sessionId]);

  // Countdown timer
  useEffect(() => {
    if (secondsRemaining <= 0) return;
    const timer = setInterval(() => {
      setSecondsRemaining((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [secondsRemaining]);

  const loadSession = async () => {
    setLoading(true);
    try {
      const res = await attendanceApi.getTeacherSessionDetail(sessionId);
      setSessionData(res.data.session);
      setRoster(res.data.roster);
      setSecondsRemaining(res.data.session.seconds_remaining || 0);
    } catch (err) {
      toast.error("Failed to load attendance session details.");
    } finally {
      setLoading(false);
    }
  };

  const loadSessionSilent = async () => {
    try {
      const res = await attendanceApi.getTeacherSessionDetail(sessionId);
      setSessionData(res.data.session);
      // Merge live submitted updates without overriding teacher's unsaved manual selections
      setRoster((prev) =>
        res.data.roster.map((newStudent) => {
          const current = prev.find((p) => p.student_id === newStudent.student_id);
          // If student just checked in via code, reflect it
          if (newStudent.source === "STUDENT_CODE" && current?.source !== "STUDENT_CODE") {
            return newStudent;
          }
          return current || newStudent;
        })
      );
      if (res.data.session.is_code_active) {
        setSecondsRemaining(res.data.session.seconds_remaining || 0);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleGenerateCode = async () => {
    try {
      const res = await attendanceApi.generateSessionCode(sessionId);
      toast.success("New attendance code generated!");
      setSessionData((prev) => ({
        ...prev,
        code: res.data.code,
        code_expires_at: res.data.code_expires_at,
        is_code_active: true,
      }));
      setSecondsRemaining(res.data.validity_minutes * 60);
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to generate code.");
    }
  };

  const handleCloseCode = async () => {
    try {
      await attendanceApi.closeSessionCode(sessionId);
      toast.info("Attendance code has been closed.");
      setSecondsRemaining(0);
      setSessionData((prev) => ({ ...prev, is_code_active: false }));
    } catch (err) {
      toast.error("Failed to close code.");
    }
  };

  const handleCopyCode = () => {
    if (!sessionData?.code) return;
    navigator.clipboard.writeText(sessionData.code);
    toast.success("Code copied to clipboard!");
  };

  const handleStatusChange = (studentId, newStatus) => {
    setRoster((prev) =>
      prev.map((s) => (s.student_id === studentId ? { ...s, status: newStatus, source: "MANUAL" } : s))
    );
  };

  const handleBulkMark = (status) => {
    setRoster((prev) =>
      prev.map((s) => ({
        ...s,
        status: status,
        source: s.source === "STUDENT_CODE" && status === "PRESENT" ? "STUDENT_CODE" : "MANUAL",
      }))
    );
    toast.info(`Marked all students as ${status}.`);
  };

  const handleSaveDraft = async () => {
    setSaving(true);
    try {
      const records = roster
        .filter((s) => s.status)
        .map((s) => ({
          student_id: s.student_id,
          status: s.status,
          correction_reason: s.correction_reason || "",
        }));

      await attendanceApi.saveManualRecords(sessionId, {
        records,
        finalize: false,
      });
      toast.success("Attendance draft saved successfully.");
      loadSession();
    } catch (err) {
      toast.error("Failed to save attendance.");
    } finally {
      setSaving(false);
    }
  };

  const handleFinalize = async () => {
    setSaving(true);
    try {
      const records = roster
        .filter((s) => s.status)
        .map((s) => ({
          student_id: s.student_id,
          status: s.status,
          correction_reason: s.correction_reason || "",
        }));

      await attendanceApi.saveManualRecords(sessionId, {
        records,
        finalize: true,
      });
      toast.success("Attendance session successfully finalized!");
      setFinalizeConfirmOpen(false);
      loadSession();
    } catch (err) {
      toast.error("Failed to finalize attendance.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
        <Sidebar role="TEACHER" />
        <main className="flex-1 flex items-center justify-center">
          <LoadingSpinner text="Loading attendance session..." />
        </main>
      </div>
    );
  }

  const isFinalized = sessionData?.status === "FINALIZED";
  const isOpen = sessionData?.status === "OPEN";

  const presentCount = roster.filter((r) => r.status === "PRESENT").length;
  const absentCount = roster.filter((r) => r.status === "ABSENT").length;
  const lateCount = roster.filter((r) => r.status === "LATE").length;
  const excusedCount = roster.filter((r) => r.status === "EXCUSED").length;
  const unmarkedCount = roster.filter((r) => !r.status).length;

  const minutes = Math.floor(secondsRemaining / 60);
  const seconds = secondsRemaining % 60;
  const timeFormatted = `${minutes}:${seconds < 10 ? "0" : ""}${seconds}`;

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      <Sidebar role="TEACHER" />

      <main className="flex-1 p-6 lg:p-10 space-y-6 max-w-7xl mx-auto">
        {/* Navigation Bar */}
        <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate("/teacher/attendance")}
              className="flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 transition-colors shadow-xs"
            >
              <ArrowLeft size={16} />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-extrabold text-slate-900 dark:text-white">
                  {sessionData?.class_section_name}
                </span>
                {sessionData?.period && (
                  <Badge variant="indigo">Period {sessionData.period}</Badge>
                )}
                {isFinalized ? (
                  <Badge variant="emerald">Finalized</Badge>
                ) : (
                  <Badge variant="amber">Live Session</Badge>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Date: <span className="font-semibold text-slate-700 dark:text-slate-300">{sessionData?.date}</span> • Subject:{" "}
                <span className="font-semibold text-slate-700 dark:text-slate-300">{sessionData?.subject_name}</span>
              </p>
            </div>
          </div>

          {/* Action Header Buttons */}
          <div className="flex items-center gap-2">
            {!isFinalized && (
              <>
                <button
                  onClick={handleSaveDraft}
                  disabled={saving}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 shadow-xs"
                >
                  <Save size={14} />
                  Save Draft
                </button>
                <button
                  onClick={() => setFinalizeConfirmOpen(true)}
                  disabled={saving}
                  className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 shadow-xs transition-colors"
                >
                  <Check size={14} />
                  Finalize Attendance
                </button>
              </>
            )}
          </div>
        </div>

        {/* Live Code Banner (if code is active or available) */}
        {isOpen && (
          <div className="relative overflow-hidden rounded-3xl border border-indigo-200 bg-gradient-to-r from-indigo-500/10 via-slate-50 to-indigo-500/5 p-6 dark:border-indigo-900/40 dark:from-indigo-950/40 dark:via-slate-900 dark:to-indigo-950/20 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white uppercase tracking-wider">
                    <Sparkles size={11} /> Student Check-In Code
                  </span>
                  {secondsRemaining > 0 ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                      <Clock size={13} className="animate-spin" /> {timeFormatted} remaining
                    </span>
                  ) : (
                    <span className="text-xs font-bold text-rose-500">Code Expired</span>
                  )}
                </div>

                <div className="mt-3 flex items-center gap-3">
                  <span className="font-mono text-4xl lg:text-5xl font-black tracking-widest text-indigo-700 dark:text-indigo-300 select-all">
                    {sessionData?.code || "—"}
                  </span>
                  {sessionData?.code && (
                    <button
                      onClick={handleCopyCode}
                      title="Copy attendance code"
                      className="flex size-10 items-center justify-center rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-indigo-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300 transition-colors shadow-xs"
                    >
                      <Copy size={16} />
                    </button>
                  )}
                </div>

                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Share this 6-character code on your board or projector. Students enter this code on their attendance page to self-verify.
                </p>
              </div>

              {/* Code Controls */}
              <div className="flex flex-col sm:items-end justify-center gap-2.5">
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleGenerateCode}
                    className="flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-white px-3.5 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:bg-slate-800 dark:text-indigo-300 shadow-xs transition-colors"
                  >
                    <RotateCw size={13} />
                    {sessionData?.code ? "Generate New Code" : "Create Code"}
                  </button>

                  {secondsRemaining > 0 && (
                    <button
                      onClick={handleCloseCode}
                      className="flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300 shadow-xs transition-colors"
                    >
                      <XCircle size={13} />
                      Close Code Early
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Live roster polling active</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Counter Summary Bar */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-center dark:border-slate-800 dark:bg-slate-900 shadow-xs">
            <span className="text-[10px] font-bold uppercase text-slate-400">Total Enrolled</span>
            <div className="text-xl font-black text-slate-800 dark:text-slate-100">{roster.length}</div>
          </div>
          <div className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-3.5 text-center dark:border-emerald-900/40 dark:bg-emerald-950/20 shadow-xs">
            <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400">Present</span>
            <div className="text-xl font-black text-emerald-700 dark:text-emerald-300">{presentCount}</div>
          </div>
          <div className="rounded-2xl border border-rose-100 bg-rose-50/50 p-3.5 text-center dark:border-rose-900/40 dark:bg-rose-950/20 shadow-xs">
            <span className="text-[10px] font-bold uppercase text-rose-700 dark:text-rose-400">Absent</span>
            <div className="text-xl font-black text-rose-700 dark:text-rose-300">{absentCount}</div>
          </div>
          <div className="rounded-2xl border border-amber-100 bg-amber-50/50 p-3.5 text-center dark:border-amber-900/40 dark:bg-amber-950/20 shadow-xs">
            <span className="text-[10px] font-bold uppercase text-amber-800 dark:text-amber-400">Late</span>
            <div className="text-xl font-black text-amber-800 dark:text-amber-300">{lateCount}</div>
          </div>
          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-3.5 text-center dark:border-indigo-900/40 dark:bg-indigo-950/20 shadow-xs">
            <span className="text-[10px] font-bold uppercase text-indigo-700 dark:text-indigo-400">Unmarked</span>
            <div className="text-xl font-black text-indigo-700 dark:text-indigo-300">{unmarkedCount}</div>
          </div>
        </div>

        {/* Manual Roster Sheet Table */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Users size={18} className="text-indigo-600" />
                Student Roster Sheet
              </h3>
              <p className="text-xs text-slate-500">
                Mark statuses individually, or apply bulk actions before saving.
              </p>
            </div>

            {!isFinalized && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-400 mr-1">Bulk:</span>
                <button
                  type="button"
                  onClick={() => handleBulkMark("PRESENT")}
                  className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300 transition-colors"
                >
                  All Present
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkMark("ABSENT")}
                  className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300 transition-colors"
                >
                  All Absent
                </button>
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100/70 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3 font-semibold">Adm No.</th>
                  <th className="px-4 py-3 font-semibold">Student Name</th>
                  <th className="px-4 py-3 font-semibold text-center">Status Source</th>
                  <th className="px-4 py-3 font-semibold text-right">Attendance Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {roster.map((s) => (
                  <tr key={s.student_id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-4 py-3 font-bold text-indigo-600 dark:text-indigo-400">{s.admission_number}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{s.student_name}</td>
                    <td className="px-4 py-3 text-center">
                      {s.source === "STUDENT_CODE" ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800">
                          <Sparkles size={10} /> Self Check-In
                        </span>
                      ) : s.source === "MANUAL" ? (
                        <span className="text-[11px] text-slate-500">Teacher Marked</span>
                      ) : (
                        <span className="text-[11px] text-slate-400 italic">Pending</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {isFinalized ? (
                        <span className="inline-block">{getStatusPill(s.status)}</span>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          {["PRESENT", "ABSENT", "LATE", "EXCUSED"].map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => handleStatusChange(s.student_id, st)}
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all ${
                                s.status === st
                                  ? st === "PRESENT"
                                    ? "bg-emerald-600 text-white shadow-xs"
                                    : st === "ABSENT"
                                    ? "bg-rose-600 text-white shadow-xs"
                                    : st === "LATE"
                                    ? "bg-amber-600 text-white shadow-xs"
                                    : "bg-indigo-600 text-white shadow-xs"
                                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              }`}
                            >
                              {st === "PRESENT"
                                ? "P"
                                : st === "ABSENT"
                                ? "A"
                                : st === "LATE"
                                ? "L"
                                : "E"}
                            </button>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Finalize Confirmation Modal */}
        {finalizeConfirmOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <div className="relative w-full max-w-md rounded-3xl border border-slate-200/90 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-3 mb-4">
                <div className="flex size-11 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:bg-emerald-400/10 dark:text-emerald-400">
                  <CheckCircle2 size={24} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Confirm Finalization</h3>
                  <p className="text-xs text-slate-500">Review attendance summary before final lock.</p>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-700 dark:bg-slate-800 space-y-2 mb-4">
                <div className="flex justify-between">
                  <span className="text-slate-500">Present Students:</span>
                  <span className="font-bold text-emerald-600">{presentCount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Late Arrivals:</span>
                  <span className="font-bold text-amber-600">{lateCount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Excused Leaves:</span>
                  <span className="font-bold text-indigo-600">{excusedCount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Absent Students:</span>
                  <span className="font-bold text-rose-600">{absentCount}</span>
                </div>
                {unmarkedCount > 0 && (
                  <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700 text-rose-700 dark:text-rose-400 font-bold">
                    <span>Unmarked (will default to Absent):</span>
                    <span>{unmarkedCount}</span>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setFinalizeConfirmOpen(false)}
                  disabled={saving}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 transition-colors"
                >
                  Review Again
                </button>
                <button
                  type="button"
                  onClick={handleFinalize}
                  disabled={saving}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition-colors shadow-xs"
                >
                  {saving ? "Finalizing..." : "Confirm & Finalize"}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function getStatusPill(status) {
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
      return <Badge variant="neutral">Unmarked</Badge>;
  }
}
