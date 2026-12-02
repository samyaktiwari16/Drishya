import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { useLenisGsap } from "../../effect/useLenisGsap";
import {
  School,
  Users,
  GraduationCap,
  ArrowLeft,
  Search,
  UserCheck,
  RefreshCw,
  Plus,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  Phone,
  Mail,
  ArrowUpDown,
  Filter,
  CheckCircle2,
  XCircle,
  ExternalLink,
  BookOpen,
  CalendarDays,
  Layers,
} from "lucide-react";
import { toast } from "sonner";
import { confirmWithToast } from "../../services/confirmToast";
import api from "../../services/api";
import Sidebar from "../../components/Sidebar";
import DashboardHeader from "../../components/DashboardHeader";
import DashboardFooter from "../../components/DashboardFooter";
import { LoadingSpinner } from "../../components/UIComponents";

export default function ClassSectionStudentsPage() {
  const { classId } = useParams();
  const navigate = useNavigate();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [classSection, setClassSection] = useState(null);
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [classTeacher, setClassTeacher] = useState(null);
  const [togglingId, setTogglingId] = useState(null);
  const pageRef = useRef(null);

  // Search, filter, and sort state
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("roll"); // 'roll', 'name', 'admission'
  const [sortOrder, setSortOrder] = useState("asc");

  const userRole = (
    localStorage.getItem("role") ||
    sessionStorage.getItem("role") ||
    "MANAGEMENT"
  ).toUpperCase();
  const isPrincipal = userRole === "PRINCIPAL";
  const isTeacher = userRole === "TEACHER";
  const canManageStudents = userRole === "MANAGEMENT";
  const canRegisterStudent = !isTeacher && (isPrincipal || userRole === "MANAGEMENT");

  const directoryUrl = isPrincipal
    ? "/principal/students-directory"
    : isTeacher
    ? "/teacher/students-directory"
    : "/management/students-directory";

  const dashboardUrl = isPrincipal
    ? "/principal/dashboard"
    : isTeacher
    ? "/teacher/dashboard"
    : "/management/dashboard";

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const studentsEndpoint = isTeacher ? "/teacher/students/" : "/management/students/";
      const [clsRes, stuRes, tchRes] = await Promise.allSettled([
        api.get("/management/class-sections/"),
        api.get(studentsEndpoint),
        api.get("/management/teachers/"),
      ]);

      const getItems = (res) => {
        if (res.status !== "fulfilled") return [];
        const d = res.value.data;
        if (Array.isArray(d)) return d;
        if (Array.isArray(d?.results)) return d.results;
        return [];
      };

      const clsList = getItems(clsRes);
      const stuList = getItems(stuRes);
      const tchList = getItems(tchRes);

      setTeachers(tchList);

      // Find current class section
      const targetClass = clsList.find((c) => String(c.id) === String(classId));
      if (targetClass) {
        setClassSection(targetClass);
        // Find assigned class teacher
        if (targetClass.class_teacher) {
          const tch = tchList.find((t) => t.id === targetClass.class_teacher);
          setClassTeacher(tch || null);
        }
      }

      // Filter all students belonging to this class section
      const classStudents = stuList.filter(
        (s) => String(s.class_section) === String(classId)
      );
      setStudents(classStudents);
    } catch {
      toast.error("Failed to load class section students.");
    } finally {
      setLoading(false);
    }
  }, [classId, isTeacher]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Toggle student active status
  const handleToggleActive = (student) => {
    const userId = student.user_id || student.user?.id || student.id;
    if (!userId) return;

    const performToggle = async () => {
      setTogglingId(userId);
      try {
        const res = await api.post(`/users/users/${userId}/toggle-active/`);
        const newStatus = res.data?.is_active;
        toast.success(
          res.data?.message ||
            `Student ${student.full_name || student.username} is now ${
              newStatus ? "active" : "inactive"
            }.`
        );
        setStudents((prev) =>
          prev.map((s) =>
            (s.user_id || s.user?.id || s.id) === userId
              ? { ...s, is_active: newStatus }
              : s
          )
        );
      } catch (err) {
        toast.error(err.response?.data?.detail || "Could not toggle student status.");
      } finally {
        setTogglingId(null);
      }
    };

    if (student.is_active !== false) {
      confirmWithToast(
        `Are you sure you want to deactivate student "${student.full_name || student.username}"?`,
        performToggle,
        {
          confirmText: "Deactivate",
          description: "This scholar will not be able to log in to access classes or tests until reactivated.",
        }
      );
    } else {
      performToggle();
    }
  };

  // Filtered & Sorted student roster
  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    let result = students.filter((s) => {
      // Status filter
      if (statusFilter === "active" && s.is_active === false) return false;
      if (statusFilter === "inactive" && s.is_active !== false) return false;

      // Search query
      if (!q) return true;
      const fullName = (
        s.full_name ||
        s.user_full_name ||
        `${s.first_name || ""} ${s.last_name || ""}`
      ).toLowerCase();
      const username = (s.username || s.user?.username || "").toLowerCase();
      const admission = (s.admission_number || "").toLowerCase();
      const roll = (s.roll_number || "").toLowerCase();
      const parent = (s.father_name || s.mother_name || "").toLowerCase();
      const phone = (s.contact_number || s.phone || "").toLowerCase();

      return (
        fullName.includes(q) ||
        username.includes(q) ||
        admission.includes(q) ||
        roll.includes(q) ||
        parent.includes(q) ||
        phone.includes(q)
      );
    });

    // Sort result
    result.sort((a, b) => {
      let valA, valB;
      if (sortBy === "name") {
        valA = (a.full_name || a.username || "").toLowerCase();
        valB = (b.full_name || b.username || "").toLowerCase();
      } else if (sortBy === "admission") {
        valA = a.admission_number || "";
        valB = b.admission_number || "";
      } else {
        // Roll number default
        const numA = parseInt(a.roll_number, 10);
        const numB = parseInt(b.roll_number, 10);
        if (!isNaN(numA) && !isNaN(numB)) {
          return sortOrder === "asc" ? numA - numB : numB - numA;
        }
        valA = a.roll_number || "";
        valB = b.roll_number || "";
      }

      if (valA < valB) return sortOrder === "asc" ? -1 : 1;
      if (valA > valB) return sortOrder === "asc" ? 1 : -1;
      return 0;
    });

    return result;
  }, [students, search, statusFilter, sortBy, sortOrder]);

  const activeCount = useMemo(
    () => students.filter((s) => s.is_active !== false).length,
    [students]
  );
  const inactiveCount = students.length - activeCount;

  const classTitle = classSection
    ? `Class ${classSection.standard} - Section ${classSection.section}`
    : `Class Section #${classId}`;

  const teacherDisplayName =
    classTeacher?.full_name ||
    (classTeacher
      ? `${classTeacher.first_name || ""} ${classTeacher.last_name || ""}`.trim() ||
        classTeacher.username
      : classSection?.class_teacher_name || "Unassigned Faculty");

  useLenisGsap(pageRef, [loading, filteredStudents.length, sortBy, sortOrder, statusFilter, search]);

  return (
    <div ref={pageRef} className="flex min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
      <Sidebar
        role={userRole}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Navbar */}
        <DashboardHeader
          title={classTitle}
          subtitle="Complete Enrolled Class Section Student Roster (All Students)"
          onOpenSidebar={() => setSidebarOpen(true)}
          actions={
            <div className="flex items-center gap-2">
              {canRegisterStudent && (
                <Link
                  to={`/management/register-student?class_section=${classId}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-linear-to-r from-emerald-600 to-teal-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:from-emerald-500 hover:to-teal-500 transition-all"
                >
                  <Plus size={14} />
                  <span>Admit to this Class</span>
                </Link>
              )}
              <button
                type="button"
                onClick={loadData}
                disabled={loading}
                className="flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors"
                title="Refresh Roster"
              >
                <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
              </button>
            </div>
          }
        />

        {/* Content Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {/* Breadcrumb Navigation */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <Link
                to={directoryUrl}
                className="inline-flex items-center gap-1.5 font-semibold text-slate-500 hover:text-emerald-600 dark:text-slate-400 dark:hover:text-emerald-400 transition-colors"
              >
                <ArrowLeft size={14} />
                <span>Back to Student Directory</span>
              </Link>
              <span className="text-slate-300 dark:text-slate-700">/</span>
              <span className="font-bold text-slate-900 dark:text-white">
                {classTitle} Roster
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60">
                {students.length} Total Enrolled
              </span>
              <span className="rounded-lg bg-teal-50 dark:bg-teal-950/40 px-2.5 py-1 font-bold text-teal-700 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800/60">
                {activeCount} Active
              </span>
              {inactiveCount > 0 && (
                <span className="rounded-lg bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1 font-bold text-rose-700 dark:text-rose-300 border border-rose-200/60 dark:border-rose-800/60">
                  {inactiveCount} Inactive
                </span>
              )}
            </div>
          </div>

          {/* Hero Banner with GSAP Scroll-Triggered Fade Out & Parallax */}
          <div className="gsap-fade-out relative overflow-hidden rounded-3xl bg-linear-to-r from-slate-900 via-emerald-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl border border-slate-800">
            <div data-speed="-30" className="gsap-parallax absolute right-0 top-0 -mt-10 -mr-10 size-64 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />
            <div data-speed="25" className="gsap-parallax absolute left-1/3 bottom-0 -mb-10 size-52 rounded-full bg-teal-500/15 blur-3xl pointer-events-none" />
            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2.5 max-w-2xl">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-0.5 text-xs font-semibold text-emerald-300 border border-emerald-400/20">
                  <Sparkles size={13} />
                  Dedicated Class Section View • All Students
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                  {classTitle}
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Viewing the comprehensive, unconstrained student roster for this class section. All {students.length} scholars are listed below with their academic identifiers and enrollment status.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-300">
                  <div className="inline-flex items-center gap-1.5 bg-white/10 px-3 py-1 rounded-xl">
                    <UserCheck size={14} className="text-emerald-400" />
                    <span>
                      Class Teacher: <strong className="text-white">{teacherDisplayName}</strong>
                    </span>
                  </div>
                  {classSection?.room_number && (
                    <div className="inline-flex items-center gap-1.5 bg-white/10 px-3 py-1 rounded-xl">
                      <School size={14} className="text-teal-400" />
                      <span>
                        Room: <strong className="text-white">{classSection.room_number}</strong>
                      </span>
                    </div>
                  )}
                  {classSection?.capacity && (
                    <div className="inline-flex items-center gap-1.5 bg-white/10 px-3 py-1 rounded-xl">
                      <Users size={14} className="text-indigo-400" />
                      <span>
                        Capacity: <strong className="text-white">{students.length} / {classSection.capacity}</strong>
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-3 shrink-0">
                <Link
                  to={directoryUrl}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/20 transition-colors"
                >
                  <Layers size={14} />
                  <span>All Classes Directory</span>
                </Link>
                {canManageStudents && (
                  <Link
                    to="/management/classes"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors"
                  >
                    <School size={14} />
                    <span>Manage Section Settings</span>
                  </Link>
                )}
              </div>
            </div>
          </div>

          {/* Search, Filter & Sort Controls with Parallax Reveal */}
          <div data-offset="24" className="gsap-parallax-reveal flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                placeholder="Search by student name, roll number, admission no, or parent..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white dark:focus:border-emerald-500 dark:focus:bg-slate-900"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Status Filter */}
              <div className="flex items-center gap-1.5 text-xs">
                <Filter size={14} className="text-slate-400" />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="custom-select rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
                >
                  <option value="all">All Statuses ({students.length})</option>
                  <option value="active">Active Only ({activeCount})</option>
                  <option value="inactive">Inactive Only ({inactiveCount})</option>
                </select>
              </div>

              {/* Sort By */}
              <div className="flex items-center gap-1.5 text-xs">
                <ArrowUpDown size={14} className="text-slate-400" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="custom-select rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
                >
                  <option value="roll">Sort: Roll Number</option>
                  <option value="name">Sort: Student Name</option>
                  <option value="admission">Sort: Admission No</option>
                </select>

                <button
                  type="button"
                  onClick={() => setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  title={`Order: ${sortOrder === "asc" ? "Ascending" : "Descending"}`}
                >
                  {sortOrder === "asc" ? "ASC ↑" : "DESC ↓"}
                </button>
              </div>
            </div>
          </div>

          {/* Student Roster Table */}
          {loading ? (
            <div className="py-20 flex justify-center">
              <LoadingSpinner text={`Loading complete roster for ${classTitle}...`} />
            </div>
          ) : filteredStudents.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center shadow-xs">
              <div className="mx-auto size-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 mb-3">
                <Users size={24} />
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                No students found in {classTitle}
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {search || statusFilter !== "all"
                  ? "No students match your filter criteria. Try resetting the search or status filter."
                  : "No students are currently enrolled in this class section."}
              </p>
              <div className="mt-4 flex items-center justify-center gap-3">
                {(search || statusFilter !== "all") && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setStatusFilter("all");
                    }}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                  >
                    Reset Filters
                  </button>
                )}
                {canRegisterStudent && (
                  <Link
                    to={`/management/register-student?class_section=${classId}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-500 transition-colors"
                  >
                    <Plus size={14} />
                    <span>Admit New Student</span>
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className="gsap-reveal overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Enrolled Students Roster</span>
                    <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60">
                      Showing All {filteredStudents.length} of {students.length}
                    </span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Complete enrollment register for {classTitle}.
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-800/30 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4 w-12 text-center">#</th>
                      <th className="py-3 px-4">Student</th>
                      <th className="py-3 px-4">Admission No.</th>
                      <th className="py-3 px-4">Roll No.</th>
                      <th className="py-3 px-4">Parents / Guardian</th>
                      <th className="py-3 px-4">Contact Phone</th>
                      <th className="py-3 px-4">Status</th>
                      {!isTeacher && <th className="py-3 px-4 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
                    {filteredStudents.map((stu, index) => {
                      const sName =
                        stu.full_name ||
                        stu.user_full_name ||
                        [stu.first_name, stu.last_name].filter(Boolean).join(" ") ||
                        stu.username ||
                        "Student";

                      const isStuActive = stu.is_active !== false;

                      return (
                        <tr
                          key={stu.id}
                          className="gsap-batch-item hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-3.5 px-4 text-center text-slate-400 font-mono text-[11px]">
                            {index + 1}
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <div className="flex size-9 items-center justify-center rounded-xl bg-linear-to-tr from-emerald-500 to-teal-600 text-xs font-bold text-white shadow-xs">
                                {sName.charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <p className="font-bold text-slate-900 dark:text-white">
                                  {sName}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  @{stu.username || stu.user?.username}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 font-mono font-semibold text-slate-700 dark:text-slate-300">
                            {stu.admission_number || "—"}
                          </td>

                          <td className="py-3.5 px-4 font-semibold text-slate-800 dark:text-slate-200">
                            {stu.roll_number || "—"}
                          </td>

                          <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400">
                            <p className="truncate max-w-[180px]">
                              {stu.father_name || stu.mother_name || "—"}
                            </p>
                          </td>

                          <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400">
                            {stu.contact_number || stu.phone || "—"}
                          </td>

                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                isStuActive
                                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/60"
                                  : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200/60"
                              }`}
                            >
                              <span
                                className={`size-1.5 rounded-full ${
                                  isStuActive ? "bg-emerald-500" : "bg-rose-500"
                                }`}
                              />
                              {isStuActive ? "Active" : "Inactive"}
                            </span>
                          </td>

                          {canManageStudents && (
                            <td className="py-3.5 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => handleToggleActive(stu)}
                                disabled={togglingId === (stu.user_id || stu.id)}
                                className={`rounded-lg px-3 py-1 text-[11px] font-semibold border transition-colors cursor-pointer ${
                                  isStuActive
                                    ? "border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900/40 dark:text-rose-400 dark:hover:bg-rose-950/40"
                                    : "border-emerald-200 text-emerald-600 hover:bg-emerald-50 dark:border-emerald-900/40 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                                }`}
                              >
                                {togglingId === (stu.user_id || stu.id)
                                  ? "Updating..."
                                  : isStuActive
                                  ? "Deactivate"
                                  : "Activate"}
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Table Footer Summary */}
              <div className="p-4 bg-slate-50/60 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>
                  Showing all <strong className="text-slate-900 dark:text-white">{filteredStudents.length}</strong> students enrolled in {classTitle}.
                </span>
                <Link
                  to={directoryUrl}
                  className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  Return to Full Student Directory →
                </Link>
              </div>
            </div>
          )}
        </main>

        {/* Slowly text appearing dashboard footer */}
        <DashboardFooter role={userRole} />
      </div>
    </div>
  );
}
