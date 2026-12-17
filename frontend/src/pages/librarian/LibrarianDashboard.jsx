import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useLenisGsap } from "../../effect/useLenisGsap";
import {
  BookOpen,
  BookMarked,
  AlertTriangle,
  RefreshCw,
  Menu,
  LayoutDashboard,
  Library,
  CalendarDays,
  ClipboardList,
  Settings,
  Plus,
  ArrowRight,
  Users,
  DollarSign,
  TrendingDown,
  CalendarCheck2,
  BookX,
  LogOut,
  Bell,
} from "lucide-react";
import { toast } from "sonner";
import Sidebar from "../../components/Sidebar";
import StatCard from "../../components/StatCard";
import { Card, LoadingSpinner, EmptyState, SectionDivider } from "../../components/UIComponents";
import libraryApi from "../../services/libraryApi";
import api from "../../services/api";
import {
  fetchNotices,
  getUnreadNoticeCount,
  subscribeNoticesRead,
} from "../../services/noticesApi";
import DashboardFooter from "../../components/DashboardFooter";

// Librarian navigation items
const LIBRARIAN_NAV = [
  { label: "Dashboard", to: "/librarian/dashboard", icon: LayoutDashboard },
  { label: "Book Catalog", to: "/librarian/books", icon: BookOpen },
  { label: "Issue Book", to: "/librarian/issue", icon: BookMarked },
  { label: "Issued Books", to: "/librarian/issued-books", icon: ClipboardList },
  { label: "Overdue Books", to: "/librarian/overdue", icon: AlertTriangle },
  { label: "Reservations", to: "/librarian/reservations", icon: CalendarDays },
  { label: "Timetable", to: "/librarian/timetable", icon: CalendarDays },
  { label: "Library Policy", to: "/librarian/policy", icon: Settings },
];

function formatDate(d) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-IN", {
    day: "2-digit", month: "short", year: "numeric",
  });
}

function IssuedBookRow({ issue }) {
  const isOverdue = issue.is_overdue;
  return (
    <div className={`flex items-center justify-between gap-3 rounded-xl p-3 transition-colors ${
      isOverdue
        ? "bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200/80 dark:border-rose-800/30"
        : "bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800/60"
    }`}>
      <div className="flex items-center gap-3 min-w-0">
        <div className={`flex size-9 shrink-0 items-center justify-center rounded-xl font-bold text-sm ${
          isOverdue
            ? "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300"
            : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
        }`}>
          {(issue.book_title || "B").charAt(0)}
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
            {issue.book_title}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {issue.student_name} • {issue.student_admission}
          </p>
        </div>
      </div>
      <div className="shrink-0 text-right">
        <p className={`text-[11px] font-semibold ${isOverdue ? "text-rose-600 dark:text-rose-400" : "text-slate-600 dark:text-slate-300"}`}>
          Due: {formatDate(issue.due_date)}
        </p>
        {isOverdue && (
          <p className="text-[10px] text-rose-500 font-bold">⚠ OVERDUE</p>
        )}
        {issue.current_fine > 0 && (
          <p className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">₹{issue.current_fine}</p>
        )}
      </div>
    </div>
  );
}

export default function LibrarianDashboard() {
  const [dash, setDash] = useState(null);
  const [reports, setReports] = useState(null);
  const [timetable, setTimetable] = useState([]);
  const [notices, setNotices] = useState([]);
  const [, setNoticeReadTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const pageRef = useRef(null);

  useEffect(() => subscribeNoticesRead(() => setNoticeReadTick((t) => t + 1)), []);

  useLenisGsap(pageRef, [loading, Boolean(dash), Boolean(reports)]);

  const username =
    localStorage.getItem("username") ||
    sessionStorage.getItem("username") ||
    "Librarian";

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [dashRes, repRes, ttRes, noticeRes] = await Promise.allSettled([
        libraryApi.getDashboard(),
        libraryApi.getReports(),
        api.get("/users/timetable/"),
        fetchNotices("/users/notices/"),
      ]);
      if (dashRes.status === "fulfilled") setDash(dashRes.value.data);
      if (repRes.status === "fulfilled") setReports(repRes.value.data);
      if (ttRes.status === "fulfilled") {
        const d = ttRes.value.data;
        setTimetable(Array.isArray(d) ? d : d?.results || []);
      }
      if (noticeRes.status === "fulfilled") {
        const nd = noticeRes.value.data;
        setNotices(Array.isArray(nd) ? nd : nd?.results || []);
      }
    } catch {
      toast.error("Failed to load library dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  return (
    <div ref={pageRef} className="flex min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
      <Sidebar
        role="LIBRARIAN"
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        customNav={LIBRARIAN_NAV}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/95 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
            >
              <Menu size={20} />
            </button>
            <div className="flex items-center gap-2.5">
              <div className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-green-600 text-white shadow-md shadow-emerald-500/25">
                <Library size={18} />
              </div>
              <div>
                <h1 className="text-base font-bold text-slate-900 dark:text-white">Library Control Center</h1>
                <p className="hidden text-[11px] text-slate-500 dark:text-slate-400 sm:block">Drishya Library Management</p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {(() => {
              const unreadNoticesCount = getUnreadNoticeCount(notices);
              return (
                <Link
                  to="/notifications"
                  className="relative flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 transition-colors"
                  title={unreadNoticesCount > 0 ? `${unreadNoticesCount} unread notices` : "Notices"}
                >
                  <Bell size={16} />
                  {unreadNoticesCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
                      {unreadNoticesCount}
                    </span>
                  )}
                </Link>
              );
            })()}
            <Link
              to="/librarian/issue"
              className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-500 transition-all"
            >
              <Plus size={14} />
              <span className="hidden sm:inline">Issue Book</span>
            </Link>
            <button
              onClick={loadData}
              disabled={loading}
              className="flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 disabled:opacity-50 transition-colors"
              title="Refresh"
            >
              <RefreshCw size={15} className={loading ? "animate-spin text-emerald-500" : ""} />
            </button>
            <Link
              to="/logout"
              title="Logout"
              className="flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors"
            >
              <LogOut size={14} />
              <span className="hidden sm:inline">Logout</span>
            </Link>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 space-y-6 p-4 sm:p-6 max-w-7xl w-full mx-auto">

          {/* Hero Banner with GSAP Scroll-Triggered Fade Out & Parallax */}
          <div className="gsap-fade-out relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl border border-emerald-900/40">
            <div className="absolute inset-0 pointer-events-none">
              <div data-speed="-30" className="gsap-parallax absolute right-0 top-0 -mt-8 -mr-8 size-64 rounded-full bg-emerald-500/15 blur-3xl animate-pulse-glow" />
              <div data-speed="25" className="gsap-parallax absolute left-1/3 bottom-0 -mb-8 size-52 rounded-full bg-green-500/15 blur-3xl animate-orb-2" />
            </div>
            <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div>
                <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-emerald-500/20 px-3 py-0.5 text-xs font-semibold text-emerald-300 border border-emerald-500/30">
                  <Library size={12} />
                  Drishya Library Portal
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold flex flex-wrap items-center gap-2">
                  <span>Welcome, {username}</span>
                  <span className="inline-flex items-center text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    Librarian
                  </span>
                </h2>
                <p className="mt-1 text-sm text-emerald-100/80">
                  Manage books, issue & returns, track overdue and fine policies.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to="/librarian/books" className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-md hover:bg-emerald-500 transition-all hover:scale-[1.02]">
                  <BookOpen size={14} /> Book Catalog
                </Link>
                <Link to="/librarian/issue" className="flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/20 transition-all">
                  <BookMarked size={14} /> Issue Book
                </Link>
              </div>
            </div>
          </div>

          <SectionDivider />

          {loading ? (
            <LoadingSpinner text="Loading library statistics..." />
          ) : (
            <>
              {/* KPI Stats - Staggered Reveal */}
              <section className="gsap-stagger-group grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                <StatCard
                  className="gsap-stagger-item"
                  title="Total Books"
                  value={dash?.total_books ?? "—"}
                  icon={BookOpen}
                  colorScheme="emerald"
                  subtitle="Active titles"
                />
                <StatCard
                  className="gsap-stagger-item"
                  title="Total Copies"
                  value={dash?.total_copies ?? "—"}
                  icon={Library}
                  colorScheme="indigo"
                  subtitle="Physical copies"
                />
                <StatCard
                  className="gsap-stagger-item"
                  title="Available"
                  value={dash?.available_copies ?? "—"}
                  icon={CalendarCheck2}
                  colorScheme="emerald"
                  subtitle="Ready to issue"
                />
                <StatCard
                  className="gsap-stagger-item"
                  title="Currently Issued"
                  value={dash?.issued_count ?? "—"}
                  icon={BookMarked}
                  colorScheme="orange"
                  subtitle="Checked out"
                />
                <StatCard
                  className="gsap-stagger-item"
                  title="Overdue"
                  value={dash?.overdue_count ?? "—"}
                  icon={AlertTriangle}
                  colorScheme="rose"
                  subtitle="Past due date"
                />
                <StatCard
                  className="gsap-stagger-item"
                  title="Outstanding Fines"
                  value={dash?.total_outstanding_fines ? `₹${Number(dash.total_outstanding_fines).toFixed(0)}` : "₹0"}
                  icon={DollarSign}
                  colorScheme="amber"
                  subtitle="Fines accrued"
                />
              </section>

              <SectionDivider />

              {/* Quick Actions + Recent Issues */}
              <div className="gsap-parallax-reveal grid gap-4 lg:grid-cols-3" data-offset="32">
                {/* Quick Actions */}
                <Card className="lg:col-span-1">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                    <TrendingDown size={16} className="text-emerald-500" />
                    Quick Actions
                  </h3>
                  <div className="gsap-stagger-group space-y-2">
                    {[
                      { label: "Issue a Book", to: "/librarian/issue", icon: BookMarked, color: "emerald" },
                      { label: "Process Return", to: "/librarian/issued-books", icon: BookX, color: "orange" },
                      { label: "Add New Book", to: "/librarian/books", icon: Plus, color: "indigo" },
                      { label: "View Overdue", to: "/librarian/overdue", icon: AlertTriangle, color: "rose" },
                      { label: "Reservations", to: "/librarian/reservations", icon: CalendarDays, color: "violet" },
                      { label: "Library Policy", to: "/librarian/policy", icon: Settings, color: "amber" },
                    ].map(({ label, to, icon: Icon, color }) => (
                      <Link
                        key={to}
                        to={to}
                        className={`gsap-stagger-item flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition-all bg-${color}-50/50 dark:bg-${color}-950/20 border border-${color}-100 dark:border-${color}-900/30 text-${color}-700 dark:text-${color}-300 hover:bg-${color}-100/70 dark:hover:bg-${color}-950/40`}
                      >
                        <div className="flex items-center gap-2">
                          <Icon size={14} />
                          {label}
                        </div>
                        <ArrowRight size={12} />
                      </Link>
                    ))}
                  </div>
                </Card>

                {/* Recent Issues */}
                <Card className="lg:col-span-2" noPadding>
                  <div className="p-5 border-b border-slate-100 dark:border-slate-800/60">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <ClipboardList size={16} className="text-emerald-500" />
                        Recent Issues
                      </h3>
                      <Link to="/librarian/issued-books" className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold hover:underline flex items-center gap-1">
                        View all <ArrowRight size={12} />
                      </Link>
                    </div>
                  </div>
                  <div className="p-4 space-y-2">
                    {!dash?.recent_issues?.length ? (
                      <EmptyState
                        icon={BookOpen}
                        title="No books issued"
                        description="No books are currently checked out."
                      />
                    ) : (
                      dash.recent_issues.map((issue) => (
                        <IssuedBookRow key={issue.id} issue={issue} />
                      ))
                    )}
                  </div>
                </Card>
              </div>

              <SectionDivider />

              {/* Reports Summary */}
              {reports && (
                <div className="gsap-reveal">
                <Card>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                    <TrendingDown size={16} className="text-orange-500" />
                    Library Reports Summary
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {[
                      { label: "Total Issued (All Time)", value: reports.issued_count + reports.returned_count, color: "text-indigo-600 dark:text-indigo-400" },
                      { label: "Returned", value: reports.returned_count, color: "text-emerald-600 dark:text-emerald-400" },
                      { label: "Lost Books", value: reports.lost_count, color: "text-rose-600 dark:text-rose-400" },
                      { label: "Fines Collected", value: `₹${Number(reports.fines_collected || 0).toFixed(0)}`, color: "text-amber-600 dark:text-amber-400" },
                    ].map(({ label, value, color }) => (
                      <div key={label} className="rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800/60 p-4">
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">{label}</p>
                        <p className={`text-2xl font-bold mt-1 ${color}`}>{value}</p>
                      </div>
                    ))}
                  </div>

                  {reports.top_borrowed_books?.length > 0 && (
                    <div className="mt-5">
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-3">Top Borrowed Books</p>
                      <div className="space-y-2">
                        {reports.top_borrowed_books.map((b, i) => (
                          <div key={b.book__id} className="flex items-center justify-between gap-3 text-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="flex size-6 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 font-bold text-[11px]">
                                {i + 1}
                              </span>
                              <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                                {b.book__title}
                              </span>
                            </div>
                            <span className="shrink-0 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-100 dark:border-emerald-900/40">
                              {b.borrow_count}×
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </Card>
                </div>
              )}
            </>
          )}
        </main>
        <DashboardFooter role="LIBRARIAN" />
      </div>
    </div>
  );
}
