import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useLenisGsap } from "../../effect/useLenisGsap";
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
  Video,
} from "lucide-react";
import { toast } from "sonner";
import Modal from "../../components/Modal";

import api from "../../services/api";
import examinationsApi from "../../services/examinationsApi";
import {
  fetchNotices,
  getUnreadNoticeCount,
  subscribeNoticesRead,
} from "../../services/noticesApi";
import StudentAnswerInspectionModal from "../../components/StudentAnswerInspectionModal";
import teacherIllustration from "../../assets/teacher_illustration.jpg";
import Sidebar from "../../components/Sidebar";
import ThemeToggle from "../../components/ThemeToggle";
import DashboardFooter from "../../components/DashboardFooter";
import Background3D from "../../components/BannerBg";
import { SectionDivider } from "../../components/UIComponents";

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
  const [, setNoticeReadTick] = useState(0);

  useEffect(() => subscribeNoticesRead(() => setNoticeReadTick((t) => t + 1)), []);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const pageRef = useRef(null);

  useLenisGsap(pageRef, [
    loading,
    data.classSections.length,
    data.subjects.length,
    data.assignments.length,
    data.notices.length,
  ]);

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

  // Student Answers Inspection Modal
  const [inspectModalOpen, setInspectModalOpen] = useState(false);
  const [inspectSubmissionDetail, setInspectSubmissionDetail] = useState(null);
  const [loadingInspect, setLoadingInspect] = useState(false);

  const handleInspectStudentAnswers = async (rawTestId, attemptId) => {
    if (!rawTestId || !attemptId) {
      toast.info("No online test submission recorded yet for this student.");
      return;
    }
    setLoadingInspect(true);
    try {
      const res = await examinationsApi.getSubmissionDetail(rawTestId, attemptId);
      setInspectSubmissionDetail(res.data);
      setInspectModalOpen(true);
    } catch (err) {
      toast.error("Failed to load student's marked answers.");
    } finally {
      setLoadingInspect(false);
    }
  };

  useEffect(() => {
    const handleScroll = () => {
      const currentY = window.scrollY || document.documentElement.scrollTop || 0;
      setIsScrolled(currentY > 4);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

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
      entries.map(([key, url]) => (key === "notices" ? fetchNotices(url) : api.get(url)))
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
  const unreadNoticesCount = getUnreadNoticeCount(data.notices);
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
    <div ref={pageRef} className="flex min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 transition-colors">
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
          className={`sticky top-0 z-30 flex h-16 items-center justify-between px-4 sm:px-8 navbar-glass transition-all duration-300 ${isScrolled ? "is-scrolled" : ""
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
              to="/teacher/academic-results"
              className="hidden md:inline-flex items-center gap-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors"
            >
              <Award size={14} className="text-amber-600 dark:text-amber-400" />
              <span>Academic Results</span>
            </Link>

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
              title={unreadNoticesCount > 0 ? `${unreadNoticesCount} unread notices` : "Notices"}
            >
              <Bell size={18} />
              {unreadNoticesCount > 0 && (
                <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
                  {unreadNoticesCount}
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

            <Link
              to="/logout"
              title="Logout"
              className="flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors"
            >
              <LogOut size={14} />
              <span className="hidden sm:inline">Logout</span>
            </Link>
          </div>
        </header>
        {/* Dashboard Body */}
        <main className="flex-1 space-y-6 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {/* Teacher Hero Welcome Banner with GSAP Scroll-Triggered Fade Out & Parallax */}
          <div className="gsap-fade-out relative overflow-hidden rounded-3xl bg-linear-to-r from-slate-950 via-slate-900 to-emerald-950 p-6 sm:p-8 text-white shadow-xl shadow-slate-950/10 border border-slate-800">
            <div data-speed="-30" className="gsap-parallax absolute right-0 top-0 -mt-10 -mr-10 size-72 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />
            <div data-speed="24" className="gsap-parallax absolute left-1/2 bottom-0 -mb-10 size-60 rounded-full bg-teal-500/15 blur-3xl pointer-events-none" />
            <Background3D intensity={2.5} />
            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex items-start sm:items-center gap-5">
                {/* Small Illustration Image */}
                <div data-speed="-12" className="gsap-parallax relative shrink-0">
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
                  to="/teacher/live-classes"
                  className="flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-sky-600/30 hover:bg-sky-500 transition-all hover:scale-[1.02]"
                >
                  <Video size={16} />
                  Live Classes
                </Link>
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
          </div>

          <SectionDivider />

          {/* DEDICATED CLASS TEACHER & SECTION BANNER */}
          <div
            data-offset="28"
            className={`gsap-parallax-reveal rounded-2xl border p-5 shadow-xs transition-all ${isClassTeacher
                ? "border-amber-200/80 bg-linear-to-r from-amber-50/80 via-amber-50/40 to-white dark:border-amber-900/40 dark:from-amber-950/20 dark:via-slate-900 dark:to-slate-900"
                : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
              }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div
                  className={`size-12 rounded-2xl flex items-center justify-center shrink-0 border ${isClassTeacher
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
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${isClassTeacher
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
          </div>

          {/* PRINCIPAL MASTER OVERSIGHT: ALL CLASS SECTIONS & CLASS TEACHERS */}
          {isPrincipal && (
            <section
              data-offset="36"
              aria-label="Principal Campus Oversight"
              className="gsap-parallax-reveal rounded-3xl border border-emerald-200/80 bg-linear-to-b from-emerald-50/40 via-white to-white dark:border-emerald-900/40 dark:from-emerald-950/20 dark:via-slate-900 dark:to-slate-900 p-6 shadow-sm"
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
                    to={isPrincipal ? "/principal/teachers-directory" : "/teacher/teachers/directory"}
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
                  <div className="gsap-stagger-group grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {data.classSections.map((cs) => (
                      <div
                        key={cs.id}
                        className="gsap-stagger-item rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs hover:border-emerald-300 dark:hover:border-emerald-700 hover:-translate-y-0.5 transition-all flex flex-col justify-between"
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
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          <SectionDivider />

          {/* KPI METRIC STRIP - STAGGERED REVEAL */}
          <section aria-label="Faculty Metrics" className="gsap-stagger-group grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            {/* KPI 1: TOTAL STUDENTS */}
            <div className="gsap-stagger-item rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs hover:-translate-y-0.5 transition-all group">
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
            </div>

            {/* KPI 2: TOTAL TEACHERS */}
            <div className="gsap-stagger-item rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs hover:-translate-y-0.5 transition-all group">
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
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">Teachers</span>
                <Link to={isPrincipal ? "/principal/teachers-directory" : "/teacher/teachers/directory"} className="hover:underline flex items-center gap-0.5">
                  Directory <ChevronRight size={12} />
                </Link>
              </div>
            </div>

            {/* KPI 3: MY CLASS STUDENTS */}
            <div className="gsap-stagger-item rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs hover:-translate-y-0.5 transition-all group">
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
            </div>

            {/* KPI 4: MY SUBJECTS */}
            <div className="gsap-stagger-item rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs hover:-translate-y-0.5 transition-all group">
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
            </div>

            {/* KPI 5: TIMETABLE PERIODS */}
            <div className="gsap-stagger-item rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs hover:-translate-y-0.5 transition-all group">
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
            </div>

            {/* KPI 6: ASSIGNMENTS & MARKS */}
            <div className="gsap-stagger-item rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs hover:-translate-y-0.5 transition-all group">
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
            </div>
          </section>

          <SectionDivider />

          {/* SUBJECTS & FACULTY PROFILE ROW */}
          <div className="gsap-stagger-group grid gap-6 lg:grid-cols-12">
            {/* My Assigned Subjects Card (7 cols) */}
            <div
              id="subjects-section"
              className="gsap-stagger-item lg:col-span-7 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs flex flex-col justify-between"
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
            </div>

            {/* Profile Credentials Card (5 cols) */}
            <div className="gsap-stagger-item lg:col-span-5 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs flex flex-col justify-between">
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
            </div>
          </div>

          <SectionDivider />

          {/* OPTION: CHECK STUDENT ACADEMIC RESULTS AND EVALUATION */}
          <div
            id="student-results-section"
            data-offset="34"
            className="gsap-parallax-reveal rounded-3xl border border-slate-200 dark:border-slate-800 bg-linear-to-r from-emerald-50/60 via-white to-teal-50/40 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900/90 p-6 sm:p-8 shadow-xs"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex items-start gap-4">
                <div className="rounded-2xl bg-emerald-600 p-3.5 text-white shadow-md shadow-emerald-600/25 shrink-0">
                  <Award size={28} />
                </div>
                <div>
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                      Check Student Academic Result and Evaluation
                    </h3>
                    <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/80 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      {marksCount} Students Listed
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1.5 max-w-2xl leading-relaxed">
                    View complete marks, evaluate tests and quizzes, inspect marked answers for every student question, grade assignment homework, and monitor class performance.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-3 text-xs">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 px-2.5 py-1 text-slate-700 dark:text-slate-300 font-medium">
                      <FileCheck2 size={13} className="text-emerald-600 dark:text-emerald-400" />
                      Tests & Online Exams
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 px-2.5 py-1 text-slate-700 dark:text-slate-300 font-medium">
                      <Eye size={13} className="text-indigo-600 dark:text-indigo-400" />
                      Student Marked Answers
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 px-2.5 py-1 text-slate-700 dark:text-slate-300 font-medium">
                      <ClipboardList size={13} className="text-teal-600 dark:text-teal-400" />
                      Assignment Grading
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
                <Link
                  to="/teacher/academic-results"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-linear-to-r from-emerald-600 to-teal-600 px-5 py-3 text-xs sm:text-sm font-bold text-white shadow-lg shadow-emerald-600/25 hover:from-emerald-500 hover:to-teal-500 transition-all hover:scale-[1.02]"
                >
                  <Award size={16} />
                  <span>Check Student Academic Result and Evaluation</span>
                  <ArrowRight size={15} />
                </Link>
              </div>
            </div>
          </div>

          <SectionDivider />

          {/* ASSIGNMENTS & NOTICES ROW */}
          <div className="gsap-stagger-group grid gap-6 lg:grid-cols-12">
            {/* Assignments Hub (6 cols) */}
            <div
              id="assignments-section"
              className="gsap-stagger-item lg:col-span-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs flex flex-col justify-between"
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
                            <span className="text-teal-700 dark:text-teal-400 font-medium">Submissions: {assign.submission_count ?? assign.submissions_count ?? 0}</span>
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
            </div>

            {/* Faculty Announcements & Notices (6 cols) */}
            <div className="gsap-stagger-item lg:col-span-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs flex flex-col justify-between">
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
            </div>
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
                className={`py-2 text-xs font-bold rounded-xl border transition-all ${gradingType === "test"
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
                className={`py-2 text-xs font-bold rounded-xl border transition-all ${gradingType === "assignment"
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

      {/* Student Answer Inspection Modal */}
      <StudentAnswerInspectionModal
        isOpen={inspectModalOpen && Boolean(inspectSubmissionDetail)}
        onClose={() => setInspectModalOpen(false)}
        submissionDetail={inspectSubmissionDetail}
        readOnly={true}
      />
    </div>
  );
}
