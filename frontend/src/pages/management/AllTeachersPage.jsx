import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Users,
  Search,
  Plus,
  RefreshCw,
  Phone,
  Mail,
  ArrowLeft,
  Sparkles,
  BookOpen,
  School,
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

export default function AllTeachersPage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [teachers, setTeachers] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [togglingId, setTogglingId] = useState(null);

  const userRole = (
    localStorage.getItem("role") ||
    sessionStorage.getItem("role") ||
    "MANAGEMENT"
  ).toUpperCase();
  const isPrincipal = userRole === "PRINCIPAL";
  const isTeacher = userRole === "TEACHER";
  const canManageTeachers = userRole === "MANAGEMENT";

  const loadTeachers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/management/teachers/");
      const d = res.data;
      const list = Array.isArray(d) ? d : d.results || [];
      setTeachers(list);
    } catch {
      toast.error("Failed to load teachers directory.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTeachers();
  }, [loadTeachers]);

  const handleToggleActive = (teacher) => {
    const userId = teacher.user_id || teacher.user?.id || teacher.id;
    if (!userId) return;

    const performToggle = async () => {
      setTogglingId(userId);
      try {
        const res = await api.post(`/users/users/${userId}/toggle-active/`);
        const newStatus = res.data?.is_active;
        toast.success(
          res.data?.message ||
            `Faculty ${teacher.first_name || teacher.username} is now ${
              newStatus ? "active" : "inactive"
            }.`
        );
        setTeachers((prev) =>
          prev.map((t) =>
            (t.user_id || t.user?.id || t.id) === userId
              ? { ...t, is_active: newStatus }
              : t
          )
        );
      } catch (err) {
        toast.error(err.response?.data?.detail || "Could not toggle teacher status.");
      } finally {
        setTogglingId(null);
      }
    };

    if (teacher.is_active !== false) {
      confirmWithToast(
        `Are you sure you want to deactivate faculty member "${teacher.first_name || teacher.username}"?`,
        performToggle,
        {
          confirmText: "Deactivate",
          description: "This educator will lose access to assignments, grading, and attendance portals until reactivated.",
        }
      );
    } else {
      performToggle();
    }
  };

  const filteredTeachers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teachers.filter((t) => {
      if (statusFilter === "active" && t.is_active === false) return false;
      if (statusFilter === "inactive" && t.is_active !== false) return false;

      if (!q) return true;
      const name = (
        t.full_name ||
        `${t.first_name || ""} ${t.last_name || ""}`.trim() ||
        t.username ||
        ""
      ).toLowerCase();
      const emp = (t.employee_id || "").toLowerCase();
      const qual = (t.qualification || "").toLowerCase();
      const email = (t.email || "").toLowerCase();

      return (
        name.includes(q) ||
        emp.includes(q) ||
        qual.includes(q) ||
        email.includes(q)
      );
    });
  }, [teachers, search, statusFilter]);

  const totalTeachers = teachers.length;
  const activeTeachers = teachers.filter((t) => t.is_active !== false).length;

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
          title={isPrincipal ? "Teaching Faculty Directory (Principal)" : "Teaching Faculty Directory"}
          subtitle="Complete registry of educators, subject allocations & class teachers"
          onOpenSidebar={() => setSidebarOpen(true)}
          actions={
            <div className="flex items-center gap-2">
              {canManageTeachers && (
                <Link
                  to="/management/register-teacher"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-linear-to-r from-emerald-600 to-teal-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:from-emerald-500 hover:to-teal-500 transition-all"
                >
                  <Plus size={14} />
                  <span>Register Faculty</span>
                </Link>
              )}
              <button
                type="button"
                onClick={loadTeachers}
                disabled={loading}
                className="flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors"
                title="Refresh Faculty"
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
              to={isPrincipal ? "/principal/dashboard" : isTeacher ? "/teacher/dashboard" : "/management/dashboard"}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-emerald-600 dark:text-slate-400 dark:hover:text-emerald-400 transition-colors"
            >
              <ArrowLeft size={14} />
              <span>Back to Dashboard</span>
            </Link>

            <div className="flex items-center gap-2 text-xs">
              <span className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60">
                {totalTeachers} Total Faculty
              </span>
              <span className="rounded-lg bg-indigo-50 dark:bg-indigo-950/40 px-2.5 py-1 font-bold text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60">
                {activeTeachers} Active
              </span>
            </div>
          </div>

          {/* Hero Banner */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="relative overflow-hidden rounded-3xl bg-linear-to-r from-slate-900 via-emerald-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl border border-slate-800"
          >
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-0.5 text-xs font-semibold text-emerald-300 border border-emerald-400/20">
                <Sparkles size={13} />
                Academic Teaching Faculty Registry
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                Full Teachers & Educators Directory
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Comprehensive profile overview of all institutional teaching faculty members. Inspect employee IDs, academic qualifications, teaching experience, assigned subjects, and class teacher designations.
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
                placeholder="Search faculty by name, employee ID, qualification, email..."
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

          {/* Faculty Cards Grid */}
          {loading ? (
            <div className="py-20 flex justify-center">
              <LoadingSpinner text="Loading faculty members..." />
            </div>
          ) : filteredTeachers.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              No faculty members match your criteria.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredTeachers.map((teacher, idx) => {
                const tName =
                  [teacher.first_name, teacher.last_name].filter(Boolean).join(" ") ||
                  teacher.username ||
                  "Faculty Member";

                const isAct = teacher.is_active !== false;
                const subjects = teacher.assigned_subjects || [];

                return (
                  <motion.div
                    key={teacher.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, delay: idx * 0.03 }}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 hover:shadow-md transition-shadow"
                  >
                    <div>
                      {/* Top Header of Card */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="flex size-11 items-center justify-center rounded-2xl bg-linear-to-tr from-emerald-600 to-teal-500 text-sm font-bold text-white shadow-md shadow-emerald-500/20">
                            {tName.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                              {tName}
                            </h3>
                            <p className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                              {teacher.employee_id || "FACULTY"}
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
                            {teacher.qualification || "Faculty Specialist"}
                          </span>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="text-[11px] text-slate-400">Experience:</span>
                          <span className="font-medium text-slate-700 dark:text-slate-200">
                            {teacher.year_of_experience ?? 0} Years
                          </span>
                        </div>

                        {teacher.contact_number && (
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] text-slate-400">Contact:</span>
                            <span className="font-mono text-slate-700 dark:text-slate-200">
                              {teacher.contact_number}
                            </span>
                          </div>
                        )}

                        {teacher.email && (
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] text-slate-400">Email:</span>
                            <span className="truncate max-w-[170px] text-slate-700 dark:text-slate-200">
                              {teacher.email}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Assigned Subjects Pills */}
                      <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                          Assigned Subjects ({subjects.length})
                        </p>
                        {subjects.length === 0 ? (
                          <p className="text-[11px] text-slate-400 italic">No subjects assigned yet</p>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {subjects.map((sub) => (
                              <span
                                key={sub.id || sub.code}
                                className="rounded-md bg-indigo-50 dark:bg-indigo-950/40 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300 border border-indigo-200/50"
                              >
                                {sub.name || sub.code}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Card Actions Footer */}
                    <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      {(canManageTeachers || isPrincipal) ? (
                        <Link
                          to="/management/subjects"
                          className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition-colors"
                        >
                          Assign Subjects
                        </Link>
                      ) : <span />}

                      {canManageTeachers && (
                        <button
                          type="button"
                          onClick={() => handleToggleActive(teacher)}
                          disabled={togglingId === (teacher.user_id || teacher.id)}
                          className={`rounded-xl px-2.5 py-1.5 text-[11px] font-semibold border transition-colors cursor-pointer ${
                            isAct
                              ? "border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900/40 dark:text-rose-400 dark:hover:bg-rose-950/40"
                              : "border-emerald-200 text-emerald-600 hover:bg-emerald-50 dark:border-emerald-900/40 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                          }`}
                        >
                          {togglingId === (teacher.user_id || teacher.id)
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
