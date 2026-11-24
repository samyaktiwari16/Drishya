import { useCallback, useEffect, useState } from "react";
import {
  Menu, BookMarked, Library, AlertTriangle, Search, ChevronLeft, ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import Sidebar from "../../components/Sidebar";
import { Card, LoadingSpinner, EmptyState } from "../../components/UIComponents";
import libraryApi from "../../services/libraryApi";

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

function IssueRow({ issue, showFine = false }) {
  return (
    <tr className="border-b border-slate-100 dark:border-slate-800/60 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
      <td className="py-3 px-4">
        <p className="text-xs font-bold text-slate-900 dark:text-white">{issue.book_title}</p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">{issue.book_author}</p>
      </td>
      <td className="py-3 px-4">
        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">{issue.student_name}</p>
        <p className="text-[11px] text-slate-500">{issue.student_admission}</p>
      </td>
      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">{formatDate(issue.issue_date)}</td>
      <td className="py-3 px-4">
        <span className={`text-xs font-semibold ${issue.is_overdue ? "text-rose-600 dark:text-rose-400" : "text-slate-700 dark:text-slate-300"}`}>
          {formatDate(issue.due_date)}
        </span>
        {issue.is_overdue && <p className="text-[10px] text-rose-500 font-bold">OVERDUE</p>}
      </td>
      {showFine && (
        <td className="py-3 px-4">
          {issue.current_fine > 0 ? (
            <span className="rounded-lg bg-rose-50 dark:bg-rose-950/30 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:text-rose-300 border border-rose-100 dark:border-rose-900/30">
              ₹{issue.current_fine}
            </span>
          ) : (
            <span className="text-[11px] text-slate-400">—</span>
          )}
        </td>
      )}
      <td className="py-3 px-4">
        <span className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${
          issue.status === "ISSUED"
            ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border border-emerald-100 dark:border-emerald-900/30"
            : issue.status === "RETURNED"
            ? "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
            : "bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300"
        }`}>
          {issue.status}
        </span>
      </td>
    </tr>
  );
}

export default function IssuedBooksPage({ overdueOnly = false }) {
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ count: 0, total_pages: 1 });

  const loadIssues = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, page_size: 25 };
      if (search) params.search = search;
      const fn = overdueOnly ? libraryApi.getOverdueBooks : libraryApi.getIssuedBooks;
      const res = await fn(params);
      const d = res.data;
      setIssues(Array.isArray(d) ? d : d.results || []);
      setPagination({ count: d.count || 0, total_pages: d.total_pages || 1 });
    } catch {
      toast.error("Failed to load issued books.");
    } finally {
      setLoading(false);
    }
  }, [search, page, overdueOnly]);

  useEffect(() => { loadIssues(); }, [loadIssues]);

  const title = overdueOnly ? "Overdue Books" : "All Issued Books";

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      <Sidebar role="LIBRARIAN" isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} customNav={LIBRARIAN_NAV} />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/95 sm:px-6">
          <button onClick={() => setSidebarOpen(true)} className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden">
            <Menu size={18} />
          </button>
          <div className="flex items-center gap-2">
            {overdueOnly ? (
              <AlertTriangle size={18} className="text-rose-500" />
            ) : (
              <BookMarked size={18} className="text-emerald-500" />
            )}
            <h1 className="text-base font-bold text-slate-900 dark:text-white">{title}</h1>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-4">
          {overdueOnly && (
            <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/30 p-4 flex items-start gap-3">
              <AlertTriangle size={18} className="text-rose-600 dark:text-rose-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-bold text-rose-900 dark:text-rose-200">Overdue Books Alert</p>
                <p className="text-xs text-rose-700 dark:text-rose-300 mt-0.5">
                  These books are past their due date and fines are accumulating. Contact students to arrange return.
                </p>
              </div>
            </div>
          )}

          <Card noPadding>
            <div className="p-4 border-b border-slate-100 dark:border-slate-800/60">
              <form onSubmit={(e) => { e.preventDefault(); setSearch(searchInput); setPage(1); }} className="flex gap-2">
                <div className="relative flex-1">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search by student name, admission, book title..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-4 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                <button type="submit" className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500">Search</button>
              </form>
            </div>

            {loading ? (
              <div className="p-6"><LoadingSpinner text="Loading..." /></div>
            ) : issues.length === 0 ? (
              <div className="p-6"><EmptyState icon={BookMarked} title={overdueOnly ? "No overdue books" : "No issued books"} description="All clear!" /></div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800/60">
                      {["Book", "Student", "Issue Date", "Due Date", ...(overdueOnly ? ["Fine"] : []), "Status"].map((h) => (
                        <th key={h} className="py-3 px-4 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {issues.map((issue) => (
                      <IssueRow key={issue.id} issue={issue} showFine={overdueOnly} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {pagination.total_pages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800/60 p-4">
                <p className="text-xs text-slate-500">{pagination.count} total records</p>
                <div className="flex items-center gap-2">
                  <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} className="flex size-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800">
                    <ChevronLeft size={14} />
                  </button>
                  <span className="text-xs font-semibold">{page}/{pagination.total_pages}</span>
                  <button onClick={() => setPage((p) => Math.min(pagination.total_pages, p + 1))} disabled={page === pagination.total_pages} className="flex size-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800">
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </Card>
        </main>
      </div>
    </div>
  );
}
