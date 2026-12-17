import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Menu, Bell, User, LogOut } from "lucide-react";
import ThemeToggle from "./ThemeToggle";

export default function DashboardHeader({
  title = "Dashboard",
  subtitle = "",
  onOpenSidebar = () => {},
  actions = null,
  unreadNoticeCount = 0,
}) {
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      const scrollY =
        window.scrollY ||
        document.documentElement.scrollTop ||
        document.body.scrollTop ||
        0;
      setIsScrolled(scrollY > 4);
    };
    window.addEventListener("scroll", handleScroll, { passive: true, capture: true });
    document.addEventListener("scroll", handleScroll, { passive: true, capture: true });
    handleScroll();
    return () => {
      window.removeEventListener("scroll", handleScroll, { capture: true });
      document.removeEventListener("scroll", handleScroll, { capture: true });
    };
  }, []);

  const username =
    localStorage.getItem("username") ||
    sessionStorage.getItem("username") ||
    "User";

  const rawRole = (
    localStorage.getItem("role") ||
    sessionStorage.getItem("role") ||
    "USER"
  ).toUpperCase();

  const managementLevel = (
    localStorage.getItem("management_level") ||
    sessionStorage.getItem("management_level") ||
    ""
  ).toUpperCase();

  let roleDisplay = rawRole;
  if (rawRole === "MANAGEMENT") {
    if (managementLevel === "HEAD") {
      roleDisplay = "Management (Head)";
    } else if (managementLevel === "STAFF") {
      roleDisplay = "Management (Staff)";
    } else {
      roleDisplay = "Management";
    }
  } else if (rawRole === "PRINCIPAL") {
    roleDisplay = "Principal";
  } else if (rawRole === "TEACHER") {
    roleDisplay = "Teacher";
  } else if (rawRole === "LIBRARIAN") {
    roleDisplay = "Librarian";
  } else if (rawRole === "STUDENT") {
    roleDisplay = "Student";
  }

  return (
    <header
      className={`sticky top-0 z-40 flex items-center justify-between px-3.5 sm:px-6 py-3 navbar-glass transition-all duration-300 ${
        isScrolled ? "is-scrolled" : ""
      }`}
    >
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label="Open navigation menu"
          className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white lg:hidden transition-colors"
        >
          <Menu size={18} />
        </button>

        <div className="min-w-0">
          <h1 className="text-base sm:text-lg lg:text-xl font-bold tracking-tight text-slate-900 dark:text-white truncate">
            {title}
          </h1>
          {subtitle && (
            <p className="hidden text-xs text-slate-500 dark:text-slate-400 sm:block truncate max-w-md lg:max-w-xl">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-2.5">
        {actions}

        {/* Global Notices link */}
        <Link
          to="/notices"
          className="relative flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-emerald-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white transition-colors"
          title={unreadNoticeCount > 0 ? `${unreadNoticeCount} unread notices` : "School Notices"}
        >
          <Bell size={16} />
          {unreadNoticeCount > 0 && (
            <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
              {unreadNoticeCount}
            </span>
          )}
        </Link>

        {/* Theme Toggle */}
        <ThemeToggle compact />

        {/* User Profile Pill */}
        <Link
          to="/profile"
          title={`${username} (${roleDisplay})`}
          className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1 pr-2.5 sm:pr-3 hover:bg-slate-100 hover:border-emerald-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800 dark:hover:border-emerald-700 transition-colors"
        >
          <div className="flex size-7 items-center justify-center rounded-lg bg-emerald-600 text-xs font-bold text-white shadow-xs">
            {username.charAt(0).toUpperCase()}
          </div>
          <div className="hidden text-left sm:block">
            <p className="text-xs font-bold text-slate-800 dark:text-slate-200 leading-none truncate max-w-[100px] sm:max-w-[140px]">
              {username}
            </p>
            <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold leading-none mt-0.5">
              {roleDisplay}
            </p>
          </div>
        </Link>

        {/* Top Logout Button */}
        <Link
          to="/logout"
          title="Logout"
          className="flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 hover:border-rose-300 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-900/50 transition-colors shrink-0"
        >
          <LogOut size={14} />
          <span className="hidden sm:inline">Logout</span>
        </Link>
      </div>
    </header>
  );
}
