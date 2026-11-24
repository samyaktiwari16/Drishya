import { useCallback, useEffect, useState } from "react";
import {
  Menu,
  BookOpen,
  Library,
  BookMarked,
  Clock,
  History,
  BookmarkCheck,
  AlertTriangle,
  Search,
  CheckCircle2,
  CalendarDays,
  ShieldAlert,
  X,
  FileText,
  DollarSign,
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { confirmWithToast } from "../../services/confirmToast";
import Sidebar from "../../components/Sidebar";
import Dropdown from "../../components/Dropdown";
import LibraryEntranceTransition from "../../components/LibraryEntranceTransition";
import { Card, LoadingSpinner, EmptyState } from "../../components/UIComponents";
import libraryApi from "../../services/libraryApi";

export default function StudentLibraryPage({ isTeacher = false }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showEntrance, setShowEntrance] = useState(() => {
    // Only show entrance transition once per session navigation
    const seen = sessionStorage.getItem("library_entrance_seen");
    return !seen;
  });

  const handleEntranceComplete = useCallback(() => {
    sessionStorage.setItem("library_entrance_seen", "true");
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

  const [activeTab, setActiveTab] = useState("catalog"); // catalog, my_books, history, reservations, policy
  const [loading, setLoading] = useState(false);

  // Catalog State
  const [books, setBooks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedAvailability, setSelectedAvailability] = useState("");
  const [catalogPage, setCatalogPage] = useState(1);
  const [totalCatalogPages, setTotalCatalogPages] = useState(1);

  // Student specific data
  const [myBooks, setMyBooks] = useState([]);
  const [myHistory, setMyHistory] = useState([]);
  const [myReservations, setMyReservations] = useState([]);
  const [policy, setPolicy] = useState(null);

  // Reservation Modal state
  const [reserveModalBook, setReserveModalBook] = useState(null);
  const [reserving, setReserving] = useState(false);

  // Load categories and policy safely
  useEffect(() => {
    libraryApi
      .getCategories()
      .then((res) => {
        const cats = Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data?.categories)
          ? res.data.categories
          : [];
        setCategories(cats);
      })
      .catch(() => {
        setCategories([]);
      });

    libraryApi
      .getPolicy()
      .then((res) => setPolicy(res.data || null))
      .catch(() => {});
  }, []);

  // Fetch Catalog
  const fetchCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page: catalogPage };
      if (search.trim()) params.search = search.trim();
      if (selectedCategory) params.category = selectedCategory;
      if (selectedAvailability) params.available = selectedAvailability;

      const res = await libraryApi.getBooks(params);
      setBooks(res.data?.results || []);
      setTotalCatalogPages(res.data?.total_pages || 1);
    } catch {
      toast.error("Failed to load catalog books");
    } finally {
      setLoading(false);
    }
  }, [catalogPage, search, selectedCategory, selectedAvailability]);

  // Fetch My Issued Books (Students only)
  const fetchMyBooks = useCallback(async () => {
    if (isTeacher) return;
    setLoading(true);
    try {
      const res = await libraryApi.getMyBooks();
      setMyBooks(res.data || []);
    } catch {
      toast.error("Failed to load your issued books");
    } finally {
      setLoading(false);
    }
  }, [isTeacher]);

  // Fetch History (Students only)
  const fetchHistory = useCallback(async () => {
    if (isTeacher) return;
    setLoading(true);
    try {
      const res = await libraryApi.getMyHistory();
      setMyHistory(res.data?.results || res.data || []);
    } catch {
      toast.error("Failed to load borrowing history");
    } finally {
      setLoading(false);
    }
  }, [isTeacher]);

  // Fetch Reservations (Students only)
  const fetchReservations = useCallback(async () => {
    if (isTeacher) return;
    setLoading(true);
    try {
      const res = await libraryApi.getMyReservations();
      setMyReservations(res.data || []);
    } catch {
      toast.error("Failed to load your reservations");
    } finally {
      setLoading(false);
    }
  }, [isTeacher]);

  useEffect(() => {
    if (activeTab === "catalog") fetchCatalog();
    else if (activeTab === "my_books" && !isTeacher) fetchMyBooks();
    else if (activeTab === "history" && !isTeacher) fetchHistory();
    else if (activeTab === "reservations" && !isTeacher) fetchReservations();
  }, [activeTab, isTeacher, fetchCatalog, fetchMyBooks, fetchHistory, fetchReservations]);

  const handleReserveBook = async () => {
    if (!reserveModalBook) return;
    setReserving(true);
    try {
      await libraryApi.createReservation({
        book: reserveModalBook.id,
        book_id: reserveModalBook.id,
      });
      toast.success(`Reserved "${reserveModalBook.title}" successfully!`);
      setReserveModalBook(null);
      if (activeTab === "reservations") fetchReservations();
      else if (activeTab === "catalog") fetchCatalog();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Could not reserve book");
    } finally {
      setReserving(false);
    }
  };

  const handleCancelReservation = (id) => {
    confirmWithToast(
      "Are you sure you want to cancel this book reservation?",
      async () => {
        try {
          await libraryApi.cancelReservation(id);
          toast.success("Reservation cancelled");
          fetchReservations();
        } catch (err) {
          toast.error(err.response?.data?.detail || "Failed to cancel reservation");
        }
      },
      {
        confirmText: "Cancel Reservation",
        description: "Your spot in the book reservation queue will be released.",
      }
    );
  };

  const formatDate = (d) => {
    if (!d) return "—";
    return new Date(d).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const role = isTeacher ? "TEACHER" : "STUDENT";

  return (
    <>
      {showEntrance && (
        <LibraryEntranceTransition
          onComplete={handleEntranceComplete}
          title={isTeacher ? "Welcome to Drishya Faculty Library" : "Welcome to Drishya Student Library"}
        />
      )}

      <div className="flex min-h-screen bg-slate-100 text-slate-800 dark:bg-slate-950 dark:text-slate-100">
        <Sidebar role={role} isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <div className="flex flex-1 flex-col min-w-0">
          {/* Top Header */}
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
                <div className="flex size-9 items-center justify-center rounded-xl bg-linear-to-tr from-emerald-600 to-teal-500 text-white shadow-md shadow-emerald-500/20">
                  <Library size={18} />
                </div>
                <div>
                  <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>{isTeacher ? "Faculty Library" : "Central Library"}</span>
                    <span className="rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-500 border border-amber-500/20">
                      Drishya Portal
                    </span>
                  </h1>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isTeacher
                      ? "Search repository books, check availability, and inspect library regulations"
                      : "Discover books, manage loans, and track reservations"}
                  </p>
                </div>
              </div>
            </div>

            {/* Quick stats or info */}
            {policy && (
              <div className="hidden md:flex items-center gap-3 text-xs">
                <span className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 font-semibold text-emerald-600 dark:text-emerald-400">
                  Borrow Limit: {policy.max_books_per_student} Books
                </span>
                <span className="rounded-lg border border-amber-500/20 bg-amber-500/10 px-2.5 py-1 font-semibold text-amber-600 dark:text-amber-400">
                  Loan Period: {policy.borrow_duration_days || policy.issue_duration_days || 14} Days
                </span>
              </div>
            )}
          </header>

          {/* Navigation Tabs Bar */}
          <div className="border-b border-slate-200 bg-white px-4 sm:px-6 dark:border-slate-800 dark:bg-slate-900/60">
            <div className="flex gap-2 sm:gap-6 overflow-x-auto py-2.5 scrollbar-none">
              {(isTeacher
                ? [
                    { id: "catalog", label: "Faculty Book Catalog", icon: BookOpen },
                    { id: "policy", label: "Library Rules & Policy", icon: FileText },
                  ]
                : [
                    { id: "catalog", label: "Browse Catalog", icon: BookOpen },
                    { id: "my_books", label: "My Borrowed Books", icon: BookMarked, badge: myBooks.length },
                    { id: "history", label: "Borrowing History", icon: History },
                    { id: "reservations", label: "My Reservations", icon: BookmarkCheck, badge: myReservations.length },
                    { id: "policy", label: "Library Rules", icon: FileText },
                  ]
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-all ${
                      active
                        ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/30 font-bold"
                        : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    <Icon size={15} />
                    <span>{tab.label}</span>
                    {typeof tab.badge === "number" && tab.badge > 0 && (
                      <span
                        className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                          active
                            ? "bg-white text-emerald-700"
                            : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                        }`}
                      >
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Main Tab Content */}
          <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
            {/* ============================================================== */}
            {/* TAB 1: BROWSE CATALOG */}
            {/* ============================================================== */}
            {activeTab === "catalog" && (
              <div className="space-y-6">
                {/* Search & Filter Bar */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-6 relative">
                    <Search
                      size={16}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search books by title, author, or ISBN..."
                      className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-xs placeholder-slate-400 focus:border-emerald-500 focus:outline-hidden dark:border-slate-800 dark:bg-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <Dropdown
                      options={[
                        { value: "", label: "All Categories" },
                        ...(Array.isArray(categories) ? categories : []).map((c) => {
                          if (typeof c === "object" && c !== null) {
                            const val = c.id ?? c.name ?? "";
                            const lbl = c.name ?? c.id ?? "";
                            return { value: String(val), label: String(lbl) };
                          }
                          return { value: String(c), label: String(c) };
                        }),
                      ]}
                      value={selectedCategory}
                      onChange={(val) => {
                        setSelectedCategory(val);
                        setCatalogPage(1);
                      }}
                      placeholder="Category"
                      searchable={(Array.isArray(categories) ? categories.length : 0) > 5}
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <Dropdown
                      options={[
                        { value: "", label: "All Statuses" },
                        { value: "true", label: "Available Now" },
                        { value: "false", label: "Currently Issued" },
                      ]}
                      value={selectedAvailability}
                      onChange={(val) => {
                        setSelectedAvailability(val);
                        setCatalogPage(1);
                      }}
                      placeholder="Availability"
                      searchable={false}
                    />
                  </div>
                </div>

                {/* Books Grid */}
                {loading ? (
                  <div className="py-20 flex justify-center">
                    <LoadingSpinner />
                  </div>
                ) : books.length === 0 ? (
                  <Card className="py-16 text-center border border-slate-200 dark:border-slate-800">
                    <EmptyState
                      title="No Books Match Your Criteria"
                      description="Try clearing filters or search terms to see available catalog titles."
                      icon={BookOpen}
                    />
                  </Card>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {books.map((book) => {
                      const isAvailable = book.available_copies > 0;
                      return (
                        <div
                          key={book.id}
                          className="group relative flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-all hover:border-emerald-500/50 hover:shadow-lg dark:border-slate-800 dark:bg-slate-900/80 dark:hover:border-emerald-500/40"
                        >
                          <div>
                            {/* Card Header & Badge */}
                            <div className="flex items-start justify-between gap-2 mb-3">
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                {book.category || book.category_name || "General"}
                              </span>
                              <span
                                className={`rounded-md px-2 py-0.5 text-[10px] font-bold border ${
                                  isAvailable
                                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                                    : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
                                }`}
                              >
                                {isAvailable ? `${book.available_copies} Available` : "Checked Out"}
                              </span>
                            </div>

                            {/* Book Title & Author */}
                            <h3 className="font-bold text-sm text-slate-900 dark:text-white line-clamp-2 group-hover:text-emerald-500 transition-colors">
                              {book.title}
                            </h3>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                              By {book.author || "Unknown"}
                            </p>

                            {/* Book Meta Details */}
                            <div className="mt-3 space-y-1 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800/80 pt-2">
                              {book.isbn && (
                                <p className="truncate font-mono">ISBN: {book.isbn}</p>
                              )}
                              {(book.shelf_number || book.shelf_location) && (
                                <p className="truncate">Shelf: <span className="font-semibold text-slate-700 dark:text-slate-300">{book.shelf_number || book.shelf_location}</span></p>
                              )}
                              {book.language && (
                                <p>Language: {book.language}</p>
                              )}
                            </div>
                          </div>

                          {/* Action Button */}
                          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/60">
                            {isTeacher ? (
                              <div
                                className={`w-full text-center py-2 px-3 text-xs font-semibold rounded-xl border ${
                                  isAvailable
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                                    : "bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700"
                                }`}
                              >
                                {isAvailable ? "✓ In Stock • Check out at Desk" : "Currently on Loan"}
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setReserveModalBook(book)}
                                className={`w-full flex items-center justify-center gap-1.5 rounded-xl py-2 px-3 text-xs font-semibold transition-all ${
                                  isAvailable
                                    ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                                    : "bg-amber-600 hover:bg-amber-700 text-white shadow-xs"
                                }`}
                              >
                                <BookmarkCheck size={14} />
                                <span>{isAvailable ? "Reserve / Request" : "Join Waitlist"}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Catalog Pagination */}
                {totalCatalogPages > 1 && (
                  <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 dark:border-slate-800">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Page {catalogPage} of {totalCatalogPages}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCatalogPage((p) => Math.max(1, p - 1))}
                        disabled={catalogPage <= 1}
                        className="flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
                      >
                        <ChevronLeft size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setCatalogPage((p) => Math.min(totalCatalogPages, p + 1))}
                        disabled={catalogPage >= totalCatalogPages}
                        className="flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
                      >
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ============================================================== */}
            {/* TAB 2: MY CURRENTLY BORROWED BOOKS */}
            {/* ============================================================== */}
            {activeTab === "my_books" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Currently Borrowed Books ({myBooks.length})
                  </h2>
                </div>

                {loading ? (
                  <div className="py-20 flex justify-center">
                    <LoadingSpinner />
                  </div>
                ) : myBooks.length === 0 ? (
                  <Card className="py-16 text-center border border-slate-200 dark:border-slate-800">
                    <EmptyState
                      title="No Books Currently Issued"
                      description="You don't have any active book loans right now. Visit the catalog to borrow or reserve books."
                      icon={BookMarked}
                    />
                  </Card>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {myBooks.map((issue) => {
                      const isOverdue = issue.is_overdue;
                      return (
                        <div
                          key={issue.id}
                          className={`rounded-2xl border p-4 transition-all ${
                            isOverdue
                              ? "bg-rose-50/60 dark:bg-rose-950/20 border-rose-300 dark:border-rose-900/50"
                              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <div
                                className={`flex size-11 items-center justify-center rounded-xl font-bold ${
                                  isOverdue
                                    ? "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300"
                                    : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                                }`}
                              >
                                <BookOpen size={20} />
                              </div>
                              <div>
                                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                                  {issue.book_title}
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  {issue.book_author || "Author"}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`rounded-md px-2 py-0.5 text-xs font-bold border ${
                                isOverdue
                                  ? "bg-rose-500/10 text-rose-600 border-rose-500/20"
                                  : "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                              }`}
                            >
                              {isOverdue ? "Overdue" : "Active Loan"}
                            </span>
                          </div>

                          {/* Details Grid */}
                          <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/40 p-3 text-xs">
                            <div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">Issued On</p>
                              <p className="font-semibold text-slate-800 dark:text-slate-200">
                                {formatDate(issue.issue_date)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">Due Date</p>
                              <p
                                className={`font-semibold ${
                                  isOverdue ? "text-rose-600 dark:text-rose-400" : "text-slate-800 dark:text-slate-200"
                                }`}
                              >
                                {formatDate(issue.due_date)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">Fine</p>
                              <p
                                className={`font-semibold ${
                                  parseFloat(issue.fine_amount) > 0 ? "text-rose-600" : "text-emerald-600"
                                }`}
                              >
                                ₹{issue.fine_amount || "0.00"}
                              </p>
                            </div>
                          </div>

                          {isOverdue && (
                            <div className="mt-3 flex items-center gap-2 text-xs text-rose-600 dark:text-rose-400">
                              <AlertTriangle size={14} />
                              <span>Please return this book immediately to avoid additional daily fines.</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ============================================================== */}
            {/* TAB 3: BORROWING HISTORY */}
            {/* ============================================================== */}
            {activeTab === "history" && (
              <Card className="overflow-hidden p-0 border border-slate-200 dark:border-slate-800">
                {loading ? (
                  <div className="py-20 flex justify-center">
                    <LoadingSpinner />
                  </div>
                ) : myHistory.length === 0 ? (
                  <div className="py-16 text-center">
                    <EmptyState
                      title="No Borrowing History"
                      description="You have not returned any books yet."
                      icon={History}
                    />
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                        <tr>
                          <th className="px-4 py-3">Book</th>
                          <th className="px-4 py-3">Issued Date</th>
                          <th className="px-4 py-3">Due Date</th>
                          <th className="px-4 py-3">Returned On</th>
                          <th className="px-4 py-3">Fine Charged</th>
                          <th className="px-4 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                        {myHistory.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/40">
                            <td className="px-4 py-3.5 font-semibold text-slate-900 dark:text-white">
                              {item.book_title}
                            </td>
                            <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">
                              {formatDate(item.issue_date)}
                            </td>
                            <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">
                              {formatDate(item.due_date)}
                            </td>
                            <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">
                              {formatDate(item.return_date)}
                            </td>
                            <td className="px-4 py-3.5 font-semibold text-slate-700 dark:text-slate-200">
                              ₹{item.fine_amount || "0.00"}
                            </td>
                            <td className="px-4 py-3.5">
                              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-500 border border-emerald-500/20">
                                <CheckCircle2 size={12} />
                                {item.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            )}

            {/* ============================================================== */}
            {/* TAB 4: MY RESERVATIONS */}
            {/* ============================================================== */}
            {activeTab === "reservations" && (
              <Card className="overflow-hidden p-0 border border-slate-200 dark:border-slate-800">
                {loading ? (
                  <div className="py-20 flex justify-center">
                    <LoadingSpinner />
                  </div>
                ) : myReservations.length === 0 ? (
                  <div className="py-16 text-center">
                    <EmptyState
                      title="No Book Reservations"
                      description="You do not have any active reservations. Browse the catalog to place one."
                      icon={BookmarkCheck}
                    />
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                        <tr>
                          <th className="px-4 py-3">Book Title</th>
                          <th className="px-4 py-3">Reserved On</th>
                          <th className="px-4 py-3">Expires On</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                        {myReservations.map((resv) => (
                          <tr key={resv.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/40">
                            <td className="px-4 py-3.5">
                              <p className="font-semibold text-slate-900 dark:text-white">
                                {resv.book_title}
                              </p>
                              <p className="text-[11px] text-slate-500">{resv.book_author}</p>
                            </td>
                            <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">
                              {formatDate(resv.reservation_date || resv.created_at)}
                            </td>
                            <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">
                              {formatDate(resv.expiration_date)}
                            </td>
                            <td className="px-4 py-3.5">
                              <span
                                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold border ${
                                  resv.status === "PENDING"
                                    ? "bg-amber-500/10 text-amber-500 border-amber-500/20"
                                    : resv.status === "FULFILLED"
                                    ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                                    : "bg-slate-500/10 text-slate-400 border-slate-500/20"
                                }`}
                              >
                                {resv.status}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 text-right">
                              {resv.status === "PENDING" && (
                                <button
                                  type="button"
                                  onClick={() => handleCancelReservation(resv.id)}
                                  className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-100 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-400"
                                >
                                  Cancel
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            )}

            {/* ============================================================== */}
            {/* TAB 5: LIBRARY RULES & POLICY */}
            {/* ============================================================== */}
            {activeTab === "policy" && policy && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card className="p-6 border border-slate-200 dark:border-slate-800 space-y-4">
                  <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                    <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500">
                      <FileText size={20} />
                    </div>
                    <div>
                      <h3 className="font-bold text-base text-slate-900 dark:text-white">
                        Circulation Policy
                      </h3>
                      <p className="text-xs text-slate-500">Official student borrowing regulations</p>
                    </div>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-600 dark:text-slate-400">Max Books Allowed</span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        {policy.max_books_per_student} books concurrently
                      </span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-600 dark:text-slate-400">Borrowing Duration</span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {policy.issue_duration_days} days
                      </span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-600 dark:text-slate-400">Overdue Fine Rate</span>
                      <span className="font-bold text-amber-500">
                        ₹{policy.fine_per_day} per day past due date
                      </span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-600 dark:text-slate-400">Maximum Allowed Fine Cap</span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        ₹{policy.max_fine_limit} per book
                      </span>
                    </div>
                    <div className="flex justify-between py-2">
                      <span className="text-slate-600 dark:text-slate-400">Block on Outstanding Fines</span>
                      <span className={`font-bold ${policy.block_on_unpaid_fines ? "text-rose-500" : "text-emerald-500"}`}>
                        {policy.block_on_unpaid_fines ? "Yes (Fines must be cleared)" : "No"}
                      </span>
                    </div>
                  </div>
                </Card>

                <Card className="p-6 border border-slate-200 dark:border-slate-800 space-y-4">
                  <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                    <div className="flex size-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-500">
                      <ShieldAlert size={20} />
                    </div>
                    <div>
                      <h3 className="font-bold text-base text-slate-900 dark:text-white">
                        Important Guidelines
                      </h3>
                      <p className="text-xs text-slate-500">Care and handling of library assets</p>
                    </div>
                  </div>

                  <ul className="space-y-3 text-xs text-slate-600 dark:text-slate-300 list-disc pl-5">
                    <li>Books must be returned on or before the due date stamped or listed online.</li>
                    <li>Lost or severely damaged books will incur a replacement fee equivalent to the original cover price.</li>
                    <li>Reservations are held for a maximum of 3 days after a book becomes available.</li>
                    <li>Students must present their Drishya student ID upon requesting books at the issue counter.</li>
                  </ul>
                </Card>
              </div>
            )}
          </main>
        </div>
      </div>

      {/* Reservation Confirmation Modal */}
      {reserveModalBook && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setReserveModalBook(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X size={18} />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500">
                <BookmarkCheck size={20} />
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  Confirm Reservation
                </h3>
                <p className="text-xs text-slate-500">Queue a reservation for this book</p>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 mb-5 space-y-1 text-xs">
              <p className="font-bold text-slate-900 dark:text-white">
                {reserveModalBook.title}
              </p>
              <p className="text-slate-500">By {reserveModalBook.author || "Unknown"}</p>
              <p className="text-emerald-600 dark:text-emerald-400 font-semibold">
                Available Copies: {reserveModalBook.available_copies} of {reserveModalBook.total_copies}
              </p>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setReserveModalBook(null)}
                className="flex-1 rounded-xl border border-slate-200 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReserveBook}
                disabled={reserving}
                className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 shadow-md shadow-emerald-600/30 disabled:opacity-50"
              >
                {reserving ? "Reserving..." : "Confirm Reservation"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
