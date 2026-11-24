import { useCallback, useEffect, useState } from "react";
import { Menu, Settings, Library, BookMarked, AlertTriangle, Save } from "lucide-react";
import { toast } from "sonner";
import Sidebar from "../../components/Sidebar";
import { Card, LoadingSpinner } from "../../components/UIComponents";
import libraryApi from "../../services/libraryApi";

const LIBRARIAN_NAV = [
  { label: "Dashboard", to: "/librarian/dashboard", icon: Library },
  { label: "Book Catalog", to: "/librarian/books", icon: BookMarked },
  { label: "Issue Book", to: "/librarian/issue", icon: BookMarked },
  { label: "Issued Books", to: "/librarian/issued-books", icon: BookMarked },
  { label: "Overdue Books", to: "/librarian/overdue", icon: AlertTriangle },
  { label: "Reservations", to: "/librarian/reservations", icon: BookMarked },
  { label: "Timetable", to: "/librarian/timetable", icon: BookMarked },
  { label: "Library Policy", to: "/librarian/policy", icon: Settings },
];

export default function LibraryPolicyPage() {
  const [policy, setPolicy] = useState(null);
  const [form, setForm] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const role = (localStorage.getItem("role") || sessionStorage.getItem("role") || "LIBRARIAN").toUpperCase();
  const isLibrarian = role === "LIBRARIAN";

  const loadPolicy = useCallback(async () => {
    setLoading(true);
    try {
      const res = await libraryApi.getPolicy();
      setPolicy(res.data);
      setForm({
        max_books_per_student: res.data.max_books_per_student,
        borrow_duration_days: res.data.borrow_duration_days,
        fine_per_day: res.data.fine_per_day,
        max_fine: res.data.max_fine,
        allow_borrow_with_fine: res.data.allow_borrow_with_fine,
      });
    } catch {
      toast.error("Failed to load library policy.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadPolicy(); }, [loadPolicy]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await libraryApi.updatePolicy(form);
      setPolicy(res.data);
      toast.success("Library policy updated successfully!");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to update policy.");
    } finally {
      setSaving(false);
    }
  };

  const Field = ({ label, name, type = "number", desc = "" }) => (
    <div className="space-y-1.5">
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">{label}</label>
      {desc && <p className="text-[11px] text-slate-500 dark:text-slate-400">{desc}</p>}
      {type === "checkbox" ? (
        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id={name}
            checked={!!form[name]}
            onChange={(e) => setForm({ ...form, [name]: e.target.checked })}
            disabled={!isLibrarian}
            className="size-4 rounded border-emerald-300 text-emerald-600 focus:ring-emerald-500 disabled:cursor-not-allowed"
          />
          <label htmlFor={name} className="text-xs font-medium text-slate-700 dark:text-slate-300">
            {form[name] ? "Enabled" : "Disabled"}
          </label>
        </div>
      ) : (
        <input
          type={type}
          step="0.01"
          min="0"
          value={form[name] ?? ""}
          onChange={(e) => setForm({ ...form, [name]: e.target.value })}
          disabled={!isLibrarian}
          className="w-full rounded-xl border border-emerald-200 dark:border-emerald-800/40 bg-emerald-50/20 dark:bg-emerald-950/15 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500 disabled:cursor-not-allowed disabled:opacity-60"
        />
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      <Sidebar
        role={role}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        customNav={role === "LIBRARIAN" ? LIBRARIAN_NAV : undefined}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/95 sm:px-6">
          <button onClick={() => setSidebarOpen(true)} className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden">
            <Menu size={18} />
          </button>
          <Settings size={18} className="text-emerald-500" />
          <h1 className="text-base font-bold text-slate-900 dark:text-white">Library Policy</h1>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-2xl w-full mx-auto space-y-5">
          {loading ? (
            <LoadingSpinner text="Loading policy..." />
          ) : (
            <>
              <div className="rounded-2xl bg-gradient-to-br from-emerald-950 via-slate-900 to-slate-900 border border-emerald-900/40 p-5 text-white">
                <div className="flex items-center gap-2 mb-1">
                  <Settings size={16} className="text-emerald-400" />
                  <h2 className="text-sm font-bold">Active Library Configuration</h2>
                </div>
                <p className="text-xs text-emerald-100/70">
                  {isLibrarian
                    ? "Configure borrowing rules, fine rates, and student borrowing limits."
                    : "Read-only view of the current library policy."}
                </p>
              </div>

              <Card>
                <form onSubmit={handleSave} className="space-y-5">
                  <Field
                    label="Maximum Books per Student"
                    name="max_books_per_student"
                    desc="How many books can a student have checked out at one time."
                  />
                  <Field
                    label="Default Borrow Period (days)"
                    name="borrow_duration_days"
                    desc="Number of days a student can keep a book before it's overdue."
                  />
                  <Field
                    label="Fine per Overdue Day (₹)"
                    name="fine_per_day"
                    desc="Amount charged per day after the due date."
                  />
                  <Field
                    label="Maximum Fine per Issue (₹)"
                    name="max_fine"
                    desc="Cap on how much fine can accrue for a single borrowed book."
                  />
                  <Field
                    label="Allow Borrowing with Outstanding Fines"
                    name="allow_borrow_with_fine"
                    type="checkbox"
                    desc="If disabled, students with overdue fines cannot borrow new books."
                  />

                  {isLibrarian && (
                    <button
                      type="submit"
                      disabled={saving}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-500 disabled:opacity-60 transition-all"
                    >
                      <Save size={14} />
                      {saving ? "Saving..." : "Save Policy"}
                    </button>
                  )}
                </form>
              </Card>

              {policy && (
                <Card>
                  <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-3">Last Updated</h3>
                  <p className="text-xs text-slate-500">
                    {new Date(policy.updated_at).toLocaleString("en-IN", {
                      day: "2-digit", month: "short", year: "numeric",
                      hour: "2-digit", minute: "2-digit",
                    })}
                  </p>
                </Card>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
