import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Library,
  BookOpen,
  Search,
  Plus,
  RefreshCw,
  Phone,
  Mail,
  ArrowLeft,
  Sparkles,
  Award,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { confirmWithToast } from "../../services/confirmToast";
import api from "../../services/api";
import Sidebar from "../../components/Sidebar";
import DashboardHeader from "../../components/DashboardHeader";
import { LoadingSpinner } from "../../components/UIComponents";

export default function AllLibrariansPage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [librarians, setLibrarians] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [togglingId, setTogglingId] = useState(null);

  const userRole = (
    localStorage.getItem("role") ||
    sessionStorage.getItem("role") ||
    "MANAGEMENT"
  ).toUpperCase();
  const isPrincipal = userRole === "PRINCIPAL";
  const canManageLibrarians = userRole === "MANAGEMENT";

  const loadLibrarians = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/management/librarians/");
      const d = res.data;
      const list = Array.isArray(d) ? d : d.results || [];
      setLibrarians(list);
    } catch {
      toast.error("Failed to load librarians directory.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLibrarians();
  }, [loadLibrarians]);

  const handleToggleActive = (librarian) => {
    const userId = librarian.user_id || librarian.user?.id || librarian.id;
    if (!userId) return;

    const performToggle = async () => {
      setTogglingId(userId);
      try {
        const res = await api.post(`/users/users/${userId}/toggle-active/`);
        const newStatus = res.data?.is_active;
        toast.success(
          res.data?.message ||
            `Librarian ${librarian.first_name || librarian.username} is now ${
              newStatus ? "active" : "inactive"
            }.`
        );
        setLibrarians((prev) =>
          prev.map((l) =>
            (l.user_id || l.user?.id || l.id) === userId
              ? { ...l, is_active: newStatus }
              : l
          )
        );
      } catch (err) {
        toast.error(err.response?.data?.detail || "Could not toggle librarian status.");
      } finally {
        setTogglingId(null);
      }
    };

    if (librarian.is_active !== false) {
      confirmWithToast(
        `Are you sure you want to deactivate librarian "${librarian.first_name || librarian.username}"?`,
        performToggle,
        {
          confirmText: "Deactivate",
          description: "This librarian will lose cataloguing, lending, and inventory authority until reactivated.",
        }
      );
    } else {
      performToggle();
    }
  };

  const filteredLibrarians = useMemo(() => {
    const q = search.trim().toLowerCase();
    return librarians.filter((l) => {
      if (statusFilter === "active" && l.is_active === false) return false;
      if (statusFilter === "inactive" && l.is_active !== false) return false;

      if (!q) return true;
      const name = (
        l.full_name ||
        `${l.first_name || ""} ${l.last_name || ""}`.trim() ||
        l.username ||
        ""
      ).toLowerCase();
      const emp = (l.employee_id || "").toLowerCase();
      const qual = (l.qualification || "").toLowerCase();
      const email = (l.email || "").toLowerCase();

      return (
        name.includes(q) ||
        emp.includes(q) ||
        qual.includes(q) ||
        email.includes(q)
      );
    });
  }, [librarians, search, statusFilter]);

  const totalLibrarians = librarians.length;
  const activeLibrarians = librarians.filter((l) => l.is_active !== false).length;

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
      <Sidebar
        role={userRole}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Navbar */}
        <DashboardHeader
          title={isPrincipal ? "Library Staff Directory (Principal)" : "Library Staff Directory"}
          subtitle="Administrative overview of campus librarians & repository caretakers"
          onOpenSidebar={() => setSidebarOpen(true)}
          actions={
            <div className="flex items-center gap-2">
              <Link
                to="/management/register-teacher"
                className="inline-flex items-center gap-1.5 rounded-xl bg-linear-to-r from-amber-600 to-orange-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:from-amber-500 hover:to-orange-500 transition-all"
              >
                <Plus size={14} />
                <span>Register Librarian</span>
              </Link>
              <button
                type="button"
                onClick={loadLibrarians}
                disabled={loading}
                className="flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors"
                title="Refresh Librarians"
              >
                <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
              </button>
            </div>
          }
        />

        {/* Content Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {/* Breadcrumb Navigation */}
          <div className="flex items-center justify-between">
            <Link
              to={isPrincipal ? "/principal/dashboard" : "/management/dashboard"}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-emerald-600 dark:text-slate-400 dark:hover:text-emerald-400 transition-colors"
            >
              <ArrowLeft size={14} />
              <span>Back to Dashboard</span>
            </Link>

            <div className="flex items-center gap-2 text-xs">
              <span className="rounded-lg bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 font-bold text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/60">
                {totalLibrarians} Total Librarians
              </span>
              <span className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60">
                {activeLibrarians} Active
              </span>
            </div>
          </div>

          {/* Hero Banner */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="relative overflow-hidden rounded-3xl bg-linear-to-r from-slate-900 via-amber-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl border border-slate-800"
          >
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-3 py-0.5 text-xs font-semibold text-amber-300 border border-amber-400/20">
                <Sparkles size={13} />
                Campus Library Staff Management
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                Full Librarians Directory
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Management supervision of institutional librarians, book repository custodians, and borrowing loan coordinators.
              </p>
            </div>
          </motion.div>

          {/* Search & Filter Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="relative flex-1">
              <Search
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                placeholder="Search librarian by name, employee ID, qualification, email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white dark:focus:border-emerald-500"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="custom-select rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
            >
              <option value="">All Statuses</option>
              <option value="active">Active Only</option>
              <option value="inactive">Inactive Only</option>
            </select>
          </div>

          {/* Librarians Cards Grid */}
          {loading ? (
            <div className="py-20 flex justify-center">
              <LoadingSpinner text="Loading librarians directory..." />
            </div>
          ) : filteredLibrarians.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              No librarians match your search criteria.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredLibrarians.map((lib, idx) => {
                const lName =
                  [lib.first_name, lib.last_name].filter(Boolean).join(" ") ||
                  lib.username ||
                  "Librarian";

                const isAct = lib.is_active !== false;

                return (
                  <motion.div
                    key={lib.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, delay: idx * 0.03 }}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 hover:shadow-md transition-shadow"
                  >
                    <div>
                      {/* Top Header of Card */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="flex size-11 items-center justify-center rounded-2xl bg-linear-to-tr from-amber-600 to-orange-500 text-sm font-bold text-white shadow-md shadow-amber-500/20">
                            <Library size={20} />
                          </div>
                          <div>
                            <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                              {lName}
                            </h3>
                            <p className="text-[11px] font-mono text-amber-600 dark:text-amber-400">
                              {lib.employee_id || "LIBRARIAN"}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            isAct
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/60"
                              : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200/60"
                          }`}
                        >
                          <span
                            className={`size-1.5 rounded-full ${
                              isAct ? "bg-emerald-500" : "bg-rose-500"
                            }`}
                          />
                          {isAct ? "Active" : "Inactive"}
                        </span>
                      </div>

                      {/* Details Strip */}
                      <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] text-slate-400">Qualification:</span>
                          <span className="font-medium text-slate-700 dark:text-slate-200 truncate max-w-[170px]">
                            {lib.qualification || "Library Specialist"}
                          </span>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="text-[11px] text-slate-400">Experience:</span>
                          <span className="font-medium text-slate-700 dark:text-slate-200">
                            {lib.year_of_experience ?? 0} Years
                          </span>
                        </div>

                        {lib.contact_number && (
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] text-slate-400">Contact:</span>
                            <span className="font-mono text-slate-700 dark:text-slate-200">
                              {lib.contact_number}
                            </span>
                          </div>
                        )}

                        {lib.email && (
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] text-slate-400">Email:</span>
                            <span className="truncate max-w-[170px] text-slate-700 dark:text-slate-200">
                              {lib.email}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Card Actions Footer */}
                    <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      <Link
                        to="/management/library"
                        className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition-colors"
                      >
                        Library Analytics
                      </Link>

                      {canManageLibrarians && (
                        <button
                          type="button"
                          onClick={() => handleToggleActive(lib)}
                          disabled={togglingId === (lib.user_id || lib.id)}
                          className={`rounded-xl px-2.5 py-1.5 text-[11px] font-semibold border transition-colors cursor-pointer ${
                            isAct
                              ? "border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900/40 dark:text-rose-400 dark:hover:bg-rose-950/40"
                              : "border-emerald-200 text-emerald-600 hover:bg-emerald-50 dark:border-emerald-900/40 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                          }`}
                        >
                          {togglingId === (lib.user_id || lib.id)
                            ? "Saving..."
                            : isAct
                            ? "Deactivate"
                            : "Activate"}
                        </button>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
