import { useCallback, useEffect, useState } from "react";
import {
  Menu,
  Library,
  BookOpen,
  BookMarked,
  AlertTriangle,
  DollarSign,
  TrendingUp,
  Download,
  CalendarCheck2,
  CalendarDays,
  BookmarkCheck,
  Layers,
  Printer,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import Sidebar from "../../components/Sidebar";
import StatCard from "../../components/StatCard";
import LibraryEntranceTransition from "../../components/LibraryEntranceTransition";
import { Card, LoadingSpinner, EmptyState } from "../../components/UIComponents";
import libraryApi from "../../services/libraryApi";

export default function ManagementLibraryPage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showEntrance, setShowEntrance] = useState(() => {
    const seen = sessionStorage.getItem("mgmt_library_entrance_seen");
    return !seen;
  });

  const handleEntranceComplete = useCallback(() => {
    sessionStorage.setItem("mgmt_library_entrance_seen", "true");
    setShowEntrance(false);
  }, []);

  const [isScrolled, setIsScrolled] = useState(false);
  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 8);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const [loading, setLoading] = useState(true);
  const [dashboard, setDashboard] = useState(null);
  const [reports, setReports] = useState(null);

  const fetchStats = useCallback(async () => {
    setLoading(true);
    try {
      const [dashRes, repRes] = await Promise.all([
        libraryApi.getDashboard().catch(() => ({ data: {} })),
        libraryApi.getReports().catch(() => ({ data: {} })),
      ]);
      setDashboard(dashRes.data || {});
      setReports(repRes.data || {});
    } catch {
      toast.error("Failed to load library management statistics");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const handlePrint = () => {
    window.print();
  };

  const formatDate = (d) => {
    if (!d) return "—";
    return new Date(d).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  return (
    <>
      {showEntrance && (
        <LibraryEntranceTransition
          onComplete={handleEntranceComplete}
          title="Management Library Intelligence & Overview"
        />
      )}

      <div className="flex min-h-screen bg-slate-100 text-slate-800 dark:bg-slate-950 dark:text-slate-100">
        <Sidebar role="MANAGEMENT" isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <div className="flex flex-1 flex-col min-w-0">
          {/* Header */}
          <header
            className={`sticky top-0 z-40 flex h-16 items-center justify-between px-4 sm:px-6 navbar-glass transition-all duration-300 ${
              isScrolled ? "is-scrolled" : ""
            }`}
          >
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
                aria-label="Open sidebar"
              >
                <Menu size={20} />
              </button>
              <div className="flex items-center gap-2.5">
                <div className="flex size-9 items-center justify-center rounded-xl bg-orange-500/10 text-orange-500 dark:bg-orange-500/20">
                  <Library size={18} />
                </div>
                <div>
                  <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Library Overview & Analytics</span>
                    <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-bold text-emerald-500 border border-emerald-500/20">
                      Audit
                    </span>
                  </h1>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Comprehensive circulation metrics, inventory health, and fine audit
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors shadow-xs"
              >
                <Printer size={14} />
                <span className="hidden sm:inline">Print Report</span>
              </button>
            </div>
          </header>

          {/* Main Content */}
          <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
            {loading ? (
              <div className="py-24 flex justify-center">
                <LoadingSpinner />
              </div>
            ) : (
              <>
                {/* Top Stat Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <StatCard
                    title="Total Catalog Titles"
                    value={dashboard?.total_books ?? 0}
                    icon={BookOpen}
                    color="emerald"
                    description="Unique publications indexed"
                  />
                  <StatCard
                    title="Physical Volumes"
                    value={dashboard?.total_copies ?? 0}
                    icon={Layers}
                    color="sky"
                    description={`${dashboard?.available_copies ?? 0} available on shelf`}
                  />
                  <StatCard
                    title="Currently Issued"
                    value={dashboard?.issued_count ?? 0}
                    icon={BookMarked}
                    color="amber"
                    description={`${dashboard?.overdue_count ?? 0} overdue loans`}
                  />
                  <StatCard
                    title="Fines Collected"
                    value={`₹${reports?.fines_collected ?? dashboard?.fines_collected ?? "0.00"}`}
                    icon={DollarSign}
                    color="rose"
                    description={`${dashboard?.pending_reservations ?? 0} pending reservations`}
                  />
                </div>

                {/* Circulation Summary & Top Borrowed */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Top Borrowed Titles */}
                  <div className="lg:col-span-7">
                    <Card className="p-5 border border-slate-200 dark:border-slate-800 h-full">
                      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
                        <div className="flex items-center gap-2">
                          <TrendingUp size={16} className="text-emerald-500" />
                          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                            Most Borrowed Publications
                          </h2>
                        </div>
                        <span className="text-xs text-slate-500">Historical Circulation</span>
                      </div>

                      {reports?.top_borrowed_books?.length > 0 ? (
                        <div className="space-y-3">
                          {reports.top_borrowed_books.map((b, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-900/60 p-3 text-xs"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 font-bold text-emerald-500 text-[11px]">
                                  #{idx + 1}
                                </span>
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-900 dark:text-white truncate">
                                    {b.title}
                                  </p>
                                  <p className="text-[11px] text-slate-500 truncate">
                                    {b.author || "Unknown"}
                                  </p>
                                </div>
                              </div>
                              <span className="shrink-0 font-bold text-emerald-600 dark:text-emerald-400">
                                {b.borrow_count} Loans
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="py-10 text-center text-xs text-slate-500">
                          No circulation data collected yet.
                        </div>
                      )}
                    </Card>
                  </div>

                  {/* Operational Health Highlights */}
                  <div className="lg:col-span-5">
                    <Card className="p-5 border border-slate-200 dark:border-slate-800 h-full flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
                          <CalendarCheck2 size={16} className="text-amber-500" />
                          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                            Operational Health
                          </h2>
                        </div>

                        <div className="space-y-3 text-xs">
                          <div className="flex justify-between items-center py-2 border-b border-slate-100 dark:border-slate-800/80">
                            <span className="text-slate-600 dark:text-slate-400">Inventory Utilization</span>
                            <span className="font-bold text-slate-900 dark:text-white">
                              {dashboard?.total_copies
                                ? `${Math.round(
                                    ((dashboard.issued_count || 0) / dashboard.total_copies) * 100
                                  )}%`
                                : "0%"}
                            </span>
                          </div>

                          <div className="flex justify-between items-center py-2 border-b border-slate-100 dark:border-slate-800/80">
                            <span className="text-slate-600 dark:text-slate-400">Overdue Risk Rate</span>
                            <span className={`font-bold ${dashboard?.overdue_count > 0 ? "text-rose-500" : "text-emerald-500"}`}>
                              {dashboard?.issued_count
                                ? `${Math.round(
                                    ((dashboard.overdue_count || 0) / dashboard.issued_count) * 100
                                  )}%`
                                : "0%"}
                            </span>
                          </div>

                          <div className="flex justify-between items-center py-2 border-b border-slate-100 dark:border-slate-800/80">
                            <span className="text-slate-600 dark:text-slate-400">Returned Volumes</span>
                            <span className="font-bold text-emerald-500">
                              {reports?.returned_count ?? 0}
                            </span>
                          </div>

                          <div className="flex justify-between items-center py-2">
                            <span className="text-slate-600 dark:text-slate-400">Reported Lost Copies</span>
                            <span className="font-bold text-rose-500">
                              {reports?.lost_count ?? 0}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="mt-6 rounded-xl bg-amber-500/10 border border-amber-500/20 p-3 text-xs text-amber-700 dark:text-amber-400">
                        <p className="font-bold">Staff Oversight Note</p>
                        <p className="mt-1 text-[11px]">
                          Borrowing policies and fee regulations can be modified by the head librarian under Library Policy settings.
                        </p>
                      </div>
                    </Card>
                  </div>
                </div>

                {/* Overdue Watchlist */}
                {dashboard?.overdue_books?.length > 0 && (
                  <Card className="overflow-hidden p-0 border border-slate-200 dark:border-slate-800">
                    <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <AlertTriangle size={16} className="text-rose-500" />
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                          Immediate Overdue Attention Watchlist
                        </h2>
                      </div>
                      <span className="rounded-md bg-rose-500/10 px-2 py-0.5 text-xs font-bold text-rose-500 border border-rose-500/20">
                        {dashboard.overdue_books.length} flagged
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-900 text-slate-500 font-bold uppercase tracking-wider">
                          <tr>
                            <th className="px-4 py-3">Book</th>
                            <th className="px-4 py-3">Student</th>
                            <th className="px-4 py-3">Due Date</th>
                            <th className="px-4 py-3">Fine Accrued</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {dashboard.overdue_books.map((issue) => (
                            <tr key={issue.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/40">
                              <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                                {issue.book_title}
                              </td>
                              <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                                {issue.student_name} ({issue.student_admission})
                              </td>
                              <td className="px-4 py-3 text-rose-600 font-medium">
                                {formatDate(issue.due_date)}
                              </td>
                              <td className="px-4 py-3 font-bold text-rose-600">
                                ₹{issue.fine_amount || "0.00"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                )}
              </>
            )}
          </main>
        </div>
      </div>
    </>
  );
}
