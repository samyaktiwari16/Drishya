import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Users,
  GraduationCap,
  BookOpen,
  School,
  Library,
  ShieldCheck,
  UserCheck,
  UserX,
  Search,
  RefreshCw,
  Eye,
  Video,
  BarChart3,
  FileCheck2,
  Megaphone,
  CalendarDays,
  Lock,
  Briefcase,
  CheckCircle2,
  AlertCircle,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";

import api from "../../services/api";
import { confirmWithToast } from "../../services/confirmToast";
import {
  fetchNotices,
  getUnreadNoticeCount,
  subscribeNoticesRead,
} from "../../services/noticesApi";
import { useLenisGsap } from "../../effect/useLenisGsap";
import Sidebar from "../../components/Sidebar";
import DashboardHeader from "../../components/DashboardHeader";
import DashboardFooter from "../../components/DashboardFooter";
import Background3D from "../../components/BannerBg";
import Modal from "../../components/Modal";
import { SectionDivider } from "../../components/UIComponents";

const ROLE_TABS = [
  { key: "ALL", label: "All Users" },
  { key: "MANAGEMENT_HEAD", label: "Management Head" },
  { key: "MANAGEMENT_STAFF", label: "Management Staff" },
  { key: "TEACHER", label: "Teachers" },
  { key: "LIBRARIAN", label: "Librarians" },
  { key: "STUDENT", label: "Students" },
];

const ROLE_BADGE_STYLES = {
  MANAGEMENT: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800",
  TEACHER: "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800",
  LIBRARIAN: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
  STUDENT: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
};

function DetailRow({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-2.5 text-xs">
      <span className="font-medium text-slate-500 dark:text-slate-400 shrink-0">{label}</span>
      <span className="font-semibold text-slate-900 dark:text-white text-right break-words">
        {value === null || value === undefined || value === "" ? "—" : String(value)}
      </span>
    </div>
  );
}

export default function PrincipalDashboard() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [profile, setProfile] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [users, setUsers] = useState([]);
  const [overview, setOverview] = useState({
    classes: [],
    subjects: [],
    notices: [],
    library_books: [],
    examinations: [],
  });
  const [commonNotices, setCommonNotices] = useState([]);
  const [, setNoticeTick] = useState(0);

  // Filters & Modal
  const [roleTab, setRoleTab] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [selectedUser, setSelectedUser] = useState(null);
  const [togglingUserId, setTogglingUserId] = useState(null);

  const pageRef = useRef(null);

  useEffect(() => subscribeNoticesRead(() => setNoticeTick((t) => t + 1)), []);

  const applyLoadedData = useCallback((results) => {
    const [profRes, dashRes, usersRes, overRes, noticeRes] = results;
    const failures = [];
    if (profRes.status === "fulfilled") {
      setProfile(profRes.value.data);
    } else {
      failures.push(profRes.reason?.response?.data?.detail || `Profile (${profRes.reason?.response?.status || "network error"})`);
    }
    if (dashRes.status === "fulfilled") {
      setDashboard(dashRes.value.data);
    } else {
      failures.push(dashRes.reason?.response?.data?.detail || `Dashboard (${dashRes.reason?.response?.status || "network error"})`);
    }
    if (usersRes.status === "fulfilled") {
      setUsers(Array.isArray(usersRes.value.data?.results) ? usersRes.value.data.results : []);
    } else {
      failures.push(usersRes.reason?.response?.data?.detail || `Users (${usersRes.reason?.response?.status || "network error"})`);
    }
    if (overRes.status === "fulfilled" && overRes.value.data) {
      setOverview({
        classes: overRes.value.data.classes || [],
        subjects: overRes.value.data.subjects || [],
        notices: overRes.value.data.notices || [],
        library_books: overRes.value.data.library_books || [],
        examinations: overRes.value.data.examinations || [],
      });
    } else if (overRes.status === "rejected") {
      failures.push(overRes.reason?.response?.data?.detail || `Overview (${overRes.reason?.response?.status || "network error"})`);
    }
    if (noticeRes.status === "fulfilled") {
      const nd = noticeRes.value.data;
      setCommonNotices(Array.isArray(nd) ? nd : nd?.results || []);
    }
    if (failures.length > 0) {
      setLoadError(failures[0]);
    }
  }, []);

  const fetchAllRequests = () =>
    Promise.allSettled([
      api.get("/principal/profile/"),
      api.get("/principal/dashboard/"),
      api.get("/principal/users/"),
      api.get("/principal/overview/"),
      fetchNotices("/users/notices/"),
    ]);

  const handleRefresh = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const results = await fetchAllRequests();
      applyLoadedData(results);
    } catch {
      setLoadError("Unable to load Principal command center data.");
      toast.error("Unable to load Principal command center data.");
    } finally {
      setLoading(false);
    }
  }, [applyLoadedData]);

  useEffect(() => {
    let cancelled = false;
    fetchAllRequests()
      .then((results) => {
        if (!cancelled) applyLoadedData(results);
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError("Unable to load Principal command center data.");
          toast.error("Unable to load Principal command center data.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [applyLoadedData]);

  useLenisGsap(pageRef, [loading, roleTab, users.length]);

  const unreadNoticeCount = getUnreadNoticeCount(commonNotices);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleTab === "MANAGEMENT_HEAD" && !(u.role === "MANAGEMENT" && u.management_level === "HEAD")) {
        return false;
      }
      if (roleTab === "MANAGEMENT_STAFF" && !(u.role === "MANAGEMENT" && u.management_level === "STAFF")) {
        return false;
      }
      if (["TEACHER", "LIBRARIAN", "STUDENT"].includes(roleTab) && u.role !== roleTab) {
        return false;
      }
      if (statusFilter === "ACTIVE" && !u.is_active) return false;
      if (statusFilter === "INACTIVE" && u.is_active) return false;
      if (q) {
        const hay = `${u.username} ${u.full_name} ${u.email} ${u.employee_id || ""} ${u.admission_number || ""} ${u.role_label || ""} ${u.class_section_name || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, roleTab, statusFilter, search]);

  const handleToggleActive = async (target) => {
    const nextState = !target.is_active;
    const actionWord = nextState ? "Activate" : "Deactivate";

    confirmWithToast(
      `${actionWord} ${target.full_name} (${target.role_label})?`,
      async () => {
        setTogglingUserId(target.id);
        try {
          const res = await api.post(`/principal/users/${target.id}/toggle-active/`, {
            is_active: nextState,
          });
          toast.success(res.data?.detail || `User ${nextState ? "activated" : "deactivated"}.`);
          const updated = res.data?.user;
          if (updated) {
            setUsers((prev) => prev.map((u) => (u.id === target.id ? updated : u)));
            if (selectedUser?.id === target.id) setSelectedUser(updated);
          }
          // Refresh KPI counters
          const dashRes = await api.get("/principal/dashboard/").catch(() => null);
          if (dashRes?.data) setDashboard(dashRes.data);
        } catch (err) {
          toast.error(err.response?.data?.detail || `Failed to ${actionWord.toLowerCase()} user.`);
        } finally {
          setTogglingUserId(null);
        }
      },
      {
        confirmText: actionWord,
        description: nextState
          ? "This user will regain access to their Drishya portal immediately."
          : "This user will be blocked from signing in until reactivated.",
      }
    );
  };

  const userCounts = dashboard?.users;
  const academics = dashboard?.academics;
  const library = dashboard?.library;
  const attendance = dashboard?.attendance;

  return (
    <div ref={pageRef} className="flex min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
      <Sidebar role="PRINCIPAL" isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 min-w-0 flex flex-col">
        <DashboardHeader
          title="Principal Command Center"
          subtitle="Complete institutional oversight & universal user access control"
          onOpenSidebar={() => setSidebarOpen(true)}
          unreadNoticeCount={unreadNoticeCount}
          actions={
            <div className="flex items-center gap-2">
              <Link
                to="/principal/meetings"
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 px-3 py-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300 border border-sky-200/70 dark:border-sky-800/70 hover:bg-sky-100 transition-colors"
              >
                <Video size={14} />
                <span className="hidden sm:inline">Conduct Meeting</span>
              </Link>
              <Link
                to="/principal/attendance"
                className="hidden md:inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/70 hover:bg-indigo-100 transition-colors"
              >
                <UserCheck size={14} />
                <span>Attendance</span>
              </Link>
              <button
                type="button"
                onClick={handleRefresh}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                <RefreshCw size={13} className={loading ? "animate-spin text-emerald-500" : ""} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            </div>
          }
        />

        <main className="flex-1 space-y-6 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {loadError && (
            <div
              role="alert"
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-700 dark:text-rose-300"
            >
              <div className="flex items-center gap-2">
                <AlertCircle size={16} className="shrink-0" />
                <span>{loadError}</span>
              </div>
              <button
                type="button"
                onClick={handleRefresh}
                className="self-start sm:self-auto rounded-lg bg-rose-600 px-3 py-1 font-bold text-white hover:bg-rose-500 cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {/* Hero Banner */}
          <div className="gsap-fade-out relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-950 via-emerald-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl border border-emerald-900/40">
            <Background3D color="#10b981" accent="#38bdf8" intensity={10} className="z-0" />
            <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-0.5 text-xs font-semibold text-emerald-300 border border-emerald-400/30">
                    <ShieldCheck size={13} />
                    Principal • Full Campus Authority
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200 border border-amber-400/30">
                    <Lock size={11} />
                    Password Protected
                  </span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                  Welcome, {profile?.full_name || profile?.username || "Principal"}
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  View complete institutional records across Management Head, Management Staff, Teachers, Librarians, and Students—and activate or deactivate any account from one console.
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5 shrink-0">
                <Link
                  to="/principal/examinations"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 shadow-lg shadow-emerald-600/25 transition-colors"
                >
                  <BarChart3 size={15} />
                  Academic Analytics
                </Link>
                <Link
                  to="/principal/ai-timetable"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/20 transition-colors"
                >
                  <CalendarDays size={15} />
                  AI Timetable
                </Link>
                <Link
                  to="/principal/library"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/20 transition-colors"
                >
                  <Library size={15} />
                  Library Stock
                </Link>
              </div>
            </div>
          </div>

          <SectionDivider />

          {/* KPI Grid */}
          <section className="gsap-stagger-group grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="gsap-stagger-item rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Management</span>
                <Briefcase size={18} className="text-indigo-500" />
              </div>
              <p className="mt-2.5 text-3xl font-black text-slate-900 dark:text-white">
                {loading ? "—" : (userCounts?.management_head?.total || 0) + (userCounts?.management_staff?.total || 0)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                Head: <strong>{userCounts?.management_head?.total ?? 0}</strong> • Staff: <strong>{userCounts?.management_staff?.total ?? 0}</strong>
              </p>
            </div>

            <div className="gsap-stagger-item rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Teachers</span>
                <Users size={18} className="text-teal-500" />
              </div>
              <p className="mt-2.5 text-3xl font-black text-slate-900 dark:text-white">
                {loading ? "—" : userCounts?.teachers?.total ?? 0}
              </p>
              <p className="mt-1.5 text-xs text-teal-600 dark:text-teal-400 font-medium">
                {userCounts?.teachers?.active ?? 0} Active faculty
              </p>
            </div>

            <div className="gsap-stagger-item rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Librarians</span>
                <BookOpen size={18} className="text-amber-500" />
              </div>
              <p className="mt-2.5 text-3xl font-black text-slate-900 dark:text-white">
                {loading ? "—" : userCounts?.librarians?.total ?? 0}
              </p>
              <p className="mt-1.5 text-xs text-amber-600 dark:text-amber-400 font-medium">
                {library?.total_copies ?? 0} Books ({library?.issued_copies ?? 0} issued)
              </p>
            </div>

            <div className="gsap-stagger-item rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Students</span>
                <GraduationCap size={18} className="text-emerald-500" />
              </div>
              <p className="mt-2.5 text-3xl font-black text-slate-900 dark:text-white">
                {loading ? "—" : userCounts?.students?.total ?? 0}
              </p>
              <p className="mt-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                {userCounts?.students?.active ?? 0} Active scholars
              </p>
            </div>
          </section>

          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Active / Inactive Users</p>
                <p className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                  <span className="text-emerald-600 dark:text-emerald-400">{userCounts?.active ?? 0}</span>
                  {" / "}
                  <span className="text-rose-600 dark:text-rose-400">{userCounts?.inactive ?? 0}</span>
                </p>
              </div>
              <ShieldCheck size={20} className="text-emerald-500" />
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Classes & Subjects</p>
                <p className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                  {academics?.total_classes ?? 0} / {academics?.total_subjects ?? 0}
                </p>
              </div>
              <School size={20} className="text-sky-500" />
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Tests & Assignments</p>
                <p className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                  {academics?.total_tests ?? 0} / {academics?.total_assignments ?? 0}
                </p>
              </div>
              <FileCheck2 size={20} className="text-violet-500" />
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Attendance Rate</p>
                <p className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                  {attendance?.attendance_percentage != null ? `${attendance.attendance_percentage}%` : "—"}
                </p>
              </div>
              <UserCheck size={20} className="text-teal-500" />
            </div>
          </section>

          <SectionDivider />

          {/* Universal User Control Console */}
          <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Users size={20} className="text-emerald-600 dark:text-emerald-400" />
                  Universal User Directory & Access Control
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Inspect full profiles and activate or deactivate Management Head, Management Staff, Teachers, Librarians, and Students.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[220px]">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name, ID, email..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-2 pl-9 pr-3 text-xs outline-none focus:border-emerald-500"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-semibold outline-none focus:border-emerald-500"
                >
                  <option value="ALL">All Status</option>
                  <option value="ACTIVE">Active Only</option>
                  <option value="INACTIVE">Inactive Only</option>
                </select>
              </div>
            </div>

            {/* Role Filter Tabs */}
            <div className="flex flex-wrap gap-2">
              {ROLE_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setRoleTab(tab.key)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    roleTab === tab.key
                      ? "bg-emerald-600 text-white shadow-xs"
                      : "border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Users Table */}
            <div className="overflow-x-auto">
              {loading ? (
                <p className="py-10 text-center text-xs text-slate-400">Loading all institutional users...</p>
              ) : filteredUsers.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400">No users match your current filter.</p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[11px]">
                      <th className="py-3 pr-4 font-bold">User</th>
                      <th className="py-3 px-3 font-bold">Role</th>
                      <th className="py-3 px-3 font-bold">ID / Class</th>
                      <th className="py-3 px-3 font-bold">Contact</th>
                      <th className="py-3 px-3 font-bold">Status</th>
                      <th className="py-3 pl-3 text-right font-bold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredUsers.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-3 min-w-[200px]">
                            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-xs font-bold text-white">
                              {(u.full_name || u.username || "U").charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 dark:text-white truncate">{u.full_name}</p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                @{u.username} {u.email ? `• ${u.email}` : ""}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                              ROLE_BADGE_STYLES[u.role] || "bg-slate-100 text-slate-700 border-slate-200"
                            }`}
                          >
                            {u.role_label}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {u.role === "STUDENT"
                            ? `${u.admission_number || "—"} • ${u.class_section_name || "Unassigned"}`
                            : u.employee_id || "—"}
                        </td>
                        <td className="py-3 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {u.contact_number || "—"}
                        </td>
                        <td className="py-3 px-3">
                          {u.is_active ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 size={11} />
                              Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                              <AlertCircle size={11} />
                              Inactive
                            </span>
                          )}
                        </td>
                        <td className="py-3 pl-3">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedUser(u)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                            >
                              <Eye size={12} />
                              Details
                            </button>
                            <button
                              type="button"
                              disabled={togglingUserId === u.id}
                              onClick={() => handleToggleActive(u)}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors cursor-pointer disabled:opacity-50 ${
                                u.is_active
                                  ? "bg-rose-600 hover:bg-rose-500"
                                  : "bg-emerald-600 hover:bg-emerald-500"
                              }`}
                            >
                              {u.is_active ? <UserX size={12} /> : <UserCheck size={12} />}
                              {u.is_active ? "Deactivate" : "Activate"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>

          <SectionDivider />

          {/* Classes, Library, Exams & Notices Snapshot */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Classes */}
            <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <School size={18} className="text-emerald-600" />
                  Class Sections & Class Teachers
                </h3>
                <Link to="/principal/students-directory" className="text-xs font-semibold text-emerald-600 hover:underline inline-flex items-center gap-1">
                  Students <ChevronRight size={13} />
                </Link>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {overview.classes.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">No class sections created yet.</p>
                ) : (
                  overview.classes.map((c) => (
                    <div key={c.id} className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-2.5 text-xs">
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">{c.name}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Class Teacher: {c.class_teacher_name}
                        </p>
                      </div>
                      <span className="rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/60 dark:border-emerald-800 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                        {c.student_count} students
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Library Stock */}
            <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Library size={18} className="text-amber-600" />
                  Library Books & Quantities
                </h3>
                <Link to="/principal/library" className="text-xs font-semibold text-amber-600 hover:underline inline-flex items-center gap-1">
                  Full Catalog <ChevronRight size={13} />
                </Link>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {overview.library_books.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">No library books cataloged yet.</p>
                ) : (
                  overview.library_books.slice(0, 10).map((b) => (
                    <div key={b.id} className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-2.5 text-xs">
                      <div className="min-w-0 pr-3">
                        <p className="font-bold text-slate-900 dark:text-white truncate">{b.title}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {b.author} {b.shelf_number ? `• Shelf ${b.shelf_number}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        {b.available_copies}/{b.total_copies} avail
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Examinations */}
            <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <FileCheck2 size={18} className="text-teal-600" />
                  Examinations & Tests
                </h3>
                <Link to="/principal/examinations" className="text-xs font-semibold text-teal-600 hover:underline inline-flex items-center gap-1">
                  Analytics <ChevronRight size={13} />
                </Link>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {overview.examinations.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">No examinations scheduled yet.</p>
                ) : (
                  overview.examinations.slice(0, 10).map((t) => (
                    <div key={t.id} className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-2.5 text-xs">
                      <div className="min-w-0 pr-3">
                        <p className="font-bold text-slate-900 dark:text-white truncate">{t.title}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {t.class_section} • {t.subject} • {t.teacher_name}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-md bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 px-2 py-0.5 text-[10px] font-bold text-teal-700 dark:text-teal-300">
                        {t.status}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Campus Notices */}
            <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Megaphone size={18} className="text-indigo-600" />
                  School Notices & Circulars
                </h3>
                <Link to="/notices" className="text-xs font-semibold text-indigo-600 hover:underline inline-flex items-center gap-1">
                  All Notices <ChevronRight size={13} />
                </Link>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {overview.notices.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">No notices published yet.</p>
                ) : (
                  overview.notices.slice(0, 8).map((n) => (
                    <div key={n.id} className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-bold text-slate-900 dark:text-white truncate">{n.title}</p>
                        <span className="text-[10px] font-semibold text-slate-400">#{n.id}</span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">{n.description}</p>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </main>

        <DashboardFooter role="PRINCIPAL" />
      </div>

      {/* Full User Details Modal */}
      <Modal
        isOpen={Boolean(selectedUser)}
        onClose={() => setSelectedUser(null)}
        title={selectedUser ? `${selectedUser.full_name} (${selectedUser.role_label})` : "User Details"}
        subtitle={selectedUser ? `@${selectedUser.username} • ${selectedUser.email || "No email"}` : ""}
        maxWidth="max-w-2xl"
      >
        {selectedUser && (
          <div className="space-y-4">
            <div className="grid gap-2.5 sm:grid-cols-2">
              <DetailRow label="Role" value={selectedUser.role_label} />
              <DetailRow label="Account Status" value={selectedUser.is_active ? "Active" : "Inactive"} />
              <DetailRow label="Username" value={selectedUser.username} />
              <DetailRow label="Email" value={selectedUser.email} />
              {selectedUser.role === "STUDENT" ? (
                <>
                  <DetailRow label="Admission Number" value={selectedUser.admission_number} />
                  <DetailRow label="Admission Date" value={selectedUser.admission_date} />
                  <DetailRow label="Class & Section" value={selectedUser.class_section_name} />
                  <DetailRow label="Class Teacher" value={selectedUser.class_teacher_name} />
                  <DetailRow label="Emergency Contact" value={selectedUser.emergency_contact_number} />
                </>
              ) : (
                <>
                  <DetailRow label="Employee ID" value={selectedUser.employee_id} />
                  <DetailRow label="Joining Date" value={selectedUser.joining_date} />
                  <DetailRow label="Qualification" value={selectedUser.qualification} />
                  <DetailRow label="Experience (yrs)" value={selectedUser.year_of_experience} />
                </>
              )}
              <DetailRow label="Contact Number" value={selectedUser.contact_number} />
              <DetailRow label="Gender" value={selectedUser.gender} />
              <DetailRow label="Date of Birth" value={selectedUser.dob} />
              <DetailRow label="Blood Group" value={selectedUser.blood_group} />
              <DetailRow label="Father's Name" value={selectedUser.father_name} />
              <DetailRow label="Mother's Name" value={selectedUser.mother_name} />
            </div>

            <DetailRow label="Address" value={selectedUser.address} />

            {selectedUser.role === "TEACHER" && (
              <div className="grid gap-2.5 sm:grid-cols-2">
                <DetailRow
                  label="Assigned Subjects"
                  value={(selectedUser.assigned_subjects || []).join(", ") || "None"}
                />
                <DetailRow
                  label="Assigned Classes"
                  value={(selectedUser.assigned_classes || []).join(", ") || "None"}
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                disabled={togglingUserId === selectedUser.id}
                onClick={() => handleToggleActive(selectedUser)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50 ${
                  selectedUser.is_active
                    ? "bg-rose-600 hover:bg-rose-500"
                    : "bg-emerald-600 hover:bg-emerald-500"
                }`}
              >
                {selectedUser.is_active ? <UserX size={14} /> : <UserCheck size={14} />}
                {selectedUser.is_active ? "Deactivate User" : "Activate User"}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
