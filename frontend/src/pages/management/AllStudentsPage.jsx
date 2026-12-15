import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useLenisGsap, ScrollTrigger } from "../../effect/useLenisGsap";
import {
  GraduationCap,
  Users,
  School,
  Search,
  ChevronDown,
  UserCheck,
  Plus,
  RefreshCw,
  Phone,
  Mail,
  ShieldAlert,
  ArrowLeft,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { confirmWithToast } from "../../services/confirmToast";
import api from "../../services/api";
import Sidebar from "../../components/Sidebar";
import DashboardHeader from "../../components/DashboardHeader";
import DashboardFooter from "../../components/DashboardFooter";
import { LoadingSpinner } from "../../components/UIComponents";
import Background3D from "../../components/BannerBg";

export default function AllStudentsPage() {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [search, setSearch] = useState("");
  const [selectedClassFilter, setSelectedClassFilter] = useState("");
  const [selectedStatusFilter, setSelectedStatusFilter] = useState("");
  const [expandedSections, setExpandedSections] = useState({});
  const [togglingId, setTogglingId] = useState(null);
  const pageRef = useRef(null);

  const userRole = (
    localStorage.getItem("role") ||
    sessionStorage.getItem("role") ||
    "MANAGEMENT"
  ).toUpperCase();
  const isPrincipal = userRole === "PRINCIPAL";
  const isTeacher = userRole === "TEACHER";
  const canManageStudents = userRole === "MANAGEMENT";
  const canRegisterStudent = !isTeacher && (isPrincipal || userRole === "MANAGEMENT");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const studentsEndpoint = isTeacher ? "/teacher/students/" : "/management/students/";
      const [stuRes, clsRes, tchRes] = await Promise.allSettled([
        api.get(studentsEndpoint),
        api.get("/management/class-sections/"),
        api.get("/management/teachers/"),
      ]);

      const getItems = (res) => {
        if (res.status !== "fulfilled") return [];
        const d = res.value.data;
        if (Array.isArray(d)) return d;
        if (Array.isArray(d?.results)) return d.results;
        return [];
      };

      const stuList = getItems(stuRes);
      const clsList = getItems(clsRes);
      const tchList = getItems(tchRes);

      setStudents(stuList);
      setClasses(clsList);
      setTeachers(tchList);

      // Default expand all class sections on first load
      const initialExpanded = {};
      clsList.forEach((c) => {
        initialExpanded[c.id] = true;
      });
      initialExpanded["unassigned"] = true;
      setExpandedSections(initialExpanded);
    } catch {
      toast.error("Failed to load students directory.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Toggle single section open/close
  const toggleSection = (sectionId) => {
    setExpandedSections((prev) => ({
      ...prev,
      [sectionId]: !prev[sectionId],
    }));
    setTimeout(() => ScrollTrigger.refresh(), 320);
  };

  const expandAll = () => {
    const updated = {};
    classes.forEach((c) => {
      updated[c.id] = true;
    });
    updated["unassigned"] = true;
    setExpandedSections(updated);
    setTimeout(() => ScrollTrigger.refresh(), 320);
  };

  const collapseAll = () => {
    setExpandedSections({});
    setTimeout(() => ScrollTrigger.refresh(), 320);
  };

  // Toggle user active status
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

  // Filter students based on search and status
  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      // Status filter
      if (selectedStatusFilter === "active" && s.is_active === false) return false;
      if (selectedStatusFilter === "inactive" && s.is_active !== false) return false;

      // Class section filter
      if (selectedClassFilter) {
        if (String(s.class_section) !== String(selectedClassFilter)) return false;
      }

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
      const parentName = (s.father_name || s.mother_name || "").toLowerCase();
      const className = (s.class_section_name || "").toLowerCase();

      return (
        fullName.includes(q) ||
        username.includes(q) ||
        admission.includes(q) ||
        roll.includes(q) ||
        parentName.includes(q) ||
        className.includes(q)
      );
    });
  }, [students, search, selectedStatusFilter, selectedClassFilter]);

  // Group filtered students by Class Section
  const groupedByClass = useMemo(() => {
    const map = {};

    // Initialize all known classes
    classes.forEach((c) => {
      const teacherObj = teachers.find((t) => t.id === c.class_teacher);
      const teacherName =
        c.class_teacher_name ||
        (teacherObj
          ? `${teacherObj.first_name || ""} ${teacherObj.last_name || ""}`.trim() ||
            teacherObj.username
          : "Unassigned");

      map[c.id] = {
        classInfo: c,
        className: `${c.standard} - ${c.section}`,
        classTeacherName: teacherName,
        students: [],
      };
    });

    const unassigned = [];

    filteredStudents.forEach((student) => {
      const cId = student.class_section;
      if (cId && map[cId]) {
        map[cId].students.push(student);
      } else {
        unassigned.push(student);
      }
    });

    const groupsList = Object.values(map);

    const filteredGroups = selectedClassFilter
      ? groupsList.filter((g) => String(g.classInfo.id) === String(selectedClassFilter))
      : groupsList;

    return {
      groups: filteredGroups,
      unassigned,
    };
  }, [classes, teachers, filteredStudents, selectedClassFilter]);

  const totalStudents = students.length;

  useLenisGsap(pageRef, [
    loading,
    groupedByClass.groups.length,
    selectedClassFilter,
    selectedStatusFilter,
    search,
  ]);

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
          title={isPrincipal ? "Student Academic Directory (Principal)" : isTeacher ? "Students Directory" : "Student Directory"}
          subtitle="Comprehensive institutional enrollment grouped by Class Section"
          onOpenSidebar={() => setSidebarOpen(true)}
          actions={
            <div className="flex items-center gap-2">
              {canRegisterStudent && (
                <Link
                  to="/management/register-student"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-linear-to-r from-emerald-600 to-teal-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:from-emerald-500 hover:to-teal-500 transition-all"
                >
                  <Plus size={14} />
                  <span>Admit Student</span>
                </Link>
              )}
              <button
                type="button"
                onClick={loadData}
                disabled={loading}
                className="flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors"
                title="Refresh Students"
              >
                <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
              </button>
            </div>
          }
        />

        {/* Content Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {/* Breadcrumb / Back Navigation */}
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
                {totalStudents} Total Enrolled
              </span>
              <span className="rounded-lg bg-indigo-50 dark:bg-indigo-950/40 px-2.5 py-1 font-bold text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60">
                {classes.length} Class Sections
              </span>
            </div>
          </div>

          {/* Hero Banner with GSAP Scroll-Triggered Fade Out & Parallax Orbs */}
          <div className="gsap-fade-out relative overflow-hidden rounded-3xl bg-linear-to-r from-slate-900 via-indigo-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl border border-slate-800">
            <div data-speed="-30" className="gsap-parallax absolute right-0 top-0 -mt-10 -mr-10 size-64 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />
            <div data-speed="25" className="gsap-parallax absolute left-1/3 bottom-0 -mb-10 size-52 rounded-full bg-indigo-500/15 blur-3xl pointer-events-none" />
                <Background3D
                  color="#5b8cff"
                  accent="#a855f7"
                  intensity={2.5}
                  className="z-0"
                />
            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-0.5 text-xs font-semibold text-emerald-300 border border-emerald-400/20">
                  <Sparkles size={13} />
                  Class Section Student Roster Matrix
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                  Student Directory by Class Section
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Click on any class section to expand or collapse its student roster. View admission numbers, assigned class teachers, guardian contact numbers, and student active status.
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={expandAll}
                  className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20 transition-colors"
                >
                  Expand All Sections
                </button>
                <button
                  type="button"
                  onClick={collapseAll}
                  className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20 transition-colors"
                >
                  Collapse All
                </button>
              </div>
            </div>
          </div>

          {/* Filters & Search Toolbar with Parallax Reveal */}
          <div data-offset="24" className="gsap-parallax-reveal flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                placeholder="Search student by name, admission no, roll, parent, or class..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-slate-800 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white dark:focus:border-emerald-500"
              />
            </div>

            <div className="flex items-center gap-2">
              {/* Filter by Class Section */}
              <select
                value={selectedClassFilter}
                onChange={(e) => setSelectedClassFilter(e.target.value)}
                className="custom-select rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
              >
                <option value="">All Class Sections</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    Class {c.standard} - {c.section}
                  </option>
                ))}
              </select>

              {/* Filter by Status */}
              <select
                value={selectedStatusFilter}
                onChange={(e) => setSelectedStatusFilter(e.target.value)}
                className="custom-select rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
              >
                <option value="">All Statuses</option>
                <option value="active">Active Only</option>
                <option value="inactive">Inactive Only</option>
              </select>
            </div>
          </div>

          {/* Grouped Accordion List */}
          {loading ? (
            <div className="py-20 flex justify-center">
              <LoadingSpinner text="Loading class sections & student rosters..." />
            </div>
          ) : (
            <div className="space-y-4">
              {groupedByClass.groups.map((group) => {
                const sectionId = group.classInfo.id;
                const isExpanded = !!expandedSections[sectionId];
                const studentList = group.students;
                const studentCount = studentList.length;
                const displayedStudents = studentList.slice(0, 3);

                return (
                  <div
                    key={sectionId}
                    className="gsap-batch-item overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    {/* Accordion Header (Clickable) */}
                    <button
                      type="button"
                      onClick={() => toggleSection(sectionId)}
                      className="w-full flex items-center justify-between p-4 sm:p-5 text-left hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer select-none"
                    >
                      <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                        <div className="flex size-11 items-center justify-center rounded-2xl bg-linear-to-tr from-emerald-600 to-teal-500 text-white shadow-md shadow-emerald-500/20 shrink-0">
                          <School size={20} />
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                              Class {group.className}
                            </h2>
                            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60">
                              {studentCount} Students
                            </span>
                          </div>

                          <div className="mt-1 flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
                            <span className="inline-flex items-center gap-1 font-medium">
                              <UserCheck size={14} className="text-indigo-500" />
                              Class Teacher:{" "}
                              <strong className="text-slate-700 dark:text-slate-200">
                                {group.classTeacherName}
                              </strong>
                            </span>
                            <span>•</span>
                            <span>Standard: Grade {group.classInfo.standard}</span>
                            <span>•</span>
                            <span>Section: {group.classInfo.section}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 sm:gap-3 shrink-0 ml-3">
                        <Link
                          to={`/classes/${sectionId}/students`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-colors shadow-2xs"
                          title={`View all ${studentCount} students on dedicated separate page`}
                        >
                          <span className="hidden sm:inline">All Students Page</span>
                          <span className="sm:hidden">Full Page</span>
                          <ArrowRight size={13} />
                        </Link>
                        <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hidden md:inline">
                          {isExpanded ? "Hide Preview" : "Preview (3)"}
                        </span>
                        <div
                          className={`flex size-8 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800 text-slate-600 dark:text-slate-300 transition-transform duration-200 ${
                            isExpanded ? "rotate-180" : ""
                          }`}
                        >
                          <ChevronDown size={18} />
                        </div>
                      </div>
                    </button>

                    {/* Accordion Content with Framer Motion Animation */}
                    <AnimatePresence initial={false}>
                      {isExpanded && (
                        <motion.div
                          key="content"
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.28, ease: "easeInOut" }}
                          className="overflow-hidden border-t border-slate-100 dark:border-slate-800"
                        >
                          {studentList.length === 0 ? (
                            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                              No students found in Class {group.className} matching your criteria.
                            </div>
                          ) : (
                            <div className="overflow-x-auto">
                              <table className="w-full text-left border-collapse">
                                <thead>
                                  <tr className="border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-800/30 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                    <th className="py-3 px-4">Student</th>
                                    <th className="py-3 px-4">Admission No.</th>
                                    <th className="py-3 px-4">Roll No.</th>
                                    <th className="py-3 px-4">Parents / Guardian</th>
                                    <th className="py-3 px-4">Contact</th>
                                    <th className="py-3 px-4">Status</th>
                                    {!isTeacher && <th className="py-3 px-4 text-right">Actions</th>}
                                  </tr>
                                </thead>
                                <tbody className="gsap-stagger-group divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
                                  {displayedStudents.map((stu) => {
                                    const sName =
                                      stu.full_name ||
                                      stu.user_full_name ||
                                      [stu.first_name, stu.last_name]
                                        .filter(Boolean)
                                        .join(" ") ||
                                      stu.username ||
                                      "Student";

                                    const isStuActive = stu.is_active !== false;

                                    return (
                                      <tr
                                        key={stu.id}
                                        className="gsap-stagger-item hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                                      >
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
                                          <p className="truncate max-w-[160px]">
                                            {stu.father_name || stu.mother_name || "—"}
                                          </p>
                                        </td>

                                        <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400">
                                          {stu.contact_number || stu.phone || "—"}
                                        </td>

                                        <td className="py-3.5 px-4">
                                          <span
                                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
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
                                              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer ${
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

                              {/* Footer within Accordion with 3-student notice & button to dedicated separate page */}
                              <div className="p-3.5 sm:p-4 bg-slate-50/80 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
                                <div className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-2">
                                  <span className="inline-block size-2 rounded-full bg-emerald-500" />
                                  <span>
                                    Showing <strong className="text-slate-900 dark:text-white">{displayedStudents.length}</strong> of{" "}
                                    <strong className="text-slate-900 dark:text-white">{studentCount}</strong> students in Class {group.className}
                                    {studentCount > 3 ? (
                                      <span className="text-emerald-600 dark:text-emerald-400 font-medium ml-1">
                                        (Limited to 3 students in directory overview)
                                      </span>
                                    ) : (
                                      <span className="text-slate-400 ml-1">(All enrolled students shown)</span>
                                    )}
                                  </span>
                                </div>

                                <Link
                                  to={`/classes/${sectionId}/students`}
                                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 text-xs font-semibold shadow-xs transition-colors shrink-0"
                                >
                                  <span>
                                    {studentCount > 3
                                      ? `View All ${studentCount} Students (Separate Page)`
                                      : `Open Class ${group.className} Dedicated Page`}
                                  </span>
                                  <ArrowRight size={14} />
                                </Link>
                              </div>
                            </div>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}

              {/* Unassigned Students Group if any */}
              {groupedByClass.unassigned.length > 0 && (
                <div className="overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-xs dark:border-amber-900/40 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => toggleSection("unassigned")}
                    className="w-full flex items-center justify-between p-4 sm:p-5 text-left hover:bg-amber-50/50 dark:hover:bg-amber-950/20 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex size-11 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                        <ShieldAlert size={20} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-base font-bold text-slate-900 dark:text-white">
                            Unassigned Class Students
                          </h2>
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                            {groupedByClass.unassigned.length} Students
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Students awaiting class section assignment
                        </p>
                      </div>
                    </div>
                    <div
                      className={`flex size-8 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 transition-transform ${
                        expandedSections["unassigned"] ? "rotate-180" : ""
                      }`}
                    >
                      <ChevronDown size={18} />
                    </div>
                  </button>

                  <AnimatePresence initial={false}>
                    {expandedSections["unassigned"] && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-x-auto border-t border-slate-100 dark:border-slate-800"
                      >
                        <table className="w-full text-left text-xs">
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                            {groupedByClass.unassigned.map((stu) => (
                              <tr key={stu.id} className="p-3">
                                <td className="py-3 px-4 font-bold">
                                  {stu.full_name || stu.username}
                                </td>
                                <td className="py-3 px-4 text-slate-500">
                                  Adm: {stu.admission_number || "—"}
                                </td>
                                {!isTeacher && (
                                  <td className="py-3 px-4 text-right">
                                    <Link
                                      to="/management/classes"
                                      className="rounded-lg bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white"
                                    >
                                      Assign Section
                                    </Link>
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </div>
          )}
        </main>
        <DashboardFooter role={userRole} />
      </div>
    </div>
  );
}
