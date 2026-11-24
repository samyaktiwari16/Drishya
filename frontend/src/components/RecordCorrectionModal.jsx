import { useState, useEffect } from "react";
import { X, Edit3, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import attendanceApi from "../services/attendanceApi";

export default function RecordCorrectionModal({
  isOpen,
  onClose,
  record,
  role = "MANAGEMENT",
  onSuccess,
}) {
  const [status, setStatus] = useState("PRESENT");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (record) {
      setStatus(record.status || "PRESENT");
      setReason("");
    }
  }, [record]);

  if (!isOpen || !record) return null;

  const handleCorrect = async (e) => {
    e.preventDefault();
    if (!reason.trim()) {
      toast.error("Audit policy requires a reason for attendance correction.");
      return;
    }

    setSubmitting(true);
    try {
      if (role === "PRINCIPAL") {
        await attendanceApi.principalCorrectRecord(record.record_id || record.id, {
          status,
          reason,
        });
      } else {
        await attendanceApi.correctRecord(record.record_id || record.id, {
          status,
          reason,
        });
      }
      toast.success("Attendance record corrected and audited successfully.");
      onSuccess?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to correct attendance record.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="relative w-full max-w-md rounded-3xl border border-slate-200/90 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 flex size-8 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 transition-colors"
        >
          <X size={18} />
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="flex size-11 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:bg-emerald-400/10 dark:text-emerald-400">
            <Edit3 size={22} />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Correct Attendance Record</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {record.student_name || "Student"} • {record.date || record.session_date}
            </p>
          </div>
        </div>

        <form onSubmit={handleCorrect} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Attendance Status
            </label>
            <div className="grid grid-cols-4 gap-2">
              {["PRESENT", "ABSENT", "LATE", "EXCUSED"].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatus(st)}
                  className={`rounded-xl border py-2 text-xs font-bold transition-all ${
                    status === st
                      ? st === "PRESENT"
                        ? "border-emerald-500 bg-emerald-600 text-white shadow-xs"
                        : st === "ABSENT"
                        ? "border-rose-500 bg-rose-600 text-white shadow-xs"
                        : st === "LATE"
                        ? "border-amber-500 bg-amber-600 text-white shadow-xs"
                        : "border-teal-500 bg-teal-600 text-white shadow-xs"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Mandatory Correction Reason <span className="text-rose-500">*</span>
            </label>
            <textarea
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Student was attending inter-school debate competition"
              className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 placeholder-slate-400"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 shadow-emerald-600/25 transition-colors shadow-xs disabled:opacity-50"
            >
              {submitting ? "Saving..." : "Save Correction"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
