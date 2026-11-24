import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  GraduationCap,
  BookOpen,
  ClipboardList,
  CalendarDays,
  Users,
  Clock,
  Bell,
  RefreshCw,
  AlertCircle,
  ArrowRight,
  UserRound,
  FilePlus2,
  FileCheck2,
  LayoutDashboard,
  LogOut,
  Menu,
  X,
  School,
  CheckCircle2,
  Award,
  Sparkles,
  ChevronRight,
  Megaphone,
  BookMarked,
  Layers,
  ArrowUpRight,
  ShieldCheck,
  Library,
  Crown,
  Eye,
  UserCheck,
  Search,
  Edit3,
  Download,
  Check,
  Percent,
  FileText,
} from "lucide-react";
import { toast } from "sonner";
import Modal from "../../components/Modal";

import api from "../../services/api";
import teacherIllustration from "../../assets/teacher_illustration.jpg";
import Sidebar from "../../components/Sidebar";
import ThemeToggle from "../../components/ThemeToggle";
import DashboardFooter from "../../components/DashboardFooter";

const ENDPOINTS = {
  profile: "/teacher/myprofile/",
  subjects: "/teacher/my-subjects/",
  assignments: "/teacher/assignments/",
  timetable: "/teacher/timetable/",
  marks: "/teacher/my-marks/",
  notices: "/teacher/notices/",
  stats: "/management/stats/",
  students: "/teacher/students/",
  teachers: "/management/teachers/",
  classSections: "/management/class-sections/",
};

function getList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.assignments)) return data.assignments;

  return [];
}

function getError(error) {
  if (error.response?.status === 401) {
    return "Session expired. Please log in again.";
  }
  if (error.response?.status === 403) {
    return "You do not have permission to access this section.";
  }
  if (error.response?.status === 404) {
    return "Endpoint not found.";
  }
  return (
    error.response?.data?.detail ||
    error.message ||
    "Could not load data."
  );
}

export default function TeacherDashboard() {
  const navigate = useNavigate();

  const [data, setData] = useState({
    profile: null,
    subjects: [],
    assignments: [],
    timetable: [],
    marks: [],
    notices: [],
    stats: null,
    students: [],
    teachers: [],
    classSections: [],
  });

  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState({});
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [scrollY, setScrollY] = useState(0);

  // Student Results & Evaluation State
  const [studentSearch, setStudentSearch] = useState("");
  const [submissionFilter, setSubmissionFilter] = useState("all");
  const [gradingModalOpen, setGradingModalOpen] = useState(false);
  const [gradingStudent, setGradingStudent] = useState(null);
  const [gradingType, setGradingType] = useState("test"); // 'test' | 'assignment'
  const [gradingTargetId, setGradingTargetId] = useState("");
  const [gradingMarks, setGradingMarks] = useState("");
  const [gradingRemarks, setGradingRemarks] = useState("");
  const [isSavingGrade, setIsSavingGrade] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      const currentY = window.scrollY || document.documentElement.scrollTop || 0;
      setScrollY(currentY);
      setIsScrolled(currentY > 4);
    };
    window.addEventListener("scroll", handleScroll, { passive: true, capture: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll, { capture: true });
  }, []);

  const heroFadeOpacity = Math.max(0.18, 1 - scrollY / 320);

  const filteredMarks = useMemo(() => {
    let list = data.marks;
    if (studentSearch.trim()) {
      const q = studentSearch.toLowerCase();
      list = list.filter(
        (s) =>
          s.student_name?.toLowerCase().includes(q) ||
          s.admission_number?.toLowerCase().includes(q) ||
          s.class_section?.toLowerCase().includes(q)
      );
    }
    if (submissionFilter === "submitted") {
      list = list.filter((s) =>
        (s.marks || []).some(
          (m) =>
            m.is_submitted ||
            m.status === "SUBMITTED" ||
            m.status === "EVALUATED" ||
            m.status === "TIMED_OUT" ||
            m.marks_obtained != null
        )
      );
    } else if (submissionFilter === "not_submitted") {
      list = list.filter((s) =>
        (s.marks || []).some(
          (m) =>
            !m.is_submitted &&
            m.status !== "SUBMITTED" &&
            m.status !== "EVALUATED" &&
            m.status !== "TIMED_OUT" &&
            m.marks_obtained == null
        )
      );
    }
    return list;
  }, [data.marks, studentSearch, submissionFilter]);

  const handleOpenGradingModal = (student) => {
    setGradingStudent(student);
    if (student.marks && student.marks.length > 0) {
      setGradingType("test");
      setGradingTargetId(String(student.marks[0].test_id));
      setGradingMarks(student.marks[0].marks_obtained ?? "");
      setGradingRemarks(student.marks[0].remarks ?? "");
    } else if (student.assignments && student.assignments.length > 0) {
      setGradingType("assignment");
      setGradingTargetId(String(student.assignments[0].assignment_id));
      setGradingMarks(student.assignments[0].marks_obtained ?? "");
      setGradingRemarks(student.assignments[0].remarks ?? "");
    } else {
      setGradingType("test");
      setGradingTargetId("");
      setGradingMarks("");
      setGradingRemarks("");
    }
    setGradingModalOpen(true);
  };

  const handleSaveGrading = async (e) => {
    e.preventDefault();
    if (!gradingStudent || !gradingTargetId) {
      toast.error("Please select a test or assignment to grade.");
      return;
    }
    if (gradingMarks === "" || gradingMarks === null) {
      toast.error("Please enter marks obtained.");
      return;
    }

    setIsSavingGrade(true);
    try {
      if (gradingType === "test") {
        await api.post("/teacher/testmarks/create/", {
          student: gradingStudent.student_id,
          test: String(gradingTargetId).startsWith("exam_") ? gradingTargetId : Number(gradingTargetId),
          marks_obtained: Number(gradingMarks),
          remarks: gradingRemarks.trim(),
        });
      } else {
        await api.post("/teacher/assignments/grade/", {
          student_id: gradingStudent.student_id,
          assignment_id: Number(gradingTargetId),
          marks_obtained: Number(gradingMarks),
          remarks: gradingRemarks.trim(),
        });
      }

      toast.success(`Marks saved successfully for ${gradingStudent.student_name}!`);
      setGradingModalOpen(false);
      loadDashboard();
    } catch (err) {
      const msg =
        err.response?.data?.detail ||
        err.response?.data?.marks_obtained?.[0] ||
        "Failed to save marks.";
      toast.error(msg);
    } finally {
      setIsSavingGrade(false);
    }
  };

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setErrors({});

    const entries = Object.entries(ENDPOINTS);
    const results = await Promise.allSettled(
      entries.map(([, url]) => api.get(url))
    );

    const nextData = {
      profile: null,
      subjects: [],
      assignments: [],
      timetable: [],
      marks: [],
      notices: [],
      stats: null,
      students: [],
      teachers: [],
      classSections: [],
    };
    const nextErrors = {};

    results.forEach((result, index) => {
      const key = entries[index][0];
      if (result.status === "fulfilled") {
        if (key === "profile") {
          nextData.profile = result.value.data;
        } else if (key === "stats") {
          nextData.stats = result.value.data;
        } else {
          nextData[key] = getList(result.value.data);
        }
      } else {
        nextErrors[key] = getError(result.reason);
      }
    });

    setData(nextData);
    setErrors(nextErrors);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleLogout = () => {
    sessionStorage.clear();
    localStorage.clear();
    navigate("/", { replace: true });
  };

  const storedRole = (
    localStorage.getItem("role") ||
    sessionStorage.getItem("role") ||
    ""
  ).toUpperCase();
  const isPrincipal =
    storedRole === "PRINCIPAL" ||
    storedRole === "MANAGEMENT" ||
    storedRole === "ADMIN";

  const profile = data.profile;
  const name =
    [profile?.first_name, profile?.last_name].filter(Boolean).join(" ") ||
    profile?.username ||
    profile?.user?.username ||
    "Faculty Member";

  const employeeId = profile?.employee_id || "FAC-2026";
  const qualification = profile?.qualification || "Faculty Specialist";

  // Class teacher data
  const isClassTeacher = Boolean(profile?.class_section);
  const classSection = profile?.class_section;
  const classSectionName = classSection?.name || "Subject Specialist";
  const classTeacherName = classSection?.class_teacher_name || name;
  const myClassStudentCount = classSection?.student_count ?? 0;

  // Counts
  const totalStudentsCount =
    data.stats?.total_students ?? data.students.length;
  const totalTeachersCount =
    data.stats?.total_teachers ?? data.teachers.length;
  const subjectCount = data.subjects.length;
  const assignmentCount = data.assignments.length;
  const timetableCount = data.timetable.length;
  const marksCount = data.marks.length;

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 transition-colors">
      {/* Reusable Universal Sidebar Component */}
      <Sidebar
        role={isPrincipal ? "PRINCIPAL" : "TEACHER"}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Navbar with Glassmorphic Blur Effect on Scroll */}
        <header
          className={`sticky top-0 z-30 flex h-16 items-center justify-between px-4 sm:px-8 navbar-glass transition-all duration-300 ${
            isScrolled ? "is-scrolled" : ""
          }`}
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation"
              className="rounded-xl border border-slate-200 dark:border-slate-800 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={20} />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-900 dark:text-white text-base sm:text-lg">
                  {isPrincipal ? "Campus Leadership Console" : "Teacher Dashboard"}
                </span>
              </div>
            </div>
          </div>

          {/* Responsibility-tailored Header Actions */}
          <div className="flex items-center gap-2.5 sm:gap-3">

            <Link
              to="/teacher/attendance"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors"
            >
              <UserCheck size={14} className="text-indigo-600 dark:text-indigo-400" />
              <span>Attendance</span>
            </Link>

            <Link
              to="/teacher/assignments"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors"
            >
              <ClipboardList size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span>{loading ? "…" : assignmentCount}Assignments</span>
            </Link>

            <Link
              to="/teacher/timetable"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              <CalendarDays size={14} className="text-slate-600 dark:text-slate-300" />
              <span>Timetables</span>
            </Link>

            <Link
              to="/notifications"
              className="relative rounded-xl border border-slate-200 dark:border-slate-800 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              title="Notices"
            >
              <Bell size={18} />
              {data.notices.length > 0 && (
                <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
                  {data.notices.length}
                </span>
              )}
            </Link>

            {/* Dark/Light Theme Toggle */}
            <ThemeToggle compact />

            <button
              type="button"
              onClick={loadDashboard}
              disabled={loading}
              className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-xs hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
            >
              <RefreshCw
                size={14}
                className={loading ? "animate-spin text-emerald-600" : "text-slate-500 dark:text-slate-400"}
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </header>

        {/* Dashboard Body */}
        <main className="flex-1 space-y-6 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {/* Teacher Hero Welcome Banner with Class Teacher Status */}
          <motion.div
            style={{ opacity: heroFadeOpacity, transition: "opacity 0.15s ease-out" }}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="relative overflow-hidden rounded-3xl bg-linear-to-r from-slate-950 via-slate-900 to-emerald-950 p-6 sm:p-8 text-white shadow-xl shadow-slate-950/10 border border-slate-800"
          >
            <div className="absolute right-0 top-0 -mt-10 -mr-10 size-72 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
            <div className="absolute left-1/2 bottom-0 -mb-10 size-60 rounded-full bg-teal-500/10 blur-3xl pointer-events-none" />

            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex items-start sm:items-center gap-5">
                {/* Small Illustration Image */}
                <div className="relative shrink-0">
                  <div className="size-20 sm:size-24 rounded-2xl overflow-hidden border-2 border-emerald-400/30 shadow-lg shadow-emerald-950/50 bg-emerald-900/40">
                    <img
                      src={teacherIllustration}
                      alt="Teacher Educator"
                      className="size-full object-cover"
                    />
                  </div>
                  <span className="absolute -bottom-1 -right-1 flex size-6 items-center justify-center rounded-full bg-orange-500 text-white text-[10px] font-bold border-2 border-slate-950">
                    ★
                  </span>
                </div>

                <div className="space-y-2 max-w-xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-0.5 text-xs font-semibold text-emerald-300 border border-emerald-400/20">
                      <Award size={13} />
                      {qualification}
                    </div>
                  </div>

                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white flex flex-wrap items-center gap-2">
                    <span>Welcome Back, {name}!</span>
                    <span className="inline-flex items-center text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                      Teacher
                    </span>
                  </h1>

                  <p className="text-xs sm:text-sm font-normal leading-relaxed text-slate-300">
                    {isClassTeacher ? (
                      <span>
                        Designated Class Teacher for <strong>Grade {classSectionName}</strong> ({myClassStudentCount} Students enrolled). Manage assignments, grading, and timetable slots.
                      </span>
                    ) : (
                      <span>
                        Manage your curriculum subjects, scheduled teaching periods, student assignments, and evaluation grading from your faculty portal.
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap sm:flex-nowrap gap-3 shrink-0">
                <Link
                  to="/teacher/examinations"
                  className="flex items-center gap-2 rounded-xl bg-linear-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-emerald-600/30 hover:from-emerald-500 hover:to-teal-500 transition-all hover:scale-[1.02]"
                >
                  <FileCheck2 size={16} />
                  Tests & Exams
                </Link>
                <Link
                  to="/teacher/attendance"
                  className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-indigo-600/30 hover:bg-indigo-500 transition-all hover:scale-[1.02]"
                >
                  <UserCheck size={16} />
                  Attendance
                </Link>
                <Link
                  to="/teacher/timetable"
                  className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-white/20 transition-all"
                >
                  <CalendarDays size={16} />
                  My Timetable
                </Link>
              </div>
            </div>
          </motion.div>

          {/* DEDICATED CLASS TEACHER & SECTION BANNER */}
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.1 }}
            className={`rounded-2xl border p-5 shadow-xs transition-all ${
              isClassTeacher
                ? "border-amber-200/80 bg-linear-to-r from-amber-50/80 via-amber-50/40 to-white dark:border-amber-900/40 dark:from-amber-950/20 dark:via-slate-900 dark:to-slate-900"
                : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div
                  className={`size-12 rounded-2xl flex items-center justify-center shrink-0 border ${
                    isClassTeacher
                      ? "bg-amber-100 text-amber-700 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800"
                      : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700"
                  }`}
                >
                  {isClassTeacher ? <Crown size={24} /> : <School size={24} />}
                </div>

                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      {isClassTeacher ? `Class Teacher: ${classTeacherName}` : "Class Teacher Designation"}
                    </h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                        isClassTeacher
                          ? "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800"
                          : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {isClassTeacher ? "Assigned Class Teacher" : "General Subject Teacher"}
                    </span>
                  </div>

                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {isClassTeacher ? (
                      <span>
                        Designated Section: <strong className="text-slate-800 dark:text-slate-200">{classSectionName}</strong> • Class Strength: <strong className="text-emerald-600 dark:text-emerald-400 font-bold">{myClassStudentCount} Enrolled Students</strong>
                      </span>
                    ) : (
                      <span>You are not currently designated as a Class Teacher. Teaching subjects across assigned grades.</span>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {isClassTeacher && (
                  <Link
                    to="/teacher/attendance"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 text-white px-4 py-2 text-xs font-semibold hover:bg-indigo-500 transition-all shadow-xs"
                  >
                    <UserCheck size={14} />
                    <span>Take Class Attendance</span>
                  </Link>
                )}
                <Link
                  to={isPrincipal ? "/principal/students-directory" : "/teacher/students-directory"}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-2 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-slate-100 transition-all shadow-xs"
                >
                  <Users size={14} />
                  <span>View Students Directory</span>
                  <ChevronRight size={14} />
                </Link>
              </div>
            </div>
          </motion.div>

          {/* PRINCIPAL MASTER OVERSIGHT: ALL CLASS SECTIONS & CLASS TEACHERS */}
          {isPrincipal && (
            <motion.section
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.15 }}
              aria-label="Principal Campus Oversight"
              className="rounded-3xl border border-emerald-200/80 bg-linear-to-b from-emerald-50/40 via-white to-white dark:border-emerald-900/40 dark:from-emerald-950/20 dark:via-slate-900 dark:to-slate-900 p-6 shadow-sm"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-emerald-100 dark:border-emerald-950/60 gap-3">
                <div className="flex items-center gap-3">
                  <div className="size-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-600/30">
                    <ShieldCheck size={22} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-slate-900 dark:text-white">
                        Campus Class Sections & Class Teachers Overview
                      </h2>
                      <span className="rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300 text-[10px] font-bold px-2 py-0.5 border border-emerald-200 dark:border-emerald-800">
                        Principal Master View
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Full visibility into all school class sections, designated class teachers, and student rosters.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    to="/principal/students-directory"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/40 transition-colors"
                  >
                    <GraduationCap size={14} />
                    <span>Full Student Directory</span>
                  </Link>
                  <Link
                    to="/principal/teachers-directory"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                  >
                    <Users size={14} />
                    <span>Faculty Directory</span>
                  </Link>
                  <Link
                    to="/management/classes"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-3 py-1.5 text-xs font-semibold hover:bg-emerald-500 shadow-emerald-600/25 transition-colors shadow-xs"
                  >
                    <School size={14} />
                    <span>Manage Classes</span>
                  </Link>
                </div>
              </div>

              {/* Class Sections Grid for Principal */}
              <div className="mt-5">
                {data.classSections.length === 0 ? (
                  <div className="rounded-2xl bg-white dark:bg-slate-900/80 p-8 text-center text-xs text-slate-500 border border-slate-200 dark:border-slate-800">
                    <School className="mx-auto text-slate-300 dark:text-slate-600 mb-2" size={32} />
                    <p className="font-semibold text-slate-700 dark:text-slate-300">No Class Sections Configured</p>
                    <p className="mt-1 text-slate-400">Class sections and assigned teachers will appear here.</p>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {data.classSections.map((cs) => (
                      <motion.div
                        key={cs.id}
                        whileHover={{ y: -2, transition: { duration: 0.15 } }}
                        className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs hover:border-emerald-300 dark:hover:border-emerald-700 transition-all flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="rounded-lg bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-100 dark:border-emerald-900/40">
                              {cs.standard} - {cs.section}
                            </span>
                            <span className="flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                              <GraduationCap size={14} />
                              <span>{cs.student_count ?? 0} Students</span>
                            </span>
                          </div>

                          <div className="mt-3 flex items-start gap-2.5">
                            <div className="size-8 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 border border-amber-200/60 dark:border-amber-800">
                              <Crown size={15} />
                            </div>
                            <div className="min-w-0">
                              <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                                Class Teacher
                              </p>
                              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {cs.class_teacher_name || (
                                  <span className="text-rose-500 font-normal italic">Unassigned</span>
                                )}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
                          <span className="text-slate-400">Class ID: #{cs.id}</span>
                          <Link
                            to="/principal/students-directory"
                            className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-500 font-semibold flex items-center gap-1"
                          >
                            <span>Open Roster</span>
                            <ChevronRight size={12} />
                          </Link>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>
            </motion.section>
          )}

          {/* KPI METRIC STRIP */}
          <section aria-label="Faculty Metrics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            {/* KPI 1: TOTAL STUDENTS */}
            <motion.div
              whileHover={{ y: -3, transition: { duration: 0.2 } }}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs transition-all group"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Total Students
                </span>
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/60 p-2.5 text-emerald-600 dark:text-emerald-400 group-hover:scale-105 transition-transform">
                  <GraduationCap size={20} />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                {loading ? "—" : totalStudentsCount}
              </p>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="text-emerald-600 dark:text-emerald-400 font-medium">Enrolled</span>
                <Link to={isPrincipal ? "/principal/students-directory" : "/teacher/students-directory"} className="hover:underline flex items-center gap-0.5">
                  Directory <ChevronRight size={12} />
                </Link>
              </div>
            </motion.div>

            {/* KPI 2: TOTAL TEACHERS */}
            <motion.div
              whileHover={{ y: -3, transition: { duration: 0.2 } }}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs transition-all group"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Total Teachers
                </span>
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/60 p-2.5 text-emerald-600 dark:text-emerald-400 group-hover:scale-105 transition-transform">
                  <Users size={20} />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                {loading ? "—" : totalTeachersCount}
              </p>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">Faculty Staff</span>
                <Link to={isPrincipal ? "/principal/teachers-directory" : "/management/teachers-directory"} className="hover:underline flex items-center gap-0.5">
                  Directory <ChevronRight size={12} />
                </Link>
              </div>
            </motion.div>

            {/* KPI 3: MY CLASS STUDENTS */}
            <motion.div
              whileHover={{ y: -3, transition: { duration: 0.2 } }}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs transition-all group"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  My Class Section
                </span>
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/60 p-2.5 text-amber-600 dark:text-amber-400 group-hover:scale-105 transition-transform">
                  <Crown size={20} />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                {isClassTeacher ? myClassStudentCount : "—"}
              </p>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="text-amber-600 dark:text-amber-400 font-medium">
                  {isClassTeacher ? classSectionName : "No Class"}
                </span>
                <span className="text-[11px] text-slate-400">
                  {isClassTeacher ? "Section Roster" : "Specialist"}
                </span>
              </div>
            </motion.div>

            {/* KPI 4: MY SUBJECTS */}
            <motion.div
              whileHover={{ y: -3, transition: { duration: 0.2 } }}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs transition-all group"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  My Subjects
                </span>
                <div className="rounded-xl bg-violet-50 dark:bg-violet-950/60 p-2.5 text-violet-600 dark:text-violet-400 group-hover:scale-105 transition-transform">
                  <BookOpen size={20} />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                {loading ? "—" : subjectCount}
              </p>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="text-violet-600 dark:text-violet-400 font-medium">Curriculum</span>
                <a href="#subjects-section" className="font-semibold text-violet-600 dark:text-violet-400 inline-flex items-center gap-0.5">
                  View <ChevronRight size={12} />
                </a>
              </div>
            </motion.div>

            {/* KPI 5: TIMETABLE PERIODS */}
            <motion.div
              whileHover={{ y: -3, transition: { duration: 0.2 } }}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs transition-all group"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Timetable Slots
                </span>
                <div className="rounded-xl bg-teal-50 dark:bg-teal-950/60 p-2.5 text-teal-600 dark:text-teal-400 group-hover:scale-105 transition-transform">
                  <CalendarDays size={20} />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                {loading ? "—" : timetableCount}
              </p>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="text-teal-600 dark:text-teal-400 font-medium">Weekly Slots</span>
                <Link to="/teacher/timetable" className="font-semibold text-teal-600 dark:text-teal-400 inline-flex items-center gap-0.5">
                  Slots <ChevronRight size={12} />
                </Link>
              </div>
            </motion.div>

            {/* KPI 6: ASSIGNMENTS & MARKS */}
            <motion.div
              whileHover={{ y: -3, transition: { duration: 0.2 } }}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs transition-all group"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Assignments
                </span>
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/60 p-2.5 text-rose-600 dark:text-rose-400 group-hover:scale-105 transition-transform">
                  <ClipboardList size={20} />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                {loading ? "—" : assignmentCount}
              </p>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="text-rose-600 dark:text-rose-400 font-medium">Tasks Issued</span>
                <Link to="/teacher/assignments" className="font-semibold text-rose-600 dark:text-rose-400 inline-flex items-center gap-0.5">
                  Tasks <ChevronRight size={12} />
                </Link>
              </div>
            </motion.div>
          </section>

          {/* SUBJECTS & FACULTY PROFILE ROW */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* My Assigned Subjects Card (7 cols) */}
            <motion.div
              id="subjects-section"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.2 }}
              className="lg:col-span-7 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 p-3 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-800">
                      <BookOpen size={22} />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        My Authorized Subjects
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Curriculum subjects assigned by School Administration.
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-100 dark:border-emerald-800">
                    {data.subjects.length} Subjects
                  </span>
                </div>

                <div className="mt-5">
                  {data.subjects.length === 0 ? (
                    <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      <BookOpen className="mx-auto text-slate-300 dark:text-slate-600 mb-2" size={28} />
                      <p className="font-semibold text-slate-700 dark:text-slate-300">No subjects currently assigned</p>
                      <p className="mt-1 text-slate-400">School management assigns teaching subjects to your profile.</p>
                    </div>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {data.subjects.map((sub, idx) => (
                        <div
                          key={sub.id || idx}
                          className="flex items-center justify-between rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-4 hover:border-emerald-200 dark:hover:border-emerald-800 hover:bg-emerald-50/20 dark:hover:bg-emerald-950/20 transition-all"
                        >
                          <div className="min-w-0 pr-3">
                            <span className="rounded-md bg-emerald-100 dark:bg-emerald-950/80 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300 border border-emerald-200/40 dark:border-emerald-800">
                              {sub.code || `SUB-0${idx + 1}`}
                            </span>
                            <h4 className="mt-2 text-sm font-bold text-slate-900 dark:text-white truncate">
                              {sub.name || "Subject Name"}
                            </h4>
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              Active Curriculum
                            </p>
                          </div>
                          <div className="size-10 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shadow-2xs">
                            <BookMarked size={18} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Class Teacher Role: <strong className="text-slate-800 dark:text-slate-200">{classSectionName}</strong></span>
                <Link to="/teacher/timetable" className="font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-900 flex items-center gap-1">
                  View Scheduled Periods <ChevronRight size={14} />
                </Link>
              </div>
            </motion.div>

            {/* Profile Credentials Card (5 cols) */}
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.25 }}
              className="lg:col-span-5 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 p-3 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-800">
                      <UserRound size={22} />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Faculty Credentials
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Institutional profile & identity details.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-5 space-y-3">
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Full Name</span>
                    <span className="font-bold text-slate-900 dark:text-white">{name}</span>
                  </div>
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Employee ID</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400 font-mono">{employeeId}</span>
                  </div>
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Class Teacher Name</span>
                    <span className="font-bold text-amber-600 dark:text-amber-400">
                      {isClassTeacher ? classTeacherName : "Not Designated"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Assigned Section & Students</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">
                      {isClassTeacher ? `${classSectionName} (${myClassStudentCount} Students)` : "Subject Specialist"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Qualification</span>
                    <span className="font-bold text-slate-900 dark:text-white">{qualification}</span>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Account Status: <strong className="text-emerald-700 dark:text-emerald-400">Verified Faculty</strong></span>
                <span className="text-slate-400">Drishya SMS</span>
              </div>
            </motion.div>
          </div>

          {/* STUDENT ACADEMIC RESULTS & EVALUATIONS SECTION */}
          <motion.div
            id="student-results-section"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.25 }}
            className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-xs"
          >
            {/* Header with Title and Search/Filters */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
              <div className="flex items-center gap-3">
                <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 p-3 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-800">
                  <Award size={24} />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Student Academic Results & Evaluations</span>
                    <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-100 dark:border-emerald-800">
                      {filteredMarks.length} Students
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    View complete marks for tests and assignments listed by student. Provide and update marks directly.
                  </p>
                </div>
              </div>

              {/* Search & Class Filter */}
              <div className="flex flex-wrap items-center gap-3">
                {/* Submission status filter tabs */}
                <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700 text-xs">
                  <button
                    type="button"
                    onClick={() => setSubmissionFilter("all")}
                    className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                      submissionFilter === "all"
                        ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                        : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubmissionFilter("submitted")}
                    className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                      submissionFilter === "submitted"
                        ? "bg-teal-600 text-white shadow-xs"
                        : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    Submitted Tests
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubmissionFilter("not_submitted")}
                    className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                      submissionFilter === "not_submitted"
                        ? "bg-rose-600 text-white shadow-xs"
                        : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    Not Submitted
                  </button>
                </div>

                <div className="relative min-w-[200px]">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Search student or roll no..."
                    className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <Link
                  to="/teacher/assignments"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 transition-colors"
                >
                  <ClipboardList size={14} />
                  <span>Assignments & Marks</span>
                </Link>
              </div>
            </div>

            {/* Students Results Listing */}
            <div className="mt-6 space-y-4">
              {filteredMarks.length === 0 ? (
                <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/40 p-12 text-center text-xs text-slate-400">
                  <Award className="mx-auto text-slate-300 dark:text-slate-600 mb-2" size={32} />
                  <p className="font-bold text-slate-700 dark:text-slate-300 text-sm">No student evaluations found</p>
                  <p className="mt-1">Students will appear once assigned to your classes or when tests/assignments are created.</p>
                </div>
              ) : (
                filteredMarks.map((student) => {
                  const hasTests = student.marks && student.marks.length > 0;
                  const hasAssignments = student.assignments && student.assignments.length > 0;

                  return (
                    <div
                      key={student.student_id}
                      className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 p-5 hover:border-emerald-300 dark:hover:border-emerald-700 transition-all"
                    >
                      {/* Top Student Header */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/60 dark:border-slate-800">
                        <div className="flex items-center gap-3">
                          <div className="size-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-bold text-sm">
                            {student.student_name ? student.student_name.charAt(0).toUpperCase() : "S"}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                                {student.student_name}
                              </h4>
                              <span className="font-mono text-[10px] bg-slate-200 dark:bg-slate-800 px-2 py-0.5 rounded-md text-slate-600 dark:text-slate-300 font-semibold">
                                {student.admission_number}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              Class: <strong className="text-emerald-700 dark:text-emerald-400">{student.class_section}</strong>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 self-end sm:self-center">
                          {student.overall_percentage != null && (
                            <div className="text-right">
                              <span className="text-[10px] uppercase font-bold text-slate-400 block">Performance</span>
                              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800">
                                {student.overall_percentage}% Avg
                              </span>
                            </div>
                          )}

                          {/* Provide Marks Button */}
                          <button
                            type="button"
                            onClick={() => handleOpenGradingModal(student)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-500 transition-colors"
                          >
                            <Edit3 size={13} />
                            <span>Provide Marks</span>
                          </button>
                        </div>
                      </div>

                      {/* Marks Grids: Tests & Assignments */}
                      <div className="mt-4 grid gap-4 lg:grid-cols-2">
                        {/* Tests */}
                        <div className="rounded-xl border border-slate-100 dark:border-slate-800/80 bg-white/70 dark:bg-slate-900/60 p-3.5">
                          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5 mb-2.5">
                            <FileCheck2 size={13} className="text-emerald-600" />
                            Tests & Quizzes
                          </span>

                          {!hasTests ? (
                            <p className="text-[11px] text-slate-400 italic">No tests recorded for this class section.</p>
                          ) : (
                            <div className="space-y-1.5">
                              {student.marks.map((m, idx) => {
                                const isSub = m.is_submitted || m.status === "SUBMITTED" || m.status === "EVALUATED" || m.status === "TIMED_OUT";
                                const isEval = m.status === "EVALUATED";
                                const isInProg = m.status === "IN_PROGRESS";

                                return (
                                  <div
                                    key={m.test_id || idx}
                                    className="flex items-center justify-between text-xs py-1.5 border-b border-slate-50 dark:border-slate-800/50 last:border-none"
                                  >
                                    <div className="min-w-0 pr-2">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="font-semibold text-slate-800 dark:text-slate-200">{m.test_name}</span>
                                        <span className="text-[10px] text-slate-400">({m.subject})</span>
                                        {/* EXPLICIT SUBMISSION STATUS BADGE */}
                                        <span
                                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                            isEval
                                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                              : isSub
                                              ? "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300"
                                              : isInProg
                                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                                              : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                                          }`}
                                        >
                                          {isEval
                                            ? "Evaluated"
                                            : isSub
                                            ? (m.status === "TIMED_OUT" ? "Submitted (Time Expired)" : "Submitted")
                                            : isInProg
                                            ? "In Progress"
                                            : "Not Submitted"}
                                        </span>
                                      </div>
                                      {m.remarks && (
                                        <p className="text-[10px] text-slate-500 italic mt-0.5">"{m.remarks}"</p>
                                      )}
                                    </div>
                                    <div className="text-right shrink-0">
                                      {m.marks_obtained != null ? (
                                        <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                          {m.marks_obtained} / {m.total_marks}
                                        </span>
                                      ) : isSub ? (
                                        <span className="text-[10px] font-semibold text-teal-600 dark:text-teal-400">Submitted</span>
                                      ) : isInProg ? (
                                        <span className="text-[10px] font-semibold text-amber-600">In Progress</span>
                                      ) : (
                                        <span className="text-[10px] font-medium text-rose-500">Not Submitted</span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Assignments */}
                        <div className="rounded-xl border border-slate-100 dark:border-slate-800/80 bg-white/70 dark:bg-slate-900/60 p-3.5">
                          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5 mb-2.5">
                            <ClipboardList size={13} className="text-teal-600" />
                            Assignments & Homework
                          </span>

                          {!hasAssignments ? (
                            <p className="text-[11px] text-slate-400 italic">No assignments posted for this student.</p>
                          ) : (
                            <div className="space-y-1.5">
                              {student.assignments.map((a, idx) => (
                                <div
                                  key={a.assignment_id || idx}
                                  className="flex items-center justify-between text-xs py-1 border-b border-slate-50 dark:border-slate-800/50 last:border-none"
                                >
                                  <div className="min-w-0 pr-2">
                                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate block">
                                      {a.assignment_title}
                                    </span>
                                    <div className="flex items-center gap-2 text-[10px] text-slate-400">
                                      <span>{a.subject}</span>
                                      {a.status && (
                                        <span className={`px-1 rounded text-[9px] font-bold ${
                                          a.status === "GRADED"
                                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                            : a.status === "SUBMITTED"
                                            ? "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300"
                                            : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                                        }`}>
                                          {a.status}
                                        </span>
                                      )}
                                      {a.file && (
                                        <a
                                          href={a.file}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-0.5"
                                        >
                                          <Download size={10} /> File
                                        </a>
                                      )}
                                    </div>
                                    {a.remarks && (
                                      <p className="text-[10px] text-slate-500 italic">"{a.remarks}"</p>
                                    )}
                                  </div>
                                  <div className="text-right shrink-0">
                                    {a.marks_obtained != null ? (
                                      <span className="font-bold text-teal-600 dark:text-teal-400">
                                        {a.marks_obtained} / {a.max_marks || 100}
                                      </span>
                                    ) : (
                                      <span className="text-[11px] font-medium text-slate-400">
                                        {a.status === "SUBMITTED" ? "Needs Grading" : "Pending"}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>

          {/* ASSIGNMENTS & NOTICES ROW */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Assignments Hub (6 cols) */}
            <motion.div
              id="assignments-section"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.3 }}
              className="lg:col-span-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="rounded-2xl bg-teal-50 dark:bg-teal-950/60 p-3 text-teal-600 dark:text-teal-400 border border-teal-100 dark:border-teal-800">
                      <ClipboardList size={22} />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Homework & Class Tasks
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Active student tasks & evaluations.
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-teal-50 dark:bg-teal-950/60 px-3 py-1 text-xs font-bold text-teal-700 dark:text-teal-300 border border-teal-100 dark:border-teal-800">
                    {data.assignments.length} Tasks
                  </span>
                </div>

                <div className="mt-5 space-y-2.5">
                  {data.assignments.length === 0 ? (
                    <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/40 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      <ClipboardList className="mx-auto text-slate-300 dark:text-slate-600 mb-2" size={28} />
                      <p className="font-semibold text-slate-700 dark:text-slate-300">No active assignments created</p>
                      <p className="mt-1 text-slate-400">Issue homework and evaluate student submissions.</p>
                    </div>
                  ) : (
                    data.assignments.slice(0, 4).map((assign, idx) => (
                      <div
                        key={assign.id || idx}
                        className="flex items-center justify-between p-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                      >
                        <div className="min-w-0 pr-2">
                          <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {assign.title || `Assignment #${assign.id}`}
                          </h4>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-2">
                            <span>Due: {assign.due_date || "Open"}</span>
                            <span>•</span>
                            <span className="text-teal-700 dark:text-teal-400 font-medium">Submissions: {assign.submissions_count ?? 0}</span>
                          </p>
                        </div>
                        <span className="rounded-lg bg-teal-100 dark:bg-teal-950/80 text-teal-800 dark:text-teal-300 px-2 py-0.5 text-[10px] font-bold border border-teal-200/40 dark:border-teal-800">
                          Active
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <Link to="/teacher/assignments" className="font-semibold text-teal-700 dark:text-teal-400 hover:underline">
                  Manage All Assignments →
                </Link>
                <span className="font-semibold text-teal-700 dark:text-teal-400">Curriculum Synced</span>
              </div>
            </motion.div>

            {/* Faculty Announcements & Notices (6 cols) */}
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.35 }}
              className="lg:col-span-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 p-3 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-800">
                      <Megaphone size={22} />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Campus Announcements & Circulars
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Official communications from School Leadership.
                      </p>
                    </div>
                  </div>
                  <Link
                    to="/notifications"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                  >
                    <span>View All</span>
                    <ChevronRight size={14} />
                  </Link>
                </div>

                <div className="mt-5 space-y-2.5">
                  {data.notices.length === 0 ? (
                    <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/40 p-8 text-center text-xs text-slate-400">
                      No notices currently posted for faculty.
                    </div>
                  ) : (
                    data.notices.slice(0, 3).map((notice) => (
                      <div
                        key={notice.id}
                        className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-4 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                      >
                        <span className="rounded-md bg-emerald-100 dark:bg-emerald-950/80 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300 border border-emerald-200/40 dark:border-emerald-800">
                          Circular #{notice.id}
                        </span>
                        <h4 className="mt-2 text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                          {notice.title}
                        </h4>
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                          {notice.description}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Official Bulletin</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Institutional Verified</span>
              </div>
            </motion.div>
          </div>
        </main>
        <DashboardFooter role="TEACHER" />
      </div>

      {/* Provide Marks / Grade Student Modal */}
      <Modal
        isOpen={gradingModalOpen}
        onClose={() => setGradingModalOpen(false)}
        title={`Provide Marks: ${gradingStudent?.student_name || "Student"}`}
        subtitle={`Roll No: ${gradingStudent?.admission_number || ""} • Class: ${gradingStudent?.class_section || ""}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveGrading} className="space-y-4">
          {/* Assessment Type Toggle */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Evaluation Type
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setGradingType("test");
                  if (gradingStudent?.marks?.[0]) {
                    setGradingTargetId(String(gradingStudent.marks[0].test_id));
                    setGradingMarks(gradingStudent.marks[0].marks_obtained ?? "");
                    setGradingRemarks(gradingStudent.marks[0].remarks ?? "");
                  }
                }}
                className={`py-2 text-xs font-bold rounded-xl border transition-all ${
                  gradingType === "test"
                    ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                    : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                }`}
              >
                Classroom Test
              </button>
              <button
                type="button"
                onClick={() => {
                  setGradingType("assignment");
                  if (gradingStudent?.assignments?.[0]) {
                    setGradingTargetId(String(gradingStudent.assignments[0].assignment_id));
                    setGradingMarks(gradingStudent.assignments[0].marks_obtained ?? "");
                    setGradingRemarks(gradingStudent.assignments[0].remarks ?? "");
                  }
                }}
                className={`py-2 text-xs font-bold rounded-xl border transition-all ${
                  gradingType === "assignment"
                    ? "bg-teal-600 text-white border-teal-600 shadow-xs"
                    : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                }`}
              >
                Assignment Task
              </button>
            </div>
          </div>

          {/* Select Assessment Target */}
          {gradingType === "test" ? (
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Select Test *
              </label>
              <select
                required
                value={gradingTargetId}
                onChange={(e) => {
                  const targetId = e.target.value;
                  setGradingTargetId(targetId);
                  const existing = gradingStudent?.marks?.find((m) => String(m.test_id) === String(targetId));
                  setGradingMarks(existing?.marks_obtained ?? "");
                  setGradingRemarks(existing?.remarks ?? "");
                }}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="">-- Choose Test --</option>
                {gradingStudent?.marks?.map((m) => (
                  <option key={m.test_id} value={m.test_id}>
                    {m.test_name} ({m.subject}) — Max: {m.total_marks}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Select Assignment *
              </label>
              <select
                required
                value={gradingTargetId}
                onChange={(e) => {
                  const targetId = e.target.value;
                  setGradingTargetId(targetId);
                  const existing = gradingStudent?.assignments?.find((a) => String(a.assignment_id) === String(targetId));
                  setGradingMarks(existing?.marks_obtained ?? "");
                  setGradingRemarks(existing?.remarks ?? "");
                }}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="">-- Choose Assignment --</option>
                {gradingStudent?.assignments?.map((a) => (
                  <option key={a.assignment_id} value={a.assignment_id}>
                    {a.assignment_title} ({a.subject}) — Max: {a.max_marks || 100}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Marks Obtained Input */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Marks Obtained *
            </label>
            <input
              type="number"
              step="0.5"
              min="0"
              required
              value={gradingMarks}
              onChange={(e) => setGradingMarks(e.target.value)}
              placeholder="e.g. 85, 92.5"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {/* Teacher Remarks Input */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Evaluation Remarks
            </label>
            <textarea
              rows={3}
              value={gradingRemarks}
              onChange={(e) => setGradingRemarks(e.target.value)}
              placeholder="e.g. Well formulated solution, clear understanding..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setGradingModalOpen(false)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSavingGrade}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-500 disabled:opacity-50"
            >
              <Check size={14} />
              <span>{isSavingGrade ? "Saving..." : "Save Marks"}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
