import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Menu,
  Library,
  BookOpen,
  BookMarked,
  AlertTriangle,
  DollarSign,
  TrendingUp,
  CalendarCheck2,
  Layers,
  Printer,
  Search,
  Eye,
  X,
  RefreshCw,
  MapPin,
  Hash,
  Globe,
  Building2,
  Calendar,
} from "lucide-react";
import { toast } from "sonner";
import Sidebar from "../../components/Sidebar";
import StatCard from "../../components/StatCard";
import LibraryEntranceTransition from "../../components/LibraryEntranceTransition";
import { Card, LoadingSpinner } from "../../components/UIComponents";
import libraryApi from "../../services/libraryApi";

export default function ManagementLibraryPage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const userRole = (
    localStorage.getItem("role") ||
    sessionStorage.getItem("role") ||
    "MANAGEMENT"
  ).toUpperCase();
  const isPrincipal = userRole === "PRINCIPAL";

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
  const [books, setBooks] = useState([]);
  const [categories, setCategories] = useState([]);

  // Books inventory filter states
  const [bookSearch, setBookSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [stockFilter, setStockFilter] = useState("all"); // "all" | "in_stock" | "low_stock" | "out_of_stock"
  const [selectedBook, setSelectedBook] = useState(null);

  const fetchStats = useCallback(async () => {
    setLoading(true);
    try {
      const [dashRes, repRes, booksRes, catRes] = await Promise.all([
        libraryApi.getDashboard().catch(() => ({ data: {} })),
        libraryApi.getReports().catch(() => ({ data: {} })),
        libraryApi.getBooks({ page_size: 100 }).catch(() => ({ data: { results: [] } })),
        libraryApi.getCategories().catch(() => ({ data: [] })),
      ]);
      setDashboard(dashRes.data || {});
      setReports(repRes.data || {});
      const bookResults = Array.isArray(booksRes.data)
        ? booksRes.data
        : booksRes.data?.results || [];
      setBooks(bookResults);
      const catList = Array.isArray(catRes.data)
        ? catRes.data
        : catRes.data?.categories || [];
      setCategories(catList);
    } catch {
      toast.error("Failed to load library management statistics and catalog.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  // Filtered Books Catalog & Quantities
  const filteredBooks = useMemo(() => {
    const q = bookSearch.trim().toLowerCase();
    return books.filter((b) => {
      if (selectedCategory && (b.category || "").toLowerCase() !== selectedCategory.toLowerCase()) {
        return false;
      }

      const avail = Number(b.available_copies || 0);
      if (stockFilter === "in_stock" && avail <= 0) return false;
      if (stockFilter === "low_stock" && (avail === 0 || avail > 2)) return false;
      if (stockFilter === "out_of_stock" && avail > 0) return false;

      if (!q) return true;
      return (
        (b.title || "").toLowerCase().includes(q) ||
        (b.author || "").toLowerCase().includes(q) ||
        (b.isbn || "").toLowerCase().includes(q) ||
        (b.publisher || "").toLowerCase().includes(q) ||
        (b.category || "").toLowerCase().includes(q) ||
        (b.shelf_number || "").toLowerCase().includes(q)
      );
    });
  }, [books, bookSearch, selectedCategory, stockFilter]);

  const inventorySummary = useMemo(() => {
    let totalQty = 0;
    let availQty = 0;
    let issuedQty = 0;
    let outOfStockCount = 0;

    filteredBooks.forEach((b) => {
      const t = Number(b.total_copies || 0);
      const a = Number(b.available_copies || 0);
      const iss = b.issued_copies != null ? Number(b.issued_copies) : Math.max(0, t - a);
      totalQty += t;
      availQty += a;
      issuedQty += iss;
      if (a <= 0) outOfStockCount++;
    });

    return { totalQty, availQty, issuedQty, outOfStockCount };
  }, [filteredBooks]);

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
          title={
            isPrincipal
              ? "Principal Library Catalog & Audit Intelligence"
              : "Management Library Intelligence & Inventory"
          }
        />
      )}

      <div className="flex min-h-screen bg-slate-100 text-slate-800 dark:bg-slate-950 dark:text-slate-100">
        <Sidebar role={userRole} isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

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
                    <span>
                      {isPrincipal
                        ? "Library Books, Quantities & Oversight (Principal)"
                        : "Library Overview & Book Quantities"}
                    </span>
                    <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-bold text-emerald-500 border border-emerald-500/20">
                      Audit
                    </span>
                  </h1>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Complete book catalog, stock quantities, circulation health & fine audit
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={fetchStats}
                disabled={loading}
                className="flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors"
                title="Refresh Library Inventory"
              >
                <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
              </button>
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
                    value={dashboard?.total_books ?? books.length}
                    icon={BookOpen}
                    colorScheme="emerald"
                    subtitle="Unique publications indexed"
                  />
                  <StatCard
                    title="Total Book Quantities"
                    value={dashboard?.total_copies ?? inventorySummary.totalQty}
                    icon={Layers}
                    colorScheme="indigo"
                    subtitle={`${dashboard?.available_copies ?? inventorySummary.availQty} available on shelf`}
                  />
                  <StatCard
                    title="Currently Issued"
                    value={dashboard?.issued_count ?? inventorySummary.issuedQty}
                    icon={BookMarked}
                    colorScheme="amber"
                    subtitle={`${dashboard?.overdue_count ?? 0} overdue loans`}
                  />
                  <StatCard
                    title="Fines Collected"
                    value={`₹${reports?.fines_collected ?? dashboard?.fines_collected ?? "0.00"}`}
                    icon={DollarSign}
                    colorScheme="rose"
                    subtitle={`${reports?.pending_reservations ?? 0} pending reservations`}
                  />
                </div>

                {/* FULL BOOK INVENTORY & QUANTITIES TABLE */}
                <Card className="overflow-hidden p-0 border border-slate-200 dark:border-slate-800">
                  <div className="p-5 border-b border-slate-200 dark:border-slate-800 space-y-4">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div>
                        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <BookOpen size={18} className="text-emerald-600 dark:text-emerald-400" />
                          <span>Library Books Catalog & Stock Quantities</span>
                          <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800">
                            {filteredBooks.length} Titles
                          </span>
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Inspect every indexed book's details, shelf location, total copy quantity, available stock, and issued copies.
                        </p>
                      </div>

                      {/* Filtered Totals Pills */}
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 font-semibold text-slate-700 dark:text-slate-300">
                          Total Qty: <strong>{inventorySummary.totalQty}</strong>
                        </span>
                        <span className="rounded-lg bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800">
                          Available: <strong>{inventorySummary.availQty}</strong>
                        </span>
                        <span className="rounded-lg bg-amber-50 dark:bg-amber-950/50 px-2.5 py-1 font-semibold text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800">
                          Issued: <strong>{inventorySummary.issuedQty}</strong>
                        </span>
                        {inventorySummary.outOfStockCount > 0 && (
                          <span className="rounded-lg bg-rose-50 dark:bg-rose-950/50 px-2.5 py-1 font-semibold text-rose-700 dark:text-rose-300 border border-rose-200/60 dark:border-rose-800">
                            Out of Stock: <strong>{inventorySummary.outOfStockCount}</strong>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Search & Filters Bar */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                      <div className="relative flex-1">
                        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={bookSearch}
                          onChange={(e) => setBookSearch(e.target.value)}
                          placeholder="Search by title, author, ISBN, publisher, category, or shelf..."
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none"
                        />
                      </div>

                      <select
                        value={selectedCategory}
                        onChange={(e) => setSelectedCategory(e.target.value)}
                        className="custom-select rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-medium"
                      >
                        <option value="">All Categories</option>
                        {categories.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>

                      <select
                        value={stockFilter}
                        onChange={(e) => setStockFilter(e.target.value)}
                        className="custom-select rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-medium"
                      >
                        <option value="all">All Stock Levels</option>
                        <option value="in_stock">In Stock (&gt; 0)</option>
                        <option value="low_stock">Low Stock (1-2 Left)</option>
                        <option value="out_of_stock">Out of Stock (0)</option>
                      </select>
                    </div>
                  </div>

                  {/* Inventory Table */}
                  <div className="overflow-x-auto">
                    {filteredBooks.length === 0 ? (
                      <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                        <BookOpen size={30} className="mx-auto mb-2 text-slate-300 dark:text-slate-700" />
                        <p className="font-semibold text-slate-700 dark:text-slate-300">No books match your filters</p>
                      </div>
                    ) : (
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="bg-slate-50 dark:bg-slate-900/90 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                          <tr>
                            <th className="px-4 py-3">Book Title & Author</th>
                            <th className="px-4 py-3">ISBN / Publisher</th>
                            <th className="px-4 py-3">Category & Shelf</th>
                            <th className="px-4 py-3 text-center">Total Qty</th>
                            <th className="px-4 py-3 text-center">Available Qty</th>
                            <th className="px-4 py-3 text-center">Issued Qty</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 text-right">Details</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                          {filteredBooks.map((book) => {
                            const total = Number(book.total_copies || 0);
                            const avail = Number(book.available_copies || 0);
                            const issued = book.issued_copies != null ? Number(book.issued_copies) : Math.max(0, total - avail);
                            const availPct = total > 0 ? Math.round((avail / total) * 100) : 0;

                            return (
                              <tr
                                key={book.id}
                                onClick={() => setSelectedBook(book)}
                                className="hover:bg-slate-50/80 dark:hover:bg-slate-900/50 transition-colors cursor-pointer"
                              >
                                <td className="px-4 py-3.5">
                                  <div className="flex items-center gap-3">
                                    {book.cover_image_url ? (
                                      <img
                                        src={book.cover_image_url}
                                        alt={book.title}
                                        className="size-10 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                                      />
                                    ) : (
                                      <div className="size-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold border border-emerald-200/50 dark:border-emerald-800 shrink-0">
                                        {(book.title || "B").charAt(0).toUpperCase()}
                                      </div>
                                    )}
                                    <div className="min-w-0">
                                      <p className="font-bold text-slate-900 dark:text-white truncate max-w-[220px]">
                                        {book.title}
                                      </p>
                                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                                        by {book.author || "Unknown Author"}
                                      </p>
                                    </div>
                                  </div>
                                </td>

                                <td className="px-4 py-3.5">
                                  <p className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                                    {book.isbn || "—"}
                                  </p>
                                  <p className="text-[11px] text-slate-400 truncate max-w-[160px]">
                                    {book.publisher || "Standard Publisher"}
                                    {book.publication_year ? ` (${book.publication_year})` : ""}
                                  </p>
                                </td>

                                <td className="px-4 py-3.5">
                                  <span className="inline-block rounded-md bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 border border-indigo-200/50 dark:border-indigo-800">
                                    {book.category || "General"}
                                  </span>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                                    Shelf: <strong className="text-slate-700 dark:text-slate-300">{book.shelf_number || "Main"}</strong>
                                  </p>
                                </td>

                                <td className="px-4 py-3.5 text-center font-bold text-slate-900 dark:text-white text-sm">
                                  {total}
                                </td>

                                <td className="px-4 py-3.5 text-center">
                                  <div className="inline-flex flex-col items-center">
                                    <span
                                      className={`font-bold text-sm ${
                                        avail === 0
                                          ? "text-rose-600 dark:text-rose-400"
                                          : avail <= 2
                                          ? "text-amber-600 dark:text-amber-400"
                                          : "text-emerald-600 dark:text-emerald-400"
                                      }`}
                                    >
                                      {avail}
                                    </span>
                                    <div className="w-14 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden mt-1">
                                      <div
                                        className={`h-full rounded-full ${
                                          avail === 0
                                            ? "bg-rose-500"
                                            : avail <= 2
                                            ? "bg-amber-500"
                                            : "bg-emerald-500"
                                        }`}
                                        style={{ width: `${availPct}%` }}
                                      />
                                    </div>
                                  </div>
                                </td>

                                <td className="px-4 py-3.5 text-center font-bold text-amber-600 dark:text-amber-400 text-sm">
                                  {issued}
                                </td>

                                <td className="px-4 py-3.5">
                                  {!book.is_active ? (
                                    <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[10px] font-bold text-slate-500">
                                      Archived
                                    </span>
                                  ) : avail === 0 ? (
                                    <span className="rounded-full bg-rose-50 dark:bg-rose-950/60 px-2.5 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300 border border-rose-200/60 dark:border-rose-800">
                                      Out of Stock
                                    </span>
                                  ) : avail <= 2 ? (
                                    <span className="rounded-full bg-amber-50 dark:bg-amber-950/60 px-2.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800">
                                      Low Stock
                                    </span>
                                  ) : (
                                    <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800">
                                      In Stock
                                    </span>
                                  )}
                                </td>

                                <td className="px-4 py-3.5 text-right">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedBook(book);
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500 hover:text-emerald-600 transition-colors cursor-pointer"
                                  >
                                    <Eye size={12} />
                                    <span>View</span>
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                </Card>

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
                                    {b.book__title || b.title}
                                  </p>
                                  <p className="text-[11px] text-slate-500 truncate">
                                    {b.book__author || b.author || "Unknown"}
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
                        <p className="font-bold">Inventory & Policy Governance</p>
                        <p className="mt-1 text-[11px]">
                          Book additions, physical copy adjustments, and fine rules are managed by the Head Librarian.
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

      {/* Book Full Details & Quantities Modal */}
      {selectedBook && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                {selectedBook.cover_image_url ? (
                  <img
                    src={selectedBook.cover_image_url}
                    alt={selectedBook.title}
                    className="size-14 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                  />
                ) : (
                  <div className="size-14 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold text-lg shadow-md">
                    {(selectedBook.title || "B").charAt(0).toUpperCase()}
                  </div>
                )}
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {selectedBook.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Author: <strong className="text-slate-700 dark:text-slate-300">{selectedBook.author}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBook(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            {/* Quantities Breakdown Strip */}
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 p-3">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Total Quantity</span>
                <span className="text-xl font-extrabold text-slate-900 dark:text-white mt-0.5 block">
                  {selectedBook.total_copies ?? 0}
                </span>
              </div>
              <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/70 dark:border-emerald-800 p-3">
                <span className="text-[10px] uppercase font-bold text-emerald-600 dark:text-emerald-400 block">Available</span>
                <span className="text-xl font-extrabold text-emerald-700 dark:text-emerald-300 mt-0.5 block">
                  {selectedBook.available_copies ?? 0}
                </span>
              </div>
              <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200/70 dark:border-amber-800 p-3">
                <span className="text-[10px] uppercase font-bold text-amber-600 dark:text-amber-400 block">Issued Out</span>
                <span className="text-xl font-extrabold text-amber-700 dark:text-amber-300 mt-0.5 block">
                  {selectedBook.issued_copies != null
                    ? selectedBook.issued_copies
                    : Math.max(0, (selectedBook.total_copies || 0) - (selectedBook.available_copies || 0))}
                </span>
              </div>
            </div>

            {/* Metadata Grid */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="flex items-center gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/40 p-2.5 border border-slate-100 dark:border-slate-800">
                <Hash size={14} className="text-slate-400 shrink-0" />
                <div>
                  <span className="text-[10px] text-slate-400 block">ISBN</span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {selectedBook.isbn || "—"}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/40 p-2.5 border border-slate-100 dark:border-slate-800">
                <MapPin size={14} className="text-emerald-500 shrink-0" />
                <div>
                  <span className="text-[10px] text-slate-400 block">Shelf Location</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {selectedBook.shelf_number || "Main Stack"}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/40 p-2.5 border border-slate-100 dark:border-slate-800">
                <Building2 size={14} className="text-indigo-500 shrink-0" />
                <div>
                  <span className="text-[10px] text-slate-400 block">Publisher</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                    {selectedBook.publisher || "—"}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/40 p-2.5 border border-slate-100 dark:border-slate-800">
                <Calendar size={14} className="text-amber-500 shrink-0" />
                <div>
                  <span className="text-[10px] text-slate-400 block">Year & Language</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {selectedBook.publication_year || "—"} • {selectedBook.language || "English"}
                  </span>
                </div>
              </div>
            </div>

            {selectedBook.description && (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/40 p-3 border border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Description</span>
                {selectedBook.description}
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedBook(null)}
                className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-500 transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
