import { useCallback, useEffect, useState } from "react";
import { Menu, BookMarked, Search, Library, RotateCcw, CheckCircle, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import Sidebar from "../../components/Sidebar";
import Dropdown from "../../components/Dropdown";
import Modal from "../../components/Modal";
import { Card, LoadingSpinner, EmptyState } from "../../components/UIComponents";
import libraryApi from "../../services/libraryApi";
import api from "../../services/api";

const LIBRARIAN_NAV = [
  { label: "Dashboard", to: "/librarian/dashboard", icon: Library },
  { label: "Book Catalog", to: "/librarian/books", icon: BookMarked },
  { label: "Issue Book", to: "/librarian/issue", icon: BookMarked },
  { label: "Issued Books", to: "/librarian/issued-books", icon: BookMarked },
  { label: "Overdue Books", to: "/librarian/overdue", icon: AlertTriangle },
  { label: "Reservations", to: "/librarian/reservations", icon: BookMarked },
  { label: "Timetable", to: "/librarian/timetable", icon: BookMarked },
  { label: "Library Policy", to: "/librarian/policy", icon: BookMarked },
];

function formatDate(d) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

// Student search & book search with advanced dropdown
function StudentSearchDropdown({ value, onChange, students }) {
  const opts = students.map((s) => ({
    value: String(s.id),
    label: s.full_name || s.user_full_name || [s.first_name, s.last_name].filter(Boolean).join(" ") || s.username || s.user?.username || "Unknown",
    sublabel: s.admission_number || "",
    badge: s.class_section_name || "",
  }));
  return (
    <Dropdown
      label="Select Student"
      value={value}
      onChange={onChange}
      options={opts}
      placeholder="Search student by name / admission..."
      required
      searchable
    />
  );
}

function BookSearchDropdown({ value, onChange, books }) {
  const opts = books.map((b) => ({
    value: String(b.id),
    label: b.title,
    sublabel: b.author,
    badge: b.available_copies > 0 ? `${b.available_copies} avail.` : "Unavailable",
    disabled: b.available_copies < 1,
  }));
  return (
    <Dropdown
      label="Select Book"
      value={value}
      onChange={onChange}
      options={opts}
      placeholder="Search book by title, author..."
      required
      searchable
    />
  );
}

export default function IssueReturnPage() {
  const [tab, setTab] = useState("issue"); // "issue" | "return"
  const [students, setStudents] = useState([]);
  const [books, setBooks] = useState([]);
  const [issuedBooks, setIssuedBooks] = useState([]);
  const [issueForm, setIssueForm] = useState({ book: "", student: "", notes: "" });
  const [selectedIssueId, setSelectedIssueId] = useState("");
  const [returnNotes, setReturnNotes] = useState("");
  const [issuing, setIssuing] = useState(false);
  const [returning, setReturning] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [confirmReturn, setConfirmReturn] = useState(false);
  const [policy, setPolicy] = useState(null);
  const [issueSearch, setIssueSearch] = useState("");
  const [issueList, setIssueList] = useState([]);
  const [issueListLoading, setIssueListLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, bRes, polRes] = await Promise.allSettled([
        api.get("/management/students/"),
        libraryApi.getBooks({ page_size: 200, is_active: "true" }),
        libraryApi.getPolicy(),
      ]);
      if (sRes.status === "fulfilled") {
        const d = sRes.value.data;
        setStudents(Array.isArray(d) ? d : d.results || []);
      }
      if (bRes.status === "fulfilled") {
        const d = bRes.value.data;
        setBooks(Array.isArray(d) ? d : d.results || []);
      }
      if (polRes.status === "fulfilled") setPolicy(polRes.value.data);
    } catch {
      toast.error("Failed to load data.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadIssuedList = useCallback(async () => {
    setIssueListLoading(true);
    try {
      const params = { page_size: 50 };
      if (issueSearch) params.search = issueSearch;
      const res = await libraryApi.getIssuedBooks(params);
      const d = res.data;
      setIssueList(Array.isArray(d) ? d : d.results || []);
    } catch {
      toast.error("Failed to load issued books.");
    } finally {
      setIssueListLoading(false);
    }
  }, [issueSearch]);

  useEffect(() => { loadData(); }, [loadData]);
  useEffect(() => { if (tab === "return") loadIssuedList(); }, [tab, loadIssuedList]);

  const handleIssue = async (e) => {
    e.preventDefault();
    if (!issueForm.book || !issueForm.student) {
      toast.error("Please select both a book and a student.");
      return;
    }
    setIssuing(true);
    try {
      await libraryApi.issueBook({
        book: Number(issueForm.book),
        student: Number(issueForm.student),
        notes: issueForm.notes,
      });
      toast.success("Book issued successfully!");
      setIssueForm({ book: "", student: "", notes: "" });
      loadData();
    } catch (err) {
      const errors = err.response?.data;
      const msg = errors?.book?.[0] || errors?.student?.[0] || errors?.detail || "Failed to issue book.";
      toast.error(msg);
    } finally {
      setIssuing(false);
    }
  };

  const handleReturn = async () => {
    if (!selectedIssueId) { toast.error("Please select an issued book to return."); return; }
    setReturning(true);
    try {
      const res = await libraryApi.returnBook(Number(selectedIssueId), { notes: returnNotes });
      const fine = res.data?.fine_amount;
      toast.success(`Book returned! ${fine > 0 ? `Fine: ₹${fine}` : "No fine."}`);
      setSelectedIssueId("");
      setReturnNotes("");
      setConfirmReturn(false);
      loadIssuedList();
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to return book.");
    } finally {
      setReturning(false);
    }
  };

  const selectedIssue = issueList.find((i) => String(i.id) === String(selectedIssueId));

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      <Sidebar role="LIBRARIAN" isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} customNav={LIBRARIAN_NAV} />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/95 sm:px-6">
          <button onClick={() => setSidebarOpen(true)} className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden">
            <Menu size={18} />
          </button>
          <h1 className="text-base font-bold text-slate-900 dark:text-white">Issue & Return Management</h1>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-5xl w-full mx-auto space-y-5">
          {/* Tab Selector */}
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800/60 p-1 border border-slate-200/60 dark:border-slate-700/60">
            {[
              { key: "issue", label: "Issue Book", icon: BookMarked },
              { key: "return", label: "Return Book", icon: RotateCcw },
            ].map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all ${
                  tab === key
                    ? "bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                <Icon size={14} />
                {label}
              </button>
            ))}
          </div>

          {loading ? (
            <LoadingSpinner text="Loading library data..." />
          ) : (
            <>
              {/* Issue Tab */}
              {tab === "issue" && (
                <div className="grid gap-5 lg:grid-cols-5">
                  <Card className="lg:col-span-3">
                    <h2 className="mb-4 text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <BookMarked size={16} className="text-emerald-500" />
                      Issue a Book to Student
                    </h2>
                    <form onSubmit={handleIssue} className="space-y-4">
                      <StudentSearchDropdown
                        value={issueForm.student}
                        onChange={(v) => setIssueForm({ ...issueForm, student: v })}
                        students={students}
                      />
                      <BookSearchDropdown
                        value={issueForm.book}
                        onChange={(v) => setIssueForm({ ...issueForm, book: v })}
                        books={books}
                      />
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">Notes (optional)</label>
                        <textarea
                          value={issueForm.notes}
                          onChange={(e) => setIssueForm({ ...issueForm, notes: e.target.value })}
                          rows={2}
                          placeholder="Any additional notes..."
                          className="w-full resize-none rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={issuing}
                        className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-500 disabled:opacity-60 transition-all"
                      >
                        {issuing ? "Issuing..." : "Issue Book"}
                      </button>
                    </form>
                  </Card>

                  <div className="lg:col-span-2 space-y-3">
                    {policy && (
                      <Card>
                        <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-3">Active Library Policy</h3>
                        <dl className="space-y-2 text-xs">
                          {[
                            { label: "Max books/student", value: policy.max_books_per_student },
                            { label: "Borrow period", value: `${policy.borrow_duration_days} days` },
                            { label: "Fine/day", value: `₹${policy.fine_per_day}` },
                            { label: "Max fine", value: `₹${policy.max_fine}` },
                          ].map(({ label, value }) => (
                            <div key={label} className="flex items-center justify-between">
                              <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                              <dd className="font-semibold text-slate-900 dark:text-white">{value}</dd>
                            </div>
                          ))}
                        </dl>
                      </Card>
                    )}

                    {issueForm.student && (() => {
                      const s = students.find(st => String(st.id) === String(issueForm.student));
                      return s ? (
                        <Card>
                          <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-3">Selected Student</h3>
                          <div className="flex items-center gap-3">
                            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 dark:bg-emerald-900/40 font-bold text-emerald-700 dark:text-emerald-300">
                              {(s.user_full_name || s.username || "S").charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <p className="text-xs font-bold text-slate-900 dark:text-white">{s.user_full_name || s.username}</p>
                              <p className="text-[11px] text-slate-500">{s.admission_number}</p>
                              <p className="text-[11px] text-slate-500">{s.class_section_name}</p>
                            </div>
                          </div>
                        </Card>
                      ) : null;
                    })()}
                  </div>
                </div>
              )}

              {/* Return Tab */}
              {tab === "return" && (
                <div className="space-y-4">
                  <Card noPadding>
                    <div className="p-4 border-b border-slate-100 dark:border-slate-800/60">
                      <form onSubmit={(e) => { e.preventDefault(); loadIssuedList(); }} className="flex gap-2">
                        <div className="relative flex-1">
                          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                          <input
                            type="text"
                            value={issueSearch}
                            onChange={(e) => setIssueSearch(e.target.value)}
                            placeholder="Search student, book, admission..."
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-4 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          />
                        </div>
                        <button type="submit" className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500">Search</button>
                      </form>
                    </div>

                    {issueListLoading ? (
                      <div className="p-6"><LoadingSpinner text="Loading issued books..." /></div>
                    ) : issueList.length === 0 ? (
                      <div className="p-6"><EmptyState icon={BookMarked} title="No issued books" description="No books are currently checked out." /></div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800/60 max-h-[400px] overflow-y-auto">
                        {issueList.map((issue) => {
                          const isOverdue = issue.is_overdue;
                          const isSelected = String(issue.id) === String(selectedIssueId);
                          return (
                            <button
                              key={issue.id}
                              type="button"
                              onClick={() => setSelectedIssueId(isSelected ? "" : String(issue.id))}
                              className={`w-full flex items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                                isSelected
                                  ? "bg-emerald-50 dark:bg-emerald-950/20"
                                  : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div className={`flex size-2 shrink-0 rounded-full ${isOverdue ? "bg-rose-500 animate-pulse" : "bg-emerald-500"}`} />
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{issue.book_title}</p>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                    {issue.student_name} • {issue.student_admission}
                                  </p>
                                </div>
                              </div>
                              <div className="shrink-0 text-right">
                                <p className={`text-[11px] font-semibold ${isOverdue ? "text-rose-600 dark:text-rose-400" : "text-slate-600 dark:text-slate-400"}`}>
                                  Due: {formatDate(issue.due_date)}
                                </p>
                                {isOverdue && <p className="text-[10px] text-rose-500 font-bold">OVERDUE • ₹{issue.current_fine || 0}</p>}
                                {isSelected && <CheckCircle size={13} className="ml-auto text-emerald-500 mt-0.5" />}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </Card>

                  {selectedIssueId && selectedIssue && (
                    <Card>
                      <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-3">Process Return</h3>
                      <div className={`rounded-xl p-3 mb-4 ${selectedIssue.is_overdue ? "bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/30" : "bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/30"}`}>
                        <p className="text-xs font-bold text-slate-900 dark:text-white">{selectedIssue.book_title}</p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                          Student: {selectedIssue.student_name} ({selectedIssue.student_admission})
                        </p>
                        <p className="text-[11px] mt-1">
                          Due: <span className={selectedIssue.is_overdue ? "text-rose-600 font-bold" : "text-slate-600"}>{formatDate(selectedIssue.due_date)}</span>
                        </p>
                        {selectedIssue.is_overdue && (
                          <p className="text-[11px] text-rose-600 dark:text-rose-400 font-bold mt-1">
                            ⚠ Overdue Fine: ₹{selectedIssue.current_fine || 0}
                          </p>
                        )}
                      </div>

                      <textarea
                        value={returnNotes}
                        onChange={(e) => setReturnNotes(e.target.value)}
                        rows={2}
                        placeholder="Return notes (optional)..."
                        className="mb-3 w-full resize-none rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />

                      <div className="flex gap-2">
                        <button onClick={() => { setSelectedIssueId(""); setReturnNotes(""); }} className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">
                          Cancel
                        </button>
                        <button
                          onClick={() => setConfirmReturn(true)}
                          className="flex-1 rounded-xl bg-orange-600 py-2.5 text-xs font-semibold text-white hover:bg-orange-500 transition-colors"
                        >
                          Process Return
                        </button>
                      </div>
                    </Card>
                  )}
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Confirm Return Modal */}
      <Modal isOpen={confirmReturn} onClose={() => setConfirmReturn(false)} title="Confirm Return" maxWidth="max-w-sm">
        <div className="space-y-4">
          <div className="rounded-xl bg-orange-50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-900/30 p-4">
            <p className="text-xs font-bold text-slate-900 dark:text-white">{selectedIssue?.book_title}</p>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">Student: {selectedIssue?.student_name}</p>
            {selectedIssue?.is_overdue && (
              <p className="text-[11px] text-rose-600 font-bold mt-1">Fine to collect: ₹{selectedIssue.current_fine || 0}</p>
            )}
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">Are you sure you want to process this return?</p>
          <div className="flex gap-2">
            <button onClick={() => setConfirmReturn(false)} className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-2.5 text-xs font-semibold">Cancel</button>
            <button onClick={handleReturn} disabled={returning} className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white disabled:opacity-60">
              {returning ? "Processing..." : "Confirm Return"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
