import { useCallback, useEffect, useState } from "react";
import {
  Menu,
  CalendarDays,
  Library,
  BookMarked,
  AlertTriangle,
  Search,
  ChevronLeft,
  ChevronRight,
  Clock,
  CheckCircle2,
  XCircle,
  Ban,
  User,
  BookOpen,
  Filter,
} from "lucide-react";
import { toast } from "sonner";
import { confirmWithToast } from "../../services/confirmToast";
import Sidebar from "../../components/Sidebar";
import Dropdown from "../../components/Dropdown";
import { Card, LoadingSpinner, EmptyState } from "../../components/UIComponents";
import libraryApi from "../../services/libraryApi";

const STATUS_TABS = [
  { value: "", label: "All Reservations" },
  { value: "PENDING", label: "Pending" },
  { value: "FULFILLED", label: "Fulfilled" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "EXPIRED", label: "Expired" },
];

function formatDate(d) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function StatusBadge({ status }) {
  const meta = {
    PENDING: {
      label: "Pending",
      className: "bg-amber-500/10 text-amber-500 border-amber-500/20",
      icon: Clock,
    },
    FULFILLED: {
      label: "Fulfilled",
      className: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20",
      icon: CheckCircle2,
    },
    CANCELLED: {
      label: "Cancelled",
      className: "bg-slate-500/10 text-slate-400 border-slate-500/20",
      icon: Ban,
    },
    EXPIRED: {
      label: "Expired",
      className: "bg-rose-500/10 text-rose-500 border-rose-500/20",
      icon: XCircle,
    },
  }[status] || {
    label: status,
    className: "bg-slate-500/10 text-slate-400 border-slate-500/20",
    icon: Clock,
  };

  const Icon = meta.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold border ${meta.className}`}
    >
      <Icon size={12} />
      <span>{meta.label}</span>
    </span>
  );
}

export default function ReservationsPage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [reservations, setReservations] = useState([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [cancellingId, setCancellingId] = useState(null);

  const fetchReservations = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page };
      if (statusFilter) params.status = statusFilter;
      const res = await libraryApi.getAllReservations(params);
      const results = res.data?.results || [];
      setReservations(results);
      setTotalPages(res.data?.total_pages || 1);
      setTotalCount(res.data?.count || results.length);
    } catch {
      toast.error("Failed to load reservations");
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    fetchReservations();
  }, [fetchReservations]);

  const handleCancelReservation = (reservationId) => {
    confirmWithToast(
      "Are you sure you want to cancel this reservation?",
      async () => {
        setCancellingId(reservationId);
        try {
          await libraryApi.cancelReservation(reservationId);
          toast.success("Reservation cancelled successfully");
          fetchReservations();
        } catch (err) {
          toast.error(err.response?.data?.detail || "Failed to cancel reservation");
        } finally {
          setCancellingId(null);
        }
      },
      {
        confirmText: "Cancel Reservation",
        description: "The borrower queue spot will be cancelled.",
      }
    );
  };

  // Client-side text filter for book title or student name
  const filteredReservations = reservations.filter((r) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      r.book_title?.toLowerCase().includes(q) ||
      r.student_name?.toLowerCase().includes(q) ||
      r.student_admission?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex min-h-screen bg-slate-100 text-slate-800 dark:bg-slate-950 dark:text-slate-100">
      <Sidebar
        role="LIBRARIAN"
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex flex-1 flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 sm:px-6 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/90">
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
              <div className="flex size-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-500 dark:bg-amber-500/20">
                <CalendarDays size={18} />
              </div>
              <div>
                <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  Book Reservations
                </h1>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Manage student reservation queue and status
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
              <span className="size-2 rounded-full bg-emerald-500" />
              Total: {totalCount}
            </span>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {/* Controls Bar */}
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by book title or student name..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-xs placeholder-slate-400 focus:border-amber-500 focus:outline-hidden dark:border-slate-800 dark:bg-slate-900 dark:text-white"
              />
            </div>

            {/* Advance Status Dropdown */}
            <div className="w-full sm:w-56">
              <Dropdown
                options={STATUS_TABS}
                value={statusFilter}
                onChange={(val) => {
                  setStatusFilter(val);
                  setPage(1);
                }}
                placeholder="Filter by status"
                searchable={false}
              />
            </div>
          </div>

          {/* Reservations Table / Cards */}
          <Card className="overflow-hidden p-0 border border-slate-200 dark:border-slate-800">
            {loading ? (
              <div className="py-20 flex justify-center">
                <LoadingSpinner />
              </div>
            ) : filteredReservations.length === 0 ? (
              <div className="py-16 text-center">
                <EmptyState
                  title="No Reservations Found"
                  description={
                    statusFilter
                      ? `No reservations with status '${statusFilter}'.`
                      : "There are currently no book reservations in the system."
                  }
                  icon={CalendarDays}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Book</th>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Reserved On</th>
                      <th className="px-4 py-3">Expires On</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {filteredReservations.map((item) => (
                      <tr
                        key={item.id}
                        className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40 transition-colors"
                      >
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-800 font-bold dark:bg-emerald-950/60 dark:text-emerald-300">
                              <BookOpen size={15} />
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 dark:text-white truncate">
                                {item.book_title}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {item.book_author || "Unknown Author"}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2">
                            <User size={13} className="text-slate-400 shrink-0" />
                            <div>
                              <p className="font-medium text-slate-800 dark:text-slate-200">
                                {item.student_name}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {item.student_admission}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">
                          {formatDate(item.reservation_date || item.created_at)}
                        </td>
                        <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">
                          {formatDate(item.expiration_date)}
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge status={item.status} />
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          {item.status === "PENDING" && (
                            <button
                              type="button"
                              onClick={() => handleCancelReservation(item.id)}
                              disabled={cancellingId === item.id}
                              className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-100 dark:border-rose-800/40 dark:bg-rose-950/30 dark:text-rose-400 dark:hover:bg-rose-900/50 transition-colors disabled:opacity-50"
                            >
                              {cancellingId === item.id ? "Cancelling..." : "Cancel"}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 dark:border-slate-800">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Page {page} of {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page <= 1}
                    className="flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page >= totalPages}
                    className="flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
                  >
                    <ChevronRight size={16} />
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
