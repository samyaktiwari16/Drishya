import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Search, BookOpen, Plus, Filter, X, ChevronLeft, ChevronRight,
  Menu, Library, BookMarked, Edit3, Eye, CheckCircle, XCircle,
} from "lucide-react";
import { toast } from "sonner";
import Sidebar from "../../components/Sidebar";
import Modal from "../../components/Modal";
import Dropdown from "../../components/Dropdown";
import { Card, LoadingSpinner, EmptyState, Badge } from "../../components/UIComponents";
import libraryApi from "../../services/libraryApi";

const LIBRARIAN_NAV = [
  { label: "Dashboard", to: "/librarian/dashboard", icon: Library },
  { label: "Book Catalog", to: "/librarian/books", icon: BookOpen },
  { label: "Issue Book", to: "/librarian/issue", icon: BookMarked },
  { label: "Issued Books", to: "/librarian/issued-books", icon: BookOpen },
  { label: "Overdue Books", to: "/librarian/overdue", icon: BookOpen },
  { label: "Reservations", to: "/librarian/reservations", icon: BookOpen },
  { label: "Timetable", to: "/librarian/timetable", icon: BookOpen },
  { label: "Library Policy", to: "/librarian/policy", icon: BookOpen },
];

const LANG_OPTIONS = ["English", "Hindi", "Sanskrit", "Other"];
const EMPTY_FORM = {
  title: "", author: "", isbn: "", publisher: "", publication_year: "",
  category: "", description: "", language: "English", shelf_number: "",
  total_copies: 1, available_copies: 1, is_active: true, cover_image: null,
};

function BookCard({ book, onEdit, role }) {
  const avail = book.available_copies > 0;
  return (
    <div className={`group relative overflow-hidden rounded-2xl border bg-white dark:bg-slate-900 shadow-xs transition-all hover:shadow-md ${
      avail
        ? "border-slate-200 dark:border-slate-800/80"
        : "border-rose-200/60 dark:border-rose-900/30"
    }`}>
      {/* Cover */}
      <div className="relative h-44 bg-gradient-to-br from-emerald-900 via-slate-800 to-slate-900 overflow-hidden">
        {book.cover_image_url ? (
          <img
            src={book.cover_image_url}
            alt={book.title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <BookOpen size={48} className="text-emerald-400/40" />
          </div>
        )}
        {/* Availability badge */}
        <span className={`absolute top-2 right-2 rounded-full px-2.5 py-1 text-[10px] font-bold shadow-sm ${
          avail
            ? "bg-emerald-500 text-white"
            : "bg-rose-500 text-white"
        }`}>
          {avail ? `${book.available_copies} avail.` : "Unavailable"}
        </span>
        {!book.is_active && (
          <span className="absolute top-2 left-2 rounded-full bg-slate-700/80 px-2 py-0.5 text-[10px] text-slate-300 font-semibold">
            Inactive
          </span>
        )}
      </div>

      <div className="p-4">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug">{book.title}</h3>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">{book.author}</p>

        <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-500">
          {book.category && (
            <span className="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/30">
              {book.category}
            </span>
          )}
          {book.shelf_number && <span className="font-medium">Shelf: {book.shelf_number}</span>}
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            {book.available_copies}/{book.total_copies} copies
          </div>
          {role === "LIBRARIAN" && (
            <button
              onClick={() => onEdit(book)}
              className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
            >
              <Edit3 size={11} /> Edit
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function BookCatalogPage() {
  const [books, setBooks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [availFilter, setAvailFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ count: 0, total_pages: 1 });
  const [addModal, setAddModal] = useState(false);
  const [editBook, setEditBook] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const role = (localStorage.getItem("role") || sessionStorage.getItem("role") || "STUDENT").toUpperCase();

  const loadBooks = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, page_size: 12 };
      if (search) params.search = search;
      if (categoryFilter) params.category = categoryFilter;
      if (availFilter) params.available = availFilter;

      const res = await libraryApi.getBooks(params);
      const d = res.data;
      setBooks(Array.isArray(d) ? d : d.results || []);
      setPagination({ count: d.count || 0, total_pages: d.total_pages || 1 });
    } catch {
      toast.error("Failed to load books.");
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, availFilter, page]);

  useEffect(() => { loadBooks(); }, [loadBooks]);

  useEffect(() => {
    libraryApi.getCategories().then((r) => {
      setCategories(r.data?.categories || []);
    }).catch(() => {});
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    setSearch(searchInput);
    setPage(1);
  };

  const handleEdit = (book) => {
    setEditBook(book);
    setForm({
      title: book.title,
      author: book.author,
      isbn: book.isbn || "",
      publisher: book.publisher || "",
      publication_year: book.publication_year || "",
      category: book.category || "",
      description: book.description || "",
      language: book.language || "English",
      shelf_number: book.shelf_number || "",
      total_copies: book.total_copies,
      available_copies: book.available_copies,
      is_active: book.is_active,
      cover_image: null,
    });
    setAddModal(true);
  };

  const handleOpenAdd = () => {
    setEditBook(null);
    setForm(EMPTY_FORM);
    setAddModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...form };
      if (!payload.isbn) delete payload.isbn;
      if (!payload.publication_year) delete payload.publication_year;
      if (!payload.cover_image) delete payload.cover_image;

      if (editBook) {
        await libraryApi.updateBook(editBook.id, payload);
        toast.success("Book updated successfully!");
      } else {
        await libraryApi.createBook(payload);
        toast.success("Book added to catalog!");
      }
      setAddModal(false);
      loadBooks();
    } catch (err) {
      const msg = err.response?.data?.detail
        || Object.values(err.response?.data || {}).flat().join(", ")
        || "Failed to save book.";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      <Sidebar
        role={role}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        customNav={role === "LIBRARIAN" ? LIBRARIAN_NAV : undefined}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/95 sm:px-6">
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen(true)} className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden">
              <Menu size={18} />
            </button>
            <h1 className="text-base font-bold text-slate-900 dark:text-white">Book Catalog</h1>
          </div>
          {role === "LIBRARIAN" && (
            <button
              onClick={handleOpenAdd}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-500 transition-all"
            >
              <Plus size={14} /> Add Book
            </button>
          )}
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-4">
          {/* Search & Filters */}
          <Card noPadding>
            <div className="p-4 space-y-3">
              <form onSubmit={handleSearch} className="flex gap-2">
                <div className="relative flex-1">
                  <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search by title, author, ISBN, category..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-4 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                <button type="submit" className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors">
                  Search
                </button>
                {(search || categoryFilter || availFilter) && (
                  <button
                    type="button"
                    onClick={() => { setSearch(""); setSearchInput(""); setCategoryFilter(""); setAvailFilter(""); setPage(1); }}
                    className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <X size={13} /> Clear
                  </button>
                )}
              </form>

              <div className="flex flex-wrap gap-2">
                <div className="w-40">
                  <Dropdown
                    value={categoryFilter}
                    onChange={(v) => { setCategoryFilter(v); setPage(1); }}
                    options={[{ value: "", label: "All Categories" }, ...categories.map(c => ({ value: c, label: c }))]}
                    placeholder="Category"
                    searchable={false}
                  />
                </div>
                <div className="w-40">
                  <Dropdown
                    value={availFilter}
                    onChange={(v) => { setAvailFilter(v); setPage(1); }}
                    options={[
                      { value: "", label: "All" },
                      { value: "true", label: "Available Only" },
                      { value: "false", label: "Unavailable" },
                    ]}
                    placeholder="Availability"
                    searchable={false}
                  />
                </div>
              </div>
            </div>
          </Card>

          {/* Book Grid */}
          {loading ? (
            <LoadingSpinner text="Loading books..." />
          ) : books.length === 0 ? (
            <EmptyState icon={BookOpen} title="No books found" description="Try adjusting your search or filters." />
          ) : (
            <>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Showing {books.length} of {pagination.count} books
              </p>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {books.map((book) => (
                  <BookCard key={book.id} book={book} onEdit={handleEdit} role={role} />
                ))}
              </div>

              {/* Pagination */}
              {pagination.total_pages > 1 && (
                <div className="flex items-center justify-center gap-2 pt-2">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="flex size-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Page {page} of {pagination.total_pages}
                  </span>
                  <button
                    onClick={() => setPage((p) => Math.min(pagination.total_pages, p + 1))}
                    disabled={page === pagination.total_pages}
                    className="flex size-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Add/Edit Book Modal */}
      <Modal
        isOpen={addModal}
        onClose={() => setAddModal(false)}
        title={editBook ? "Edit Book" : "Add New Book"}
        subtitle={editBook ? `Editing: ${editBook.title}` : "Add a new book to the library catalog"}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">Title *</label>
              <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                placeholder="Book title" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">Author *</label>
              <input required value={form.author} onChange={(e) => setForm({ ...form, author: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                placeholder="Author name" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">ISBN</label>
              <input value={form.isbn} onChange={(e) => setForm({ ...form, isbn: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                placeholder="ISBN (optional)" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">Publisher</label>
              <input value={form.publisher} onChange={(e) => setForm({ ...form, publisher: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                placeholder="Publisher" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">Category</label>
              <input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                placeholder="e.g. Science, History" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">Shelf Number</label>
              <input value={form.shelf_number} onChange={(e) => setForm({ ...form, shelf_number: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                placeholder="e.g. A-12" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">Total Copies *</label>
              <input type="number" min="0" required value={form.total_copies}
                onChange={(e) => setForm({ ...form, total_copies: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">Available Copies *</label>
              <input type="number" min="0" max={form.total_copies} required value={form.available_copies}
                onChange={(e) => setForm({ ...form, available_copies: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">Language</label>
            <Dropdown
              value={form.language}
              onChange={(v) => setForm({ ...form, language: v })}
              options={LANG_OPTIONS}
              searchable={false}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">Description</label>
            <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}
              rows={3}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500 resize-none"
              placeholder="Book description (optional)" />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">Cover Image</label>
            <input type="file" accept="image/*"
              onChange={(e) => setForm({ ...form, cover_image: e.target.files?.[0] || null })}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 file:mr-2 file:rounded-lg file:border-0 file:bg-emerald-50 dark:file:bg-emerald-900/30 file:px-2 file:py-1 file:text-emerald-700 dark:file:text-emerald-300 file:text-[11px] file:font-semibold"
            />
            <p className="mt-1 text-[11px] text-slate-400">Max 5MB. JPG, PNG, WEBP accepted.</p>
          </div>

          {editBook && (
            <div className="flex items-center gap-2">
              <input type="checkbox" id="is_active" checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                className="size-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <label htmlFor="is_active" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Active (visible to students)
              </label>
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => setAddModal(false)}
              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors">
              Cancel
            </button>
            <button type="submit" disabled={saving}
              className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-500 disabled:opacity-60 transition-colors">
              {saving ? "Saving..." : editBook ? "Update Book" : "Add Book"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
