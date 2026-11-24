import { useState } from "react";
import { X, RotateCcw, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import attendanceApi from "../services/attendanceApi";

export default function SessionReopenModal({
  isOpen,
  onClose,
  session,
  role = "MANAGEMENT",
  onSuccess,
}) {
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen || !session) return null;

  const handleReopen = async (e) => {
    e.preventDefault();
    if (!reason.trim()) {
      toast.error("Please enter a valid reason for reopening this session.");
      return;
    }

    setSubmitting(true);
    try {
      if (role === "PRINCIPAL") {
        await attendanceApi.principalReopenSession(session.id, { reason });
      } else {
        await attendanceApi.reopenSession(session.id, { reason });
      }
      toast.success("Attendance session reopened successfully.");
      setReason("");
      onSuccess?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to reopen session.");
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
          <div className="flex size-11 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 dark:bg-amber-400/10 dark:text-amber-400">
            <RotateCcw size={22} />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Reopen Finalized Session</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {session.class_section_name} • {session.date}
            </p>
          </div>
        </div>

        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300 flex items-start gap-2.5">
          <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
          <span>
            Reopening allows records to be edited or marked again. School audit policy requires an official justification for this action.
          </span>
        </div>

        <form onSubmit={handleReopen} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Reason for Reopening <span className="text-rose-500">*</span>
            </label>
            <textarea
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Correct medical leave for 3 students approved by Principal"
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
              className="flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 transition-colors shadow-xs disabled:opacity-50"
            >
              <RotateCcw size={14} />
              {submitting ? "Reopening..." : "Authorize & Reopen"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
