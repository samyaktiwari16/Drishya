import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bell,
  CalendarDays,
  Search,
  RefreshCw,
  AlertCircle,
  Megaphone,
  Clock,
  X,
  ArrowLeft,
  Menu,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Sparkles,
} from "lucide-react";
import {
  fetchNotices,
  getLocalReadNoticeIds,
  markNoticesAsRead,
} from "../../services/noticesApi";
import ThemeToggle from "../../components/ThemeToggle";
import Sidebar from "../../components/Sidebar";

const NOTICE_ENDPOINT = "/users/notices/";

function getItems(response) {
  const data = response?.data;
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.data)) return data.data;
  return [];
}

function getNoticeContent(notice) {
  return (
    notice.content ||
    notice.message ||
    notice.description ||
    notice.body ||
    "No additional details available."
  );
}

function formatDate(date) {
  if (!date) return "Date unavailable";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "Date unavailable";
  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function NoticePage() {
  const userRole = (
    localStorage.getItem("role") ||
    sessionStorage.getItem("role") ||
    ""
  ).toUpperCase();
  const isLoggedIn = Boolean(
    localStorage.getItem("access") || sessionStorage.getItem("access")
  );
  const dashboardUrl =
    userRole === "STUDENT"
      ? "/student/dashboard"
      : userRole === "TEACHER"
      ? "/teacher/dashboard"
      : userRole === "PRINCIPAL"
      ? "/principal/dashboard"
      : userRole === "LIBRARIAN"
      ? "/librarian/dashboard"
      : "/management/dashboard";

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notices, setNotices] = useState([]);
  const [newlyReadIds, setNewlyReadIds] = useState(() => new Set());
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL");
  const [selectedNotice, setSelectedNotice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Zoom In / Zoom Out controls & Scroll FadeOut
  const [zoomLevel, setZoomLevel] = useState(1); // 0.9, 1, 1.1
  const [scrollY, setScrollY] = useState(0);

  useEffect(() => {
    const handleScroll = () => {
      const currentY = window.scrollY || document.documentElement.scrollTop || 0;
      setScrollY(currentY);
    };
    window.addEventListener("scroll", handleScroll, { passive: true, capture: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll, { capture: true });
  }, []);

  const heroFadeOpacity = Math.max(0.2, 1 - scrollY / 280);

  const loadNotices = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetchNotices(NOTICE_ENDPOINT);
      const items = getItems(response);
      const localRead = getLocalReadNoticeIds();
      const unreadItems = items.filter(
        (n) => !n.is_read && !localRead.has(Number(n.id))
      );

      if (unreadItems.length > 0) {
        setNewlyReadIds(new Set(unreadItems.map((n) => Number(n.id))));
      }

      setNotices(items.map((n) => ({ ...n, is_read: true })));

      if (items.length > 0 && isLoggedIn) {
        markNoticesAsRead(
          items.map((n) => n.id),
          { markAll: true }
        );
      }
    } catch (err) {
      console.error("Failed to load notices:", err);
      setError(
        err.response?.status === 429
          ? "Too many requests right now. Please wait a moment and try again."
          : "Unable to load notices. Please check your API endpoint and permissions."
      );
    } finally {
      setLoading(false);
    }
  }, [isLoggedIn]);

  useEffect(() => {
    loadNotices();
  }, [loadNotices]);

  const filteredNotices = useMemo(() => {
    const query = search.trim().toLowerCase();

    return notices.filter((notice) => {
      const title = notice.title || notice.subject || "";
      const content = getNoticeContent(notice);
      const noticeCategory =
        notice.category || notice.notice_type || "GENERAL";

      const matchesSearch =
        !query ||
        `${title} ${content} ${noticeCategory}`
          .toLowerCase()
          .includes(query);

      const matchesCategory =
        category === "ALL" ||
        noticeCategory.toUpperCase() === category;

      return matchesSearch && matchesCategory;
    });
  }, [notices, search, category]);

  const handleZoomIn = () => {
    setZoomLevel((prev) => Math.min(1.15, +(prev + 0.08).toFixed(2)));
  };

  const handleZoomOut = () => {
    setZoomLevel((prev) => Math.max(0.85, +(prev - 0.08).toFixed(2)));
  };

  const handleResetZoom = () => {
    setZoomLevel(1);
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 transition-colors">
      {isLoggedIn && (
        <Sidebar
          role={userRole || "STUDENT"}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />
      )}

      <div className={`${isLoggedIn ? "flex-1 min-w-0" : "w-full"} flex flex-col min-h-screen`}>
        {/* Sticky Header with FadeOut on Scroll */}
        <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 py-4 sm:px-8">
          <div className="mx-auto max-w-7xl flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              {isLoggedIn && (
                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
                  aria-label="Open sidebar"
                >
                  <Menu size={20} />
                </button>
              )}

              {isLoggedIn ? (
                <Link
                  to={dashboardUrl}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  <ArrowLeft size={16} />
                  <span className="hidden sm:inline">My Dashboard</span>
                </Link>
              ) : (
                <Link
                  to="/"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  <ArrowLeft size={16} />
                  <span className="hidden sm:inline">Portal Login</span>
                </Link>
              )}

              <div>
                <div className="mb-0.5 flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                  <Megaphone size={14} />
                  Official Announcements
                </div>

                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Notice & Circulars Hub
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {/* Zoom Controls Pill for Notice Page */}
              <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 shadow-xs">
                <button
                  type="button"
                  onClick={handleZoomOut}
                  title="Zoom Out Notices"
                  aria-label="Zoom Out"
                  className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  <ZoomOut size={15} />
                </button>
                <button
                  type="button"
                  onClick={handleResetZoom}
                  title="Reset Zoom"
                  className="px-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300"
                >
                  {Math.round(zoomLevel * 100)}%
                </button>
                <button
                  type="button"
                  onClick={handleZoomIn}
                  title="Zoom In Notices"
                  aria-label="Zoom In"
                  className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  <ZoomIn size={15} />
                </button>
              </div>

              <ThemeToggle compact />

              <Link
                to="/timetable"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
              >
                <CalendarDays size={15} className="text-emerald-600 dark:text-emerald-400" />
                <span>Timetable</span>
              </Link>

              {["MANAGEMENT", "PRINCIPAL"].includes(userRole) && (
                <Link
                  to="/management/create-notice"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-500 transition-colors"
                >
                  <Megaphone size={14} />
                  <span>Post Notice</span>
                </Link>
              )}

              <button
                type="button"
                onClick={loadNotices}
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors"
              >
                <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto w-full">
          {/* Summary Cards with Scroll FadeOut */}
          <section
            style={{ opacity: heroFadeOpacity, transition: "opacity 0.15s ease-out" }}
            className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          >
            <div className="flex items-center gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs transition-all hover:scale-[1.01]">
              <div className="flex size-12 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200/50 dark:border-indigo-800/50">
                <Bell size={22} />
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Total Announcements</p>
                <p className="text-2xl font-black text-slate-900 dark:text-white">
                  {loading ? "—" : notices.length}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs transition-all hover:scale-[1.01]">
              <div className="flex size-12 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200/50 dark:border-emerald-800/50">
                <CalendarDays size={22} />
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Matching In View</p>
                <p className="text-2xl font-black text-slate-900 dark:text-white">
                  {loading ? "—" : filteredNotices.length}
                </p>
              </div>
            </div>
          </section>

          {/* Search and Filters */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
            <div className="flex flex-col gap-3 md:flex-row">
              <div className="relative min-w-0 flex-1">
                <Search
                  size={17}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search notices by keyword, author, or circular title..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 py-2.5 pl-10 pr-4 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
            </div>
          </section>

          {/* Error Message */}
          {error && (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 p-4 text-xs sm:text-sm text-red-700 dark:text-red-300 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle size={18} className="mt-0.5 shrink-0" />
                <p>{error}</p>
              </div>

              <button
                type="button"
                onClick={loadNotices}
                className="self-start font-bold underline sm:self-auto hover:text-red-900 dark:hover:text-red-200"
              >
                Try again
              </button>
            </div>
          )}

          {/* Notice Cards Grid with Zoom In / Zoom Out and Hover Zoom */}
          <section>
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white sm:text-lg flex items-center gap-2">
                <span>Official Announcements</span>
                <span className="text-xs font-normal text-slate-400">
                  (Zoom scale: {Math.round(zoomLevel * 100)}%)
                </span>
              </h2>
              <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                {filteredNotices.length} notices
              </span>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {[1, 2, 3, 4].map((item) => (
                  <div
                    key={item}
                    className="animate-pulse rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
                  >
                    <div className="h-5 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="h-3 w-full rounded bg-slate-100 dark:bg-slate-800" />
                    <div className="h-3 w-4/5 rounded bg-slate-100 dark:bg-slate-800" />
                  </div>
                ))}
              </div>
            ) : !error && filteredNotices.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-14 text-center">
                <Bell size={34} className="mx-auto mb-3 text-slate-300 dark:text-slate-600" />
                <h3 className="font-bold text-slate-700 dark:text-slate-300">
                  No notices found
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Try another keyword or select a different category filter above.
                </p>
              </div>
            ) : !error ? (
              <AnimatePresence mode="popLayout">
                <motion.div
                  layout
                  className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2"
                >
                  {filteredNotices.map((notice, index) => {
                    const title = notice.title || notice.subject || "Untitled Notice";
                    const content = getNoticeContent(notice);
                    const noticeCategory =
                      notice.category || notice.notice_type || "GENERAL";

                    const date =
                      notice.created_at ||
                      notice.published_at ||
                      notice.date;

                    const urgent =
                      notice.is_urgent ||
                      noticeCategory.toUpperCase() === "URGENT";

                    return (
                      <motion.article
                        key={notice.id ?? index}
                        layout
                        initial={{ opacity: 0, scale: 0.88, y: 15 }}
                        animate={{ opacity: 1, scale: zoomLevel, y: 0 }}
                        exit={{ opacity: 0, scale: 0.88, y: -15 }}
                        whileHover={{ scale: zoomLevel * 1.025, transition: { duration: 0.18 } }}
                        transition={{ duration: 0.28 }}
                        className="flex min-w-0 flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs transition-colors hover:border-emerald-300 dark:hover:border-emerald-700 sm:p-6"
                      >
                        <div className="mb-4 flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-start gap-3">
                            <div className="shrink-0 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200/50 dark:border-emerald-800/50 p-2.5">
                              <Megaphone size={19} />
                            </div>

                            <div className="min-w-0">
                              <h3 className="break-words text-sm sm:text-base font-bold leading-snug text-slate-900 dark:text-white">
                                {title}
                              </h3>
                              <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400 dark:text-slate-500">
                                <Clock size={12} />
                                {formatDate(date)}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {newlyReadIds.has(Number(notice.id)) && (
                              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">
                                New
                              </span>
                            )}
                            <span
                              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                                urgent
                                  ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800"
                                  : "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                              }`}
                            >
                              {urgent ? "Urgent" : noticeCategory}
                            </span>
                          </div>
                        </div>

                        <p className="mb-5 whitespace-pre-wrap break-words text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300 [overflow-wrap:anywhere]">
                          {content.length > 220
                            ? `${content.slice(0, 220)}...`
                            : content}
                        </p>

                        <div className="mt-auto flex flex-col gap-3 border-t border-slate-100 dark:border-slate-800/80 pt-4 sm:flex-row sm:items-center sm:justify-between">
                          <p className="text-[11px] text-slate-400 dark:text-slate-500 font-medium truncate">
                            By: {notice.created_by_name || notice.author_name || "School Administration"}
                          </p>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedNotice(notice);
                              if (isLoggedIn && notice.id != null) {
                                markNoticesAsRead([notice.id]);
                              }
                            }}
                            className="w-full rounded-xl bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 dark:bg-slate-800 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-300 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 transition-colors sm:w-auto flex items-center justify-center gap-1.5"
                          >
                            <ZoomIn size={14} />
                            <span>Read full notice</span>
                          </button>
                        </div>
                      </motion.article>
                    );
                  })}
                </motion.div>
              </AnimatePresence>
            ) : null}
          </section>
        </main>
      </div>

      {/* Full notice modal with Zoom In & Zoom Out Animations */}
      <AnimatePresence>
        {selectedNotice && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
            onClick={() => setSelectedNotice(null)}
          >
            <motion.section
              role="dialog"
              aria-modal="true"
              aria-labelledby="notice-modal-title"
              initial={{ opacity: 0, scale: 0.78, y: 25 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.78, y: 25 }}
              transition={{ type: "spring", damping: 25, stiffness: 320 }}
              className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-2xl"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="mb-5 flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="min-w-0">
                  <span className="mb-1.5 inline-block text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    School Announcement
                  </span>
                  <h2
                    id="notice-modal-title"
                    className="break-words text-lg sm:text-xl font-bold text-slate-900 dark:text-white"
                  >
                    {selectedNotice.title ||
                      selectedNotice.subject ||
                      "Untitled Notice"}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedNotice(null)}
                  aria-label="Close notice"
                  className="shrink-0 rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X size={20} />
                </button>
              </div>

              <p className="mb-4 flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <CalendarDays size={15} />
                {formatDate(
                  selectedNotice.created_at ||
                    selectedNotice.published_at ||
                    selectedNotice.date
                )}
              </p>

              <div className="whitespace-pre-wrap break-words text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-slate-300 [overflow-wrap:anywhere]">
                {getNoticeContent(selectedNotice)}
              </div>

              <div className="mt-7 pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedNotice(null)}
                  className="rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 px-5 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
                >
                  <ZoomOut size={14} />
                  <span>Close</span>
                </button>
              </div>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
