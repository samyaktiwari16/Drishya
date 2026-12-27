import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  School,
  AlertTriangle, 
  LayoutDashboard,
  Users,
  GraduationCap,
  BookOpen,
  BookMarked,
  CalendarDays,
  Megaphone,
  UserCheck,
  ClipboardList,
  Award,
  Clock,
  User,
  LogOut,
  X,
  ChevronRight,
  ShieldCheck,
  Sparkles,
  Library,
  Settings,
  FileCheck2,
  Video,
} from "lucide-react";
import ThemeToggle from "./ThemeToggle";

const NAVIGATION_CONFIG = {
  PRINCIPAL: [
    { label: "Executive Dashboard", to: "/principal/dashboard", icon: LayoutDashboard },
    { label: "Live Meetings", to: "/principal/meetings", icon: Video },
    { label: "Attendance Control", to: "/principal/attendance", icon: UserCheck },
    { label: "Examinations Oversight", to: "/principal/examinations", icon: FileCheck2 },
    { label: "Students Directory", to: "/principal/students-directory", icon: GraduationCap },
    { label: "Faculty Directory", to: "/principal/teachers-directory", icon: Users },
    { label: "Librarians Directory", to: "/principal/librarians-directory", icon: Library },
    { label: "Class Sections", to: "/management/classes", icon: School },
    { label: "Subjects & Allocations", to: "/management/subjects", icon: BookOpen },
    { label: "Timetable", to: "/management/timetable", icon: CalendarDays },
    { label: "AI Timetable Agent", to: "/principal/ai-timetable", icon: Sparkles },
    { label: "Library Books & Stock", to: "/principal/library", icon: BookMarked },
    { label: "School Notices", to: "/management/notices", icon: Megaphone },
    { label: "Appoint Head Management", to: "/management/register-teacher", icon: ShieldCheck },
    { label: "My Profile", to: "/profile", icon: User },
  ],
  MANAGEMENT_HEAD: [
    { label: "Dashboard", to: "/management/dashboard", icon: LayoutDashboard },
    { label: "Leadership Meetings", to: "/management/meetings", icon: Video },
    { label: "Attendance Management", to: "/management/attendance", icon: UserCheck },
    { label: "Examinations Oversight", to: "/management/examinations", icon: FileCheck2 },
    { label: "Students Directory", to: "/management/students-directory", icon: GraduationCap },
    { label: "Faculty Directory", to: "/management/teachers-directory", icon: Users },
    { label: "Librarians Directory", to: "/management/librarians-directory", icon: Library },
    { label: "Class Sections", to: "/management/classes", icon: School },
    { label: "Subjects & Allocations", to: "/management/subjects", icon: BookOpen },
    { label: "Timetable", to: "/management/timetable", icon: CalendarDays },
    { label: "AI Timetable Agent", to: "/management/ai-timetable", icon: Sparkles },
    { label: "Library Books & Stock", to: "/management/library", icon: BookMarked },
    { label: "Notices", to: "/management/notices", icon: Megaphone },
    { label: "Register Student", to: "/management/register-student", icon: GraduationCap },
    { label: "Register Faculty / Staff", to: "/management/register-teacher", icon: Users },
    { label: "My Profile", to: "/profile", icon: User },
  ],
  MANAGEMENT_STAFF: [
    { label: "Dashboard", to: "/management/dashboard", icon: LayoutDashboard },
    { label: "Leadership Meetings", to: "/management/meetings", icon: Video },
    { label: "Attendance Management", to: "/management/attendance", icon: UserCheck },
    { label: "Examinations Oversight", to: "/management/examinations", icon: FileCheck2 },
    { label: "Students Directory", to: "/management/students-directory", icon: GraduationCap },
    { label: "Faculty Directory", to: "/management/teachers-directory", icon: Users },
    { label: "Librarians Directory", to: "/management/librarians-directory", icon: Library },
    { label: "Class Sections", to: "/management/classes", icon: School },
    { label: "Subjects & Allocations", to: "/management/subjects", icon: BookOpen },
    { label: "Timetable", to: "/management/timetable", icon: CalendarDays },
    { label: "AI Timetable Agent", to: "/management/ai-timetable", icon: Sparkles },
    { label: "Library Books & Stock", to: "/management/library", icon: BookMarked },
    { label: "Notices", to: "/management/notices", icon: Megaphone },
    { label: "Register Student", to: "/management/register-student", icon: GraduationCap },
    { label: "Register Faculty / Staff", to: "/management/register-teacher", icon: Users },
    { label: "My Profile", to: "/profile", icon: User },
  ],
  TEACHER: [
    { label: "Dashboard", to: "/teacher/dashboard", icon: LayoutDashboard },
    { label: "Live Classes & Meetings", to: "/teacher/live-classes", icon: Video },
    { label: "Academic Results & Evaluations", to: "/teacher/academic-results", icon: Award },
    { label: "Students Directory", to: "/teacher/students-directory", icon: GraduationCap },
    { label: "Teachers Directory", to: "/teacher/teachers/directory", icon: Users },
    { label: "Attendance", to: "/teacher/attendance", icon: UserCheck },
    { label: "Tests & Examinations", to: "/teacher/examinations", icon: FileCheck2 },
    { label: "Assignments & Marks", to: "/teacher/assignments", icon: ClipboardList },
    { label: "Timetable (My & Class)", to: "/teacher/timetable", icon: CalendarDays },
    { label: "Library", to: "/teacher/library", icon: Library },
    { label: "School Notices", to: "/notices", icon: Megaphone },
    { label: "My Profile", to: "/profile", icon: User },
  ],
  STUDENT: [
    { label: "Dashboard", to: "/student/dashboard", icon: LayoutDashboard },
    { label: "Live Video Classes", to: "/student/live-classes", icon: Video },
    { label: "My Attendance", to: "/student/attendance", icon: UserCheck },
    { label: "My Examinations", to: "/student/examinations", icon: FileCheck2 },
    { label: "Assignments & Marks", to: "/student/assignments", icon: Award },
    { label: "Class Timetable", to: "/student/timetable", icon: CalendarDays },
    { label: "Library", to: "/student/library", icon: Library },
    { label: "School Notices", to: "/notices", icon: Megaphone },
    { label: "My Profile", to: "/profile", icon: User },
  ],
  LIBRARIAN: [
    { label: "Dashboard", to: "/librarian/dashboard", icon: LayoutDashboard },
    { label: "Book Catalog", to: "/librarian/books", icon: BookOpen },
    { label: "Issue Book", to: "/librarian/issue", icon: BookMarked },
    { label: "Issued Books", to: "/librarian/issued-books", icon: ClipboardList },
    { label: "Overdue Books", to: "/librarian/overdue", icon: AlertTriangle },
    { label: "Reservations", to: "/librarian/reservations", icon: CalendarDays },
    { label: "Timetable", to: "/librarian/timetable", icon: Clock },
    { label: "Library Policy", to: "/librarian/policy", icon: Settings },
    { label: "My Profile", to: "/profile", icon: User },
  ],
};

const ROLE_METADATA = {
  PRINCIPAL: {
    portalName: "Principal Portal",
    badgeColor: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    sessionText: "Institutional Governance & Leadership",
    activeColor: "bg-emerald-600 shadow-emerald-600/30 text-white",
  },
  MANAGEMENT: {
    portalName: "Management Portal",
    badgeColor: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    sessionText: "Academic Administration",
    activeColor: "bg-emerald-600 shadow-emerald-600/30 text-white",
  },
  TEACHER: {
    portalName: "Faculty Portal",
    badgeColor: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    sessionText: "Educator & Evaluation",
    activeColor: "bg-emerald-600 shadow-emerald-600/30 text-white",
  },
  STUDENT: {
    portalName: "Student Portal",
    badgeColor: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    sessionText: "Learner Workspace",
    activeColor: "bg-emerald-600 shadow-emerald-600/30 text-white",
  },
  LIBRARIAN: {
    portalName: "Library Portal",
    badgeColor: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    sessionText: "Library Administration",
    activeColor: "bg-emerald-600 shadow-emerald-600/30 text-white",
  },
};

export default function Sidebar({
  role = null,
  isOpen = false,
  onClose = () => {},
  customNav = null,
}) {
  const location = useLocation();
  const navigate = useNavigate();

  const storedRole =
    localStorage.getItem("role") ||
    sessionStorage.getItem("role") ||
    "";
  const userRole = (role || storedRole || "MANAGEMENT").toUpperCase();
  const managementLevel = (
    localStorage.getItem("management_level") ||
    sessionStorage.getItem("management_level") ||
    ""
  ).toUpperCase();

  const effectiveKey =
    userRole === "MANAGEMENT"
      ? managementLevel === "HEAD"
        ? "MANAGEMENT_HEAD"
        : "MANAGEMENT_STAFF"
      : userRole;

  const meta = ROLE_METADATA[userRole] || ROLE_METADATA.MANAGEMENT;
  const navItems = customNav || NAVIGATION_CONFIG[effectiveKey] || NAVIGATION_CONFIG[userRole] || NAVIGATION_CONFIG.MANAGEMENT_STAFF;

  const storedUsername =
    localStorage.getItem("username") ||
    sessionStorage.getItem("username") ||
    "User";

  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    let rafId = null;

    const computeScroll = () => {
      rafId = null;
      const docEl = document.documentElement;
      const scrollTop = window.scrollY || docEl.scrollTop || 0;
      const maxScroll = Math.max(0, docEl.scrollHeight - window.innerHeight);
      if (maxScroll <= 1) {
        setScrollProgress(0);
        return;
      }
      // Clamp 0..1; snap to 1 when within 2px of page bottom so green dot reaches the exact bottom
      const raw = scrollTop >= maxScroll - 2 ? 1 : scrollTop / maxScroll;
      setScrollProgress(Math.min(1, Math.max(0, raw)));
    };

    const scheduleCompute = () => {
      if (rafId == null) {
        rafId = window.requestAnimationFrame(computeScroll);
      }
    };

    computeScroll();
    window.addEventListener("scroll", scheduleCompute, { passive: true });
    window.addEventListener("resize", scheduleCompute, { passive: true });

    let ro;
    if (typeof ResizeObserver !== "undefined" && document.body) {
      ro = new ResizeObserver(scheduleCompute);
      ro.observe(document.body);
    }

    return () => {
      if (rafId != null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", scheduleCompute);
      window.removeEventListener("resize", scheduleCompute);
      if (ro) ro.disconnect();
    };
  }, [location.pathname]);

  const progressPct = (scrollProgress * 100).toFixed(2);
  const dotTopCalc = `calc(${progressPct}% - ${(scrollProgress * 12).toFixed(2)}px)`;

  const handleLogout = () => {
    onClose();
    navigate("/logout");
  };

  return (
    <>
      {/* Responsive Mobile/Foldable/Tablet Vertical Scroll Progress Rail (shown only below lg) */}
      {!isOpen && (
        <div
          aria-hidden="true"
          className="lg:hidden fixed inset-y-3 left-0.5 z-40 w-3 flex justify-center pointer-events-none"
        >
          <div className="relative h-full w-[3px] rounded-full bg-slate-300/75 dark:bg-slate-700/75">
            <div
              className="w-full rounded-full bg-gradient-to-b from-emerald-500 via-emerald-400 to-green-400 transition-[height] duration-75"
              style={{ height: `${progressPct}%` }}
            />
            <span
              className="absolute left-1/2 -translate-x-1/2 size-3 rounded-full bg-green-500 ring-2 ring-white dark:ring-slate-900 shadow-[0_0_9px_rgba(34,197,94,0.9)] transition-[top] duration-75"
              style={{ top: dotTopCalc }}
            />
          </div>
        </div>
      )}

      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs lg:hidden transition-opacity"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Main Sidebar Aside */}
      <aside
        id="app-sidebar"
        className={`fixed inset-y-0 left-0 z-50 flex w-72 shrink-0 flex-col transition-all duration-300 ease-in-out lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          isOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full"
        } border-r border-slate-400 bg-gradient-to-r from-blue-50 via-slate-200 to-indigo-100 text-slate-900 dark:border-slate-800/90 dark:bg-gradient-to-r dark:from-slate-950 dark:via-slate-900 dark:to-emerald-950 dark:text-slate-200`}
      >
        {/* Integrated Desktop Vertical Scroll Progress Track & Moving Green Dot (lg+ only) */}
        <div
          aria-hidden="true"
          title={`Page scroll progress: ${Math.round(scrollProgress * 100)}%`}
          className="hidden lg:flex absolute inset-y-3 -right-[5.5px] z-30 w-3 justify-center pointer-events-none"
        >
          <div className="relative h-full w-[3px] rounded-full bg-slate-300/80 dark:bg-slate-700/80">
            <div
              className="w-full rounded-full bg-gradient-to-b from-emerald-500 via-emerald-400 to-green-400"
              style={{ height: `${progressPct}%` }}
            />
            <span
              className="absolute left-1/2 -translate-x-1/2 size-3 rounded-full bg-green-500 ring-2 ring-white dark:ring-slate-900 shadow-[0_0_10px_rgba(34,197,94,0.9)]"
              style={{ top: dotTopCalc }}
            />
          </div>
        </div>
        {/* Brand Header */}
        <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800/80 px-5 py-4.5">
          <Link
            to={
              userRole === "TEACHER"
                ? "/teacher/dashboard"
                : userRole === "STUDENT"
                ? "/student/dashboard"
                : userRole === "LIBRARIAN"
                ? "/librarian/dashboard"
                : userRole === "PRINCIPAL"
                ? "/principal/dashboard"
                : "/management/dashboard"
            }
            className="flex items-center gap-3 group"
          >
            <div className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white shadow-md shadow-emerald-500/25 transition-transform duration-300 group-hover:scale-105">
              <School size={20} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                  Drishya
                </span>
                <span className="rounded-md bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                  SMS
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
                {meta.portalName}
              </p>
            </div>
          </Link>

          <button
            type="button"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-white lg:hidden"
            onClick={onClose}
            aria-label="Close sidebar"
          >
            <X size={18} />
          </button>
        </div>

        {/* Active Session & Theme Toggle Strip */}
        <div className="mx-4 mt-3 rounded-xl border border-slate-200/80 bg-slate-50/80 p-2.5 dark:border-slate-800/80 dark:bg-slate-900/50">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
              {meta.sessionText}
            </span>
            <ThemeToggle compact />
          </div>
        </div>

        {/* Navigation Section */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3.5 py-4">
          <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">
            Navigation Menu
          </p>

          {navItems.map(({ label, to, icon: Icon }) => {
            const isActive =
              location.pathname === to ||
              (to !== "/management/dashboard" &&
                to !== "/teacher/dashboard" &&
                to !== "/student/dashboard" &&
                location.pathname.startsWith(to));

            return (
              <Link
                key={to}
                to={to}
                onClick={onClose}
                className={`group flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-semibold transition-all ${
                  isActive
                    ? `${meta.activeColor} shadow-xs font-bold`
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Icon
                    size={17}
                    className={
                      isActive
                        ? "text-white"
                        : "text-slate-800 group-hover:text-emerald-600 dark:text-slate-300 dark:group-hover:text-emerald-400 transition-colors"
                    }
                  />
                  <span>{label}</span>
                </div>
                {isActive && (
                  <span className="size-1.5 rounded-full bg-white animate-pulse" />
                )}
              </Link>
            );
          })}
        </nav>

        {/* User Card & Quick Profile & Logout */}
        <div className="border-t border-slate-200 dark:border-slate-800/80 p-3 bg-slate-50/70 dark:bg-slate-950">
          <div className="mb-2 flex items-center gap-2.5 px-2 py-1">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600/10 text-emerald-600 dark:bg-emerald-600/20 dark:text-emerald-300 font-bold border border-emerald-200 dark:border-emerald-500/20">
              {storedUsername.charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                {storedUsername}
              </p>
              <span className={`inline-block rounded-md px-1.5 py-0.2 text-[10px] font-bold border ${meta.badgeColor}`}>
                {userRole}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <Link
              to="/profile"
              onClick={onClose}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors"
            >
              <User size={13} />
              <span>Profile</span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/50 px-2 py-1.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-100/70 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-400 dark:hover:bg-rose-900/50 transition-colors"
            >
              <LogOut size={13} />
              <span>Log out</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
