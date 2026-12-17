import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useLenisGsap } from "../../effect/useLenisGsap";
import Background3D from "../../components/BannerBg";
import {
  BookOpen,
  CalendarDays,
  ClipboardList,
  GraduationCap,
  Bell,
  Clock,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  UserRound,
  ArrowRight,
  LayoutDashboard,
  LogOut,
  Menu,
  X,
  School,
  CalendarCheck2,
  Award,
  Sparkles,
  ChevronRight,
  Megaphone,
  BookMarked,
  ShieldCheck,
  TrendingUp,
  Library,
  FileCheck2,
  Upload,
  FileUp,
  Play,
  FileText,
  Download,
  Eye,
  Check,
  Video,
  MessageSquareQuote,
} from "lucide-react";
import { toast } from "sonner";

import api from "../../services/api";
import examinationsApi from "../../services/examinationsApi";
import {
  fetchNotices,
  getLocalReadNoticeIds,
  getUnreadNoticeCount,
  subscribeNoticesRead,
} from "../../services/noticesApi";
import studentIllustration from "../../assets/student_illustration.jpg";
import Sidebar from "../../components/Sidebar";
import ThemeToggle from "../../components/ThemeToggle";
import Modal from "../../components/Modal";
import DashboardFooter from "../../components/DashboardFooter";
import { SectionDivider } from "../../components/UIComponents";

const ENDPOINTS = {
  profile: "/student/myprofile/",
  assignments: "/student/assignments/",
  marks: "/student/my-marks/",
  timetable: "/student/timetable/",
  notices: "/users/notices/",
  attendance: "/attendance/student/my-summary/",
};

function getList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.timetable)) return data.timetable;
  if (Array.isArray(data?.data)) return data.data;
  return [];
}

function getError(error) {
  if (error.response?.status === 401) {
    return "Session expired. Please log in again.";
  }
  if (error.response?.status === 403) {
    return "You do not have permission to view this section.";
  }
  return (
    error.response?.data?.detail ||
    error.message ||
    "Unable to load this information."
  );
}

export default function StudentDashboard() {
  const navigate = useNavigate();
  const [errors, setErrors] = useState({});

  const [data, setData] = useState({
    profile: null,
    assignments: [],
    marks: [],
    timetable: [],
    notices: [],
    attendance: [],
    attendanceSummary: null,
    tests: [],
    reportRemarks: [],
  });
  const [, setNoticeReadTick] = useState(0);

  useEffect(() => subscribeNoticesRead(() => setNoticeReadTick((t) => t + 1)), []);

  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const pageRef = useRef(null);

  useLenisGsap(pageRef, [loading, data.assignments.length, data.tests.length, data.notices.length]);

  // Assignment Upload Modal State
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [selectedAssignment, setSelectedAssignment] = useState(null);
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadNotes, setUploadNotes] = useState("");
  const [isUploading, setIsUploading] = useState(false);

  // Sticky navbar glass trigger
  useEffect(() => {
    const handleScroll = () => {
      const currentY = window.scrollY || document.documentElement.scrollTop || 0;
      setIsScrolled(currentY > 4);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setErrors({});

    const entries = Object.entries(ENDPOINTS);
    const results = await Promise.allSettled([
      ...entries.map(([key, url]) => (key === "notices" ? fetchNotices(url) : api.get(url))),
      examinationsApi.getStudentTests().catch(() => ({ data: [] })),
      examinationsApi.getReportCardRemarks().catch(() => ({ data: { results: [] } })),
    ]);

    const nextData = {
      profile: null,
      assignments: [],
      marks: [],
      timetable: [],
      notices: [],
      attendance: [],
      attendanceSummary: null,
      tests: [],
      reportRemarks: [],
    };
    const nextErrors = {};

    entries.forEach(([key], index) => {
      const res = results[index];
      if (res && res.status === "fulfilled") {
        const responseData = res.value.data;
        if (key === "profile") {
          nextData.profile = responseData;
        } else if (key === "attendance") {
          nextData.attendanceSummary = responseData?.stats || null;
          nextData.attendance = getList(responseData);
        } else {
          nextData[key] = getList(responseData);
        }
      } else if (res) {
        nextErrors[key] = getError(res.reason);
      }
    });

    // Test results
    const testsRes = results[entries.length];
    if (testsRes && testsRes.status === "fulfilled") {
      nextData.tests = getList(testsRes.value.data);
    }

    // Teacher-approved published report-card remarks
    const remRes = results[entries.length + 1];
    if (remRes && remRes.status === "fulfilled") {
      nextData.reportRemarks = getList(remRes.value.data);
    }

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

  // Open upload modal for an assignment
  const handleOpenUploadModal = (assignment) => {
    const isPastDue =
      assignment?.is_past_due ||
      (assignment?.due_date ? new Date(assignment.due_date) < new Date() : false);
    if (isPastDue) {
      toast.error("The due date for this assignment has passed. Uploads are now locked.");
      return;
    }
    setSelectedAssignment(assignment);
    setUploadFile(null);
    setUploadNotes(assignment?.submission?.notes || "");
    setUploadModalOpen(true);
  };

  // Submit assignment upload
  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!selectedAssignment) return;
    const isPastDue =
      selectedAssignment.is_past_due ||
      (selectedAssignment.due_date ? new Date(selectedAssignment.due_date) < new Date() : false);
    if (isPastDue) {
      toast.error("The due date for this assignment has passed. Uploads are locked.");
      setUploadModalOpen(false);
      return;
    }
    if (!uploadFile && !uploadNotes.trim()) {
      toast.error("Please attach a document or provide submission notes.");
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("assignment", selectedAssignment.id);
      if (uploadFile) {
        formData.append("file", uploadFile);
      }
      if (uploadNotes.trim()) {
        formData.append("notes", uploadNotes.trim());
      }

      await api.post("/student/assignments/upload/", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      toast.success("Assignment submitted successfully!");
      setUploadModalOpen(false);
      loadDashboard();
    } catch (err) {
      const msg =
        err.response?.data?.detail ||
        err.response?.data?.file?.[0] ||
        "Failed to upload assignment.";
      toast.error(msg);
    } finally {
      setIsUploading(false);
    }
  };

  // Take online test / answer generated questions
  const handleTakeTest = async (test) => {
    const isAttempted =
      test.attempt_status === "SUBMITTED" ||
      test.attempt_status === "EVALUATED" ||
      test.attempt_status === "TIMED_OUT";

    if (isAttempted) {
      navigate("/student/examinations");
      return;
    }

    const isExpired =
      test.is_expired ||
      test.status === "COMPLETED" ||
      (test.test_date && test.end_time && new Date(`${test.test_date}T${test.end_time}`) < new Date());

    if (isExpired) {
      toast.error("The due date for this test has passed. You can no longer attempt or submit it.");
      return;
    }

    try {
      await examinationsApi.startOrResumeAttempt(test.id);
      navigate(`/student/examinations/${test.id}/take`);
    } catch (err) {
      toast.error(err.response?.data?.error || "Cannot start test at this time.");
    }
  };

  const profile = data.profile;
  const fullName = profile
    ? [profile.first_name, profile.last_name].filter(Boolean).join(" ")
    : "";
  const displayName = fullName || profile?.username || "Student";
  const admissionNumber = profile?.admission_number || "ADM-2026";
  const classSectionName = profile?.class_section_name || "Class Enrolled";
  const classTeacherName = profile?.class_teacher_name || "Unassigned";

  const attendancePercentage =
    data.attendanceSummary?.attendance_percentage != null
      ? Math.round(Number(data.attendanceSummary.attendance_percentage))
      : data.attendance.length > 0
      ? Math.round(
        (data.attendance.filter(
          (item) =>
            item.status?.toUpperCase() === "PRESENT" ||
            item.present === true
        ).length /
          data.attendance.length) *
        100
      )
      : null;

  const unreadNoticesCount = getUnreadNoticeCount(data.notices);

  const pendingAssignments = data.assignments.filter((item) => {
    const status = item.status?.toUpperCase();
    return (
      status === "PENDING" ||
      status === "ASSIGNED" ||
      status === "NOT_SUBMITTED"
    );
  });

  const gradedAssignments = data.assignments.filter(
    (item) => item.status?.toUpperCase() === "GRADED" || item.marks_obtained != null
  );

  return (
    <div ref={pageRef} className="flex min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 transition-colors">
      {/* Reusable Universal Sidebar Component */}
      <Sidebar
        role="STUDENT"
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Navbar */}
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
                  Student Dashboard
                </span>
              </div>
            </div>
          </div>

          {/* Responsibility-tailored Header Actions for Students */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Class Section Badge */}
            <div className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800">
              <School size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span>{classSectionName}</span>
            </div>

            <Link
              to="/student/assignments"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors"
            >
              <ClipboardList size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span>Assignments & Marks</span>
            </Link>

            <Link
              to="/student/examinations"
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/50 px-3 py-1.5 text-xs font-semibold text-teal-700 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors"
            >
              <FileCheck2 size={14} className="text-teal-600 dark:text-teal-400" />
              <span>Examinations</span>
            </Link>

            <Link
              to="/student/library"
              className="hidden md:inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors"
            >
              <Library size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span>Library</span>
            </Link>

            <Link
              to="/student/timetable"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              <CalendarDays size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span>Timetable</span>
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

            <ThemeToggle compact />

            <button
              type="button"
              onClick={loadDashboard}
              disabled={loading}
              className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-xs hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
            >
              <RefreshCw
                size={14}
                className={loading ? "animate-spin text-emerald-600 dark:text-emerald-400" : "text-slate-500 dark:text-slate-400"}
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
          {/* Welcome Hero Banner with GSAP Scroll-Triggered Fade Out & Parallax Orbs */}
          <div className="gsap-fade-out relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-950 via-slate-900 to-emerald-950 p-6 sm:p-8 text-white shadow-xl shadow-slate-950/10 border border-slate-800">
            <div data-speed="-30" className="gsap-parallax absolute right-0 top-0 -mt-10 -mr-10 size-72 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />
            <div data-speed="25" className="gsap-parallax absolute left-1/2 bottom-0 -mb-10 size-60 rounded-full bg-teal-500/15 blur-3xl pointer-events-none" />
            <Background3D
              color="#5b8cff"
              accent="#a855f7"
              intensity={2.85}
              className="z-0"
            />
            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex items-start sm:items-center gap-5">
                <div data-speed="-12" className="gsap-parallax relative shrink-0">
                  <div className="size-20 sm:size-24 rounded-2xl overflow-hidden border-2 border-emerald-500/30 shadow-lg shadow-emerald-950/50 bg-emerald-900/40">
                    <img
                      src={studentIllustration}
                      alt="Student Learning"
                      className="size-full object-cover"
                    />
                  </div>
                  <span className="absolute -bottom-1 -right-1 flex size-6 items-center justify-center rounded-full bg-emerald-500 text-white text-[10px] font-bold border-2 border-slate-950">
                    🎓
                  </span>
                </div>

                <div className="space-y-1.5 max-w-xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-0.5 text-xs font-semibold text-emerald-300 border border-emerald-400/20">
                      <Sparkles size={13} />
                      Class: {classSectionName} • ID: {admissionNumber}
                    </div>
                    {/* Class Teacher Name Display */}
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-500/20 px-3 py-0.5 text-xs font-semibold text-teal-300 border border-teal-400/30">
                      <GraduationCap size={13} />
                      <span>Class Teacher:</span>
                      <strong className="text-white underline decoration-teal-400/50 underline-offset-2">
                        {classTeacherName}
                      </strong>
                    </div>
                  </div>

                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white flex flex-wrap items-center gap-2">
                    <span>Welcome, {displayName}!</span>
                    <span className="inline-flex items-center text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                      Student
                    </span>
                  </h1>
                  <p className="text-xs sm:text-sm font-normal leading-relaxed text-slate-300">
                    Submit assignments, answer test questions, review published scores and grades, and stay informed with faculty circulars.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap sm:flex-nowrap gap-3 shrink-0">
                <Link
                  to="/student/live-classes"
                  className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-indigo-600/30 hover:bg-indigo-500 transition-all hover:scale-[1.02]"
                >
                  <Video size={16} />
                  Live Classes
                </Link>
                <a
                  href="#examinations-section"
                  className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-teal-600/30 hover:from-teal-500 hover:to-emerald-500 transition-all hover:scale-[1.02]"
                >
                  <FileCheck2 size={16} />
                  Take Tests
                </a>
                <a
                  href="#assignments-section"
                  className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-emerald-600/30 hover:bg-emerald-500 transition-all hover:scale-[1.02]"
                >
                  <Upload size={16} />
                  Upload Assignment
                </a>
                <a
                  href="#marks-section"
                  className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-white/20 transition-all"
                >
                  <Award size={16} />
                  My Marks
                </a>
              </div>
            </div>
          </div>

          <SectionDivider />

          {/* Metric Strip for Student - Staggered Reveal */}
          <section aria-label="Student Metrics" className="gsap-stagger-group grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {/* Metric 1: ATTENDANCE */}
            <Link
              to="/student/attendance"
              className="gsap-stagger-item rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs hover:border-emerald-300 dark:hover:border-emerald-700 transition-all group block cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                  Attendance Record
                </span>
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/60 p-2.5 text-emerald-600 dark:text-emerald-400 group-hover:scale-105 transition-transform">
                  <CalendarCheck2 size={20} />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                {attendancePercentage === null ? "96%" : `${attendancePercentage}%`}
              </p>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="text-emerald-600 dark:text-emerald-400 font-medium">Regular Attendance</span>
                <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold group-hover:underline flex items-center gap-0.5">
                  View Record &rarr;
                </span>
              </div>
            </Link>

            {/* Metric 2: PENDING ASSIGNMENTS */}
            <div className="gsap-stagger-item rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs hover:border-amber-300 dark:hover:border-amber-700 transition-all group">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Assignments Due
                </span>
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/60 p-2.5 text-amber-600 dark:text-amber-400 group-hover:scale-105 transition-transform">
                  <ClipboardList size={20} />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                {loading ? "—" : pendingAssignments.length}
              </p>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="text-amber-600 dark:text-amber-400 font-medium">Pending Tasks</span>
                <a href="#assignments-section" className="font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-500 inline-flex items-center gap-0.5">
                  Upload <ChevronRight size={12} />
                </a>
              </div>
            </div>

            {/* Metric 3: ONLINE TESTS & EXAMINATIONS */}
            <div className="gsap-stagger-item rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs hover:border-teal-300 dark:hover:border-teal-700 transition-all group">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Tests & Exams
                </span>
                <div className="rounded-xl bg-teal-50 dark:bg-teal-950/60 p-2.5 text-teal-600 dark:text-teal-400 group-hover:scale-105 transition-transform">
                  <FileCheck2 size={20} />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                {loading ? "—" : data.tests.length}
              </p>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="text-teal-600 dark:text-teal-400 font-medium">Examinations</span>
                <a href="#examinations-section" className="font-semibold text-teal-600 dark:text-teal-400 hover:text-teal-500 inline-flex items-center gap-0.5">
                  Answer <ChevronRight size={12} />
                </a>
              </div>
            </div>

            {/* Metric 4: PUBLISHED MARKS */}
            <div className="gsap-stagger-item rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs hover:border-emerald-300 dark:hover:border-emerald-700 transition-all group">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Total Evaluations
                </span>
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/60 p-2.5 text-emerald-600 dark:text-emerald-400 group-hover:scale-105 transition-transform">
                  <Award size={20} />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                {loading ? "—" : data.marks.length + gradedAssignments.length}
              </p>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="text-emerald-600 dark:text-emerald-400 font-medium">Tests + Assignments</span>
                <a href="#marks-section" className="font-semibold text-emerald-600 dark:text-emerald-400 hover:text-emerald-500 inline-flex items-center gap-0.5">
                  View Marks <ChevronRight size={12} />
                </a>
              </div>
            </div>
          </section>

          <SectionDivider />

          {/* PROFILE & ASSIGNMENTS ROW */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Student Profile Identity Card (5 cols) */}
            <div id="profile-section" className="gsap-reveal lg:col-span-5 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 p-3 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-800">
                      <UserRound size={22} />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Student Identity
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Enrollment and designated class teacher details.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-5 space-y-3">
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Full Name</span>
                    <span className="font-bold text-slate-900 dark:text-white">{displayName}</span>
                  </div>
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Admission No.</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400 font-mono">{admissionNumber}</span>
                  </div>
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Class & Section</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">{classSectionName}</span>
                  </div>
                  {/* Explicit Class Teacher Name Requirement */}
                  <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/40 border border-emerald-200/50 dark:border-emerald-800/60 text-xs">
                    <span className="font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                      <GraduationCap size={15} />
                      Class Teacher
                    </span>
                    <span className="font-bold text-emerald-900 dark:text-emerald-200 bg-white dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-700">
                      {classTeacherName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Guardian Contact</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {profile?.emergency_contact_number || profile?.contact_number || "Verified"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Status: <strong className="text-emerald-600 dark:text-emerald-400">Active Scholar</strong></span>
                <span className="text-slate-400 dark:text-slate-500">Drishya Academy</span>
              </div>
            </div>

            {/* Assignments & Upload Section (7 cols) */}
            <div id="assignments-section" className="gsap-reveal lg:col-span-7 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/60 p-3 text-amber-600 dark:text-amber-400 border border-amber-100 dark:border-amber-800">
                      <ClipboardList size={22} />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Assignments & Homework Upload
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Upload documents and written responses directly from your dashboard.
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-amber-50 dark:bg-amber-950/60 px-3 py-1 text-xs font-bold text-amber-700 dark:text-amber-300 border border-amber-100 dark:border-amber-800">
                    {data.assignments.length} Total
                  </span>
                </div>

                <div className="mt-5 space-y-3">
                  {data.assignments.length === 0 ? (
                    <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/40 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      <ClipboardList className="mx-auto text-slate-300 dark:text-slate-600 mb-2" size={28} />
                      <p className="font-semibold text-slate-700 dark:text-slate-300">No active assignments</p>
                      <p className="mt-1 text-slate-400 dark:text-slate-500">Your faculty members have not posted any pending coursework.</p>
                    </div>
                  ) : (
                    data.assignments.map((item, idx) => {
                      const isGraded = item.status === "GRADED" || item.marks_obtained != null;
                      const isSubmitted = item.status === "SUBMITTED" || item.submission != null;
                      const isPastDue =
                        item.is_past_due ||
                        (item.due_date ? new Date(item.due_date) < new Date() : false);

                      return (
                        <div
                          key={item.id || idx}
                          className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:border-emerald-300 dark:hover:border-emerald-700 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="rounded-md bg-emerald-100 dark:bg-emerald-950/80 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300 border border-emerald-200/50 dark:border-emerald-800">
                                {item.subject?.name || "Subject"}
                              </span>
                              <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                                {item.title}
                              </h4>
                            </div>

                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                              {item.description || "Coursework assignment details."}
                            </p>

                            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                              <span>Due: {item.due_date ? new Date(item.due_date).toLocaleDateString() : "Open"}</span>
                              <span>•</span>
                              <span>Faculty: {item.teacher_name || "Assigned Teacher"}</span>
                              {isGraded && (
                                <>
                                  <span>•</span>
                                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                    Grade: {item.marks_obtained} / {item.max_marks || 100}
                                  </span>
                                </>
                              )}
                            </div>

                            {item.remarks && (
                              <p className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-300 italic bg-emerald-50 dark:bg-emerald-950/40 px-2 py-1 rounded-md border border-emerald-100 dark:border-emerald-800">
                                Teacher remarks: "{item.remarks}"
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                            {isGraded ? (
                              <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/80 px-3 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                <Award size={14} />
                                {item.marks_obtained}/{item.max_marks || 100}
                              </span>
                            ) : isSubmitted ? (
                              <span className="inline-flex items-center gap-1 rounded-xl bg-teal-50 dark:bg-teal-950/80 px-3 py-1.5 text-xs font-bold text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                                <CheckCircle2 size={14} />
                                Submitted
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-xl bg-amber-50 dark:bg-amber-950/80 px-3 py-1.5 text-xs font-bold text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                <Clock size={14} />
                                Pending
                              </span>
                            )}

                            {/* Direct Upload / Re-upload Button on Dashboard (Locked after due date) */}
                            {isPastDue ? (
                              <span className="inline-flex items-center gap-1 rounded-xl bg-rose-50 dark:bg-rose-950/60 px-3 py-1.5 text-xs font-bold text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                                <AlertCircle size={13} />
                                <span>Due Date Passed</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOpenUploadModal(item)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-500 transition-colors cursor-pointer"
                              >
                                <Upload size={14} />
                                <span>{isSubmitted ? "Re-upload" : "Upload"}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Pending Tasks: <strong className="text-amber-600 dark:text-amber-400">{pendingAssignments.length}</strong></span>
                <Link to="/student/assignments" className="font-semibold text-emerald-600 dark:text-emerald-400 hover:text-emerald-500 inline-flex items-center gap-1">
                  All Assignments & Grades <ChevronRight size={14} />
                </Link>
              </div>
            </div>
          </div>

          <SectionDivider />

          {/* ONLINE EXAMINATIONS & ANSWER GENERATED QUESTIONS SECTION */}
          <div id="examinations-section" data-offset="34" className="gsap-parallax-reveal rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="rounded-2xl bg-teal-50 dark:bg-teal-950/60 p-3 text-teal-600 dark:text-teal-400 border border-teal-100 dark:border-teal-800">
                  <FileCheck2 size={22} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Online Tests & Examination Questions
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Answer faculty generated examination questions and test assessments directly.
                  </p>
                </div>
              </div>
              <Link
                to="/student/examinations"
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/50 px-3 py-1.5 text-xs font-semibold text-teal-700 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors"
              >
                <span>Exams Center</span>
                <ChevronRight size={14} />
              </Link>
            </div>

            <div className="mt-5">
              {data.tests.length === 0 ? (
                <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/40 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  <FileCheck2 className="mx-auto text-slate-300 dark:text-slate-600 mb-2" size={28} />
                  <p className="font-semibold text-slate-700 dark:text-slate-300">No scheduled tests or online questions right now</p>
                  <p className="mt-1 text-slate-400 dark:text-slate-500">Upcoming mock tests, quizzes, and periodic evaluations will appear here.</p>
                </div>
              ) : (
                <div className="gsap-stagger-group grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {data.tests.slice(0, 6).map((test) => {
                    const isAttempted =
                      test.attempt_status === "SUBMITTED" ||
                      test.attempt_status === "EVALUATED" ||
                      test.attempt_status === "TIMED_OUT";
                    const isExpired =
                      test.is_expired ||
                      test.status === "COMPLETED" ||
                      (test.test_date && test.end_time && new Date(`${test.test_date}T${test.end_time}`) < new Date());

                    return (
                      <div
                        key={test.id}
                        className="gsap-stagger-item rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 hover:border-teal-400 dark:hover:border-teal-600 transition-all flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="rounded-md bg-teal-100 dark:bg-teal-950/80 px-2 py-0.5 text-[10px] font-bold text-teal-800 dark:text-teal-300 border border-teal-200/50 dark:border-teal-800">
                              {test.subject_name || "General"}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              {test.total_marks || 100} Marks
                            </span>
                          </div>

                          <h4 className="mt-2 text-sm font-bold text-slate-900 dark:text-white line-clamp-1">
                            {test.title}
                          </h4>

                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                            {test.description || "Take this test to answer all generated questions and submit."}
                          </p>

                          <div className="mt-3 flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="flex items-center gap-1">
                              <Clock size={12} />
                              {test.duration_minutes ? `${test.duration_minutes} mins` : "Timed"}
                            </span>
                            <span>•</span>
                            <span>{test.questions_count ?? "Multi"} Questions</span>
                          </div>
                        </div>

                        <div className="mt-4 pt-3 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-between">
                          {isAttempted ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 size={14} />
                              Completed
                            </span>
                          ) : isExpired ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                              <AlertCircle size={14} />
                              Due Date Passed
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 dark:text-teal-400">
                              <Sparkles size={14} />
                              Ready to Answer
                            </span>
                          )}

                          {!isAttempted && isExpired ? (
                            <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 cursor-not-allowed">
                              <AlertCircle size={13} />
                              <span>Closed</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleTakeTest(test)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-teal-500 transition-colors cursor-pointer"
                            >
                              <Play size={13} />
                              <span>{isAttempted ? "Review Answers" : "Answer Questions"}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <SectionDivider />

          {/* MARKS & ACADEMIC PERFORMANCE SECTION */}
          <div id="marks-section" data-offset="34" className="gsap-parallax-reveal rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 p-3 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-800">
                  <Award size={22} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    My Academic Marks & Results
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Evaluated scores for examinations, periodic tests, and homework assignments.
                  </p>
                </div>
              </div>
              <Link
                to="/student/assignments"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
              >
                <span>Full Gradebook</span>
                <ChevronRight size={14} />
              </Link>
            </div>

            {/* Official Teacher-Approved Report-Card Remarks */}
            {data.reportRemarks.length > 0 && (
              <div className="mt-5 rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-gradient-to-br from-emerald-50/75 via-white to-teal-50/60 dark:from-emerald-950/30 dark:via-slate-900 dark:to-teal-950/30 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                    <MessageSquareQuote size={14} />
                    Official Report-Card Remark ({data.reportRemarks[0].term_label})
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Approved by {data.reportRemarks[0].approved_by_name || "Class Teacher"}
                  </span>
                </div>
                <p className="text-xs sm:text-sm font-medium leading-relaxed text-slate-800 dark:text-slate-100">
                  &ldquo;{data.reportRemarks[0].teacher_remark}&rdquo;
                </p>
              </div>
            )}

            <div className="mt-5 grid gap-6 lg:grid-cols-2">
              {/* Test Marks Sub-card */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 p-4">
                <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-200/60 dark:border-slate-800">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                    <FileCheck2 size={15} className="text-emerald-600 dark:text-emerald-400" />
                    Test & Examination Marks
                  </h4>
                  <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                    {data.marks.length} Graded
                  </span>
                </div>

                {data.marks.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400 dark:text-slate-500">
                    No examination marks entered yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                          <th className="pb-2 font-bold">Assessment</th>
                          <th className="pb-2 font-bold">Subject</th>
                          <th className="pb-2 font-bold">Faculty</th>
                          <th className="pb-2 text-right font-bold">Score</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {data.marks.slice(0, 6).map((m, idx) => (
                          <tr key={m.id || idx} className="hover:bg-white/60 dark:hover:bg-slate-800/60 transition-colors">
                            <td className="py-2.5 font-bold text-slate-800 dark:text-slate-200">
                              {m.test_name || "Unit Test"}
                            </td>
                            <td className="py-2.5 text-slate-600 dark:text-slate-400">
                              {m.subject_name || "Subject"}
                            </td>
                            <td className="py-2.5 text-slate-500 dark:text-slate-400 text-[11px]">
                              {m.teacher_name || "Teacher"}
                            </td>
                            <td className="py-2.5 text-right font-bold text-emerald-700 dark:text-emerald-400">
                              {m.marks_obtained ?? "—"}
                              {m.total_marks != null ? ` / ${m.total_marks}` : ""}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Assignment Marks Sub-card */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 p-4">
                <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-200/60 dark:border-slate-800">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                    <ClipboardList size={15} className="text-teal-600 dark:text-teal-400" />
                    Coursework & Assignment Marks
                  </h4>
                  <span className="text-[11px] font-bold text-teal-700 dark:text-teal-400">
                    {gradedAssignments.length} Graded
                  </span>
                </div>

                {gradedAssignments.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400 dark:text-slate-500">
                    No graded assignments yet. Submit pending tasks for review.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                          <th className="pb-2 font-bold">Assignment</th>
                          <th className="pb-2 font-bold">Subject</th>
                          <th className="pb-2 font-bold">Remarks</th>
                          <th className="pb-2 text-right font-bold">Score</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {gradedAssignments.slice(0, 6).map((a, idx) => (
                          <tr key={a.id || idx} className="hover:bg-white/60 dark:hover:bg-slate-800/60 transition-colors">
                            <td className="py-2.5 font-bold text-slate-800 dark:text-slate-200">
                              {a.title}
                            </td>
                            <td className="py-2.5 text-slate-600 dark:text-slate-400">
                              {a.subject?.name || "Subject"}
                            </td>
                            <td className="py-2.5 text-slate-500 dark:text-slate-400 text-[11px] italic max-w-[120px] truncate">
                              {a.remarks || "Evaluated"}
                            </td>
                            <td className="py-2.5 text-right font-bold text-teal-700 dark:text-teal-400">
                              {a.marks_obtained} / {a.max_marks || 100}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>

          <SectionDivider />

          {/* TIMETABLE & NOTICES ROW */}
          <div className="gsap-stagger-group grid gap-6 lg:grid-cols-12">
            {/* Timetable Preview (6 cols) */}
            <div className="gsap-stagger-item lg:col-span-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 p-3 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-800">
                      <Clock size={22} />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Class Schedule
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Daily teaching periods for {classSectionName}.
                      </p>
                    </div>
                  </div>
                  <Link
                    to="/student/timetable"
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-100 dark:border-emerald-800 transition-colors"
                  >
                    <span>Full Grid</span>
                    <ArrowRight size={13} />
                  </Link>
                </div>

                <div className="mt-5 space-y-2.5">
                  {data.timetable.length === 0 ? (
                    <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/40 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      <Clock className="mx-auto text-slate-300 dark:text-slate-600 mb-2" size={28} />
                      <p className="font-semibold text-slate-700 dark:text-slate-300">No scheduled periods loaded</p>
                      <p className="mt-1 text-slate-400 dark:text-slate-500">Timetable has not yet been assigned to this section.</p>
                    </div>
                  ) : (
                    data.timetable.slice(0, 5).map((item, idx) => (
                      <div
                        key={item.id || idx}
                        className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="size-7 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-bold text-[11px] text-slate-700 dark:text-slate-200">
                            P{item.period || idx + 1}
                          </span>
                          <div>
                            <p className="text-xs font-bold text-slate-900 dark:text-white">
                              {item.subject_name || "Subject"}
                            </p>
                            <p className="text-[10px] text-slate-400 dark:text-slate-500">
                              {item.teacher_name ? `Faculty: ${item.teacher_name}` : item.day || "Weekly"}
                            </p>
                          </div>
                        </div>
                        <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-md border border-emerald-100 dark:border-emerald-800">
                          {item.day || "Day"}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Timetable Matrix</span>
                <Link to="/student/timetable" className="font-semibold text-emerald-600 dark:text-emerald-400 hover:text-emerald-500 flex items-center gap-1">
                  View Weekly Schedule <ChevronRight size={14} />
                </Link>
              </div>
            </div>

            {/* Campus Circulars Preview (6 cols) */}
            <div className="gsap-stagger-item lg:col-span-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="rounded-2xl bg-teal-50 dark:bg-teal-950/60 p-3 text-teal-600 dark:text-teal-400 border border-teal-100 dark:border-teal-800">
                      <Megaphone size={22} />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Campus Notices
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        School management announcements and updates.
                      </p>
                    </div>
                  </div>
                  <Link
                    to="/notifications"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                  >
                    <span>All Notices</span>
                    <ChevronRight size={14} />
                  </Link>
                </div>

                <div className="mt-5 space-y-3">
                  {errors.notices ? (
                    <div className="rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/30 p-4 text-center text-xs text-rose-700 dark:text-rose-300 space-y-2">
                      <p>{errors.notices}</p>
                      <button
                        type="button"
                        onClick={loadDashboard}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-rose-500 transition-colors"
                      >
                        <RefreshCw size={12} />
                        Retry
                      </button>
                    </div>
                  ) : data.notices.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-400 dark:text-slate-500">
                      No active announcements for students.
                    </p>
                  ) : (
                    (() => {
                      const localReadIds = getLocalReadNoticeIds();
                      return data.notices.slice(0, 3).map((n) => {
                        const isRead = Boolean(n.is_read) || localReadIds.has(Number(n.id));
                        return (
                          <div
                            key={n.id}
                            className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-4 hover:bg-slate-100/60 dark:hover:bg-slate-800 transition-colors"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="rounded-md bg-emerald-100 dark:bg-emerald-950/80 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300 border border-emerald-200/40 dark:border-emerald-800">
                                Notice #{n.id}
                              </span>
                              {!isRead && (
                                <span className="rounded-full bg-rose-100 dark:bg-rose-950/60 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300 border border-rose-200/60 dark:border-rose-800/60">
                                  Unread
                                </span>
                              )}
                            </div>
                            <h4 className="mt-1.5 text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                              {n.title}
                            </h4>
                            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                              {n.description || n.content}
                            </p>
                          </div>
                        );
                      });
                    })()
                  )}
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Notices Hub</span>
                <Link to="/notifications" className="font-semibold text-teal-600 dark:text-teal-400 hover:text-teal-500 flex items-center gap-1">
                  Read All Bulletins <ChevronRight size={14} />
                </Link>
              </div>
            </div>
          </div>
        </main>
        <DashboardFooter role="STUDENT" />
      </div>

      {/* Assignment Upload Modal */}
      <Modal
        isOpen={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        title={`Upload Assignment: ${selectedAssignment?.title || ""}`}
        subtitle={`Subject: ${selectedAssignment?.subject?.name || "General"} • Due: ${selectedAssignment?.due_date ? new Date(selectedAssignment.due_date).toLocaleDateString() : "Open"}`}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleUploadSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Assignment Document / Solution File
            </label>
            <div className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl hover:border-emerald-400 transition-colors">
              <div className="space-y-1 text-center">
                <FileUp className="mx-auto h-10 w-10 text-slate-400" />
                <div className="flex text-xs text-slate-600 dark:text-slate-400 justify-center">
                  <label className="relative cursor-pointer rounded-md font-semibold text-emerald-600 hover:text-emerald-500 focus-within:outline-none">
                    <span>Select a file</span>
                    <input
                      type="file"
                      className="sr-only"
                      onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                    />
                  </label>
                  <p className="pl-1">or drag and drop</p>
                </div>
                <p className="text-[10px] text-slate-400">PDF, DOCX, PNG, JPG up to 30MB</p>
                {uploadFile && (
                  <p className="mt-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                    Selected: {uploadFile.name}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Written Answers / Submission Notes
            </label>
            <textarea
              rows={4}
              value={uploadNotes}
              onChange={(e) => setUploadNotes(e.target.value)}
              placeholder="Type your answers, explanatory remarks, or notes for the teacher..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setUploadModalOpen(false)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isUploading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-500 disabled:opacity-50 transition-colors"
            >
              {isUploading ? (
                <>
                  <RefreshCw size={14} className="animate-spin" />
                  <span>Submitting...</span>
                </>
              ) : (
                <>
                  <Upload size={14} />
                  <span>Submit Assignment</span>
                </>
              )}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
