import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Eye,
  EyeOff,
  Lock,
  User,
  GraduationCap,
  Shield,
  BookOpen,
  Users,
  ArrowRight,
  School,
  Sparkles,
  CalendarDays,
  Bell,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import api from "../../services/api";
import ThemeToggle from "../../components/ThemeToggle";
import TypingText from "../../effect/Typing";

const roleRoutes = {
  STUDENT: "/student/dashboard",
  TEACHER: "/teacher/dashboard",
  MANAGEMENT: "/management/dashboard",
  PRINCIPAL: "/principal/dashboard",
  LIBRARIAN: "/librarian/dashboard",
};

const ROLES = [
  { role: "PRINCIPAL", label: "Principal", user: "principal", icon: Shield },
  { role: "MANAGEMENT", label: "Management", user: "samyak", icon: School },
  { role: "TEACHER", label: "Teacher", user: "Raghu", icon: Users },
  { role: "LIBRARIAN", label: "Librarian", user: "librarian", icon: BookOpen },
  { role: "STUDENT", label: "Student", user: "Priya", icon: GraduationCap },
];

export default function Login() {
  const navigate = useNavigate();

  const [form, setForm] = useState({
    username: "",
    password: "",
  });

  const [selectedRole, setSelectedRole] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleChange = (e) => {
    setForm((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleRoleSelect = (roleItem) => {
    setSelectedRole(roleItem.role);
    setForm((prev) => ({
      ...prev,
      username: roleItem.user,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await api.post("/users/login/", {
        username: form.username.trim(),
        password: form.password,
      });

      const { access, refresh, username, role, management_level } = response.data;
      const normalizedRole = role?.toUpperCase();

      if (!access || !refresh || !roleRoutes[normalizedRole]) {
        setError("Invalid login response or unsupported user role.");
        return;
      }

      // Clear previous sessions
      localStorage.removeItem("access");
      localStorage.removeItem("refresh");
      localStorage.removeItem("role");
      localStorage.removeItem("username");
      localStorage.removeItem("management_level");

      sessionStorage.removeItem("access");
      sessionStorage.removeItem("refresh");
      sessionStorage.removeItem("role");
      sessionStorage.removeItem("username");
      sessionStorage.removeItem("management_level");

      const storage = rememberMe ? localStorage : sessionStorage;

      storage.setItem("access", access);
      storage.setItem("refresh", refresh);
      storage.setItem("role", normalizedRole);
      storage.setItem("username", username || form.username.trim());
      storage.setItem("management_level", management_level || "");

      navigate(roleRoutes[normalizedRole], { replace: true });
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        err.response?.data?.non_field_errors?.[0] ||
        "Authentication failed. Please check your credentials."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 flex flex-col justify-between selection:bg-emerald-500 selection:text-white">
      {/* Subtle Ambient Glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 -left-32 size-[420px] rounded-full bg-emerald-600/15 blur-[120px]" />
        <div className="absolute top-1/2 -right-32 size-[450px] rounded-full bg-teal-600/15 blur-[140px]" />
        <div className="absolute -bottom-32 left-1/3 size-[400px] rounded-full bg-emerald-500/10 blur-[120px]" />
      </div>

      {/* Top Bar with Theme Toggle */}
      <header className="relative z-20 flex items-center justify-between px-6 py-4 max-w-7xl mx-auto w-full">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-xl bg-linear-to-tr from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/20">
            <GraduationCap size={20} />
          </div>
          <span className="text-lg font-bold tracking-tight text-orange-400 dark:text-white">
            Drishya <span className="text-xs font-semibold text-emerald-400">SMS</span>
          </span>
        </div>

        <div className="flex items-center gap-3">
          <ThemeToggle compact />
        </div>
      </header>

      {/* Main Container */}
      <main className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-6 my-auto">
        <div className="w-full max-w-4xl grid lg:grid-cols-12 gap-8 items-center">
          {/* Left: Minimal Clean Sign In Card */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="lg:col-span-7 w-full max-w-md mx-auto"
          >
            <div className="rounded-3xl border border-white/10 bg-slate-900/80 p-7 sm:p-9 shadow-2xl backdrop-blur-xl">
              {/* Header */}
              <div className="mb-6">
                <h1 className="text-3xl font-bold tracking-tight text-white">
                  Welcome back
                </h1>
                <p className="text-xs text-slate-400 mt-1">
                  Sign in to your institutional account
                </p>
              </div>

              {/* Form */}
              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Username */}
                <div>
                  <label htmlFor="username" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Username
                  </label>
                  <div className="relative flex items-center">
                    <User size={16} className="absolute left-3.5 text-slate-500 pointer-events-none" />
                    <input
                      id="username"
                      name="username"
                      type="text"
                      placeholder="Enter username"
                      value={form.username}
                      onChange={handleChange}
                      required
                      autoComplete="username"
                      className="w-full rounded-xl border border-slate-700/80 bg-slate-800/60 py-2.5 pl-10 pr-3 text-xs sm:text-sm text-white placeholder:text-slate-500 outline-none transition-colors focus:border-emerald-500 focus:bg-slate-800 focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                {/* Password */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="password" className="text-xs font-medium text-slate-300">
                      Password
                    </label>
                    <a
                      href="#forgot"
                      onClick={(e) => {
                        e.preventDefault();
                        setError("Contact school administrator to reset credentials.");
                      }}
                      className="text-xs text-emerald-400 hover:text-emerald-300 transition-colors"
                    >
                      Forgot password?
                    </a>
                  </div>
                  <div className="relative flex items-center">
                    <Lock size={16} className="absolute left-3.5 text-slate-500 pointer-events-none" />
                    <input
                      id="password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="Enter password"
                      value={form.password}
                      onChange={handleChange}
                      required
                      autoComplete="current-password"
                      className="w-full rounded-xl border border-slate-700/80 bg-slate-800/60 py-2.5 pl-10 pr-10 text-xs sm:text-sm text-white placeholder:text-slate-500 outline-none transition-colors focus:border-emerald-500 focus:bg-slate-800 focus:ring-1 focus:ring-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 p-1 text-slate-400 hover:text-white transition-colors"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                {/* Remember Me */}
                <div className="flex items-center">
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="size-3.5 rounded border-slate-700 bg-slate-800 text-emerald-600 focus:ring-0 accent-emerald-600"
                    />
                    <span>Remember me</span>
                  </label>
                </div>

                {/* Error Banner */}
                {error && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300"
                  >
                    <AlertCircle size={15} className="shrink-0 text-rose-400" />
                    <span>{error}</span>
                  </motion.div>
                )}

                {/* Sign In Button */}
                <motion.button
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.98 }}
                  type="submit"
                  disabled={loading}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-linear-to-r from-emerald-600 to-teal-600 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-emerald-600/25 transition-all hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 cursor-pointer"
                >
                  {loading ? (
                    <span className="size-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  ) : (
                    <>
                      <span>Sign In</span>
                      <ArrowRight size={15} />
                    </>
                  )}
                </motion.button>
              </form>

              {/* Bottom Public Links */}
              <div className="mt-6 pt-5 border-t border-slate-800 text-center text-xs text-slate-400 sm:hidden flex justify-center gap-4">
                <Link to="/timetable" className="hover:text-white">Timetable</Link>
                <span>•</span>
                <Link to="/notifications" className="hover:text-white">Notices</Link>
              </div>
            </div>
          </motion.div>

          {/* Right: Decent, Minimal Graphic Showcase (Desktop) */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.4, delay: 0.1 }}
            className="hidden lg:flex lg:col-span-5 flex-col justify-center space-y-6 pl-4"
          >
            <div className="space-y-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 text-xs font-medium text-emerald-400">
                <Sparkles size={13} />
                Smart School Management
              </span>
              <h2 className="fade-up text-3xl font-extrabold text-orange-500 tracking-tight leading-snug">
                <span className="fade-up [animation-delay:0.5s]">Unified </span>
                <span className="fade-up [animation-delay:1.0s]">Portal </span>
                <span className="fade-up [animation-delay:1.5s]">for</span> <br />
                <span className="bg-linear-to-r from-emerald-300 to-teal-300 bg-clip-text text-transparent animate__animated animate__fadeInRight">
                  <TypingText />
                </span>
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Seamless coordination for leadership, faculty, students, and librarians.
              </p>
            </div>

            {/* Clean Feature List */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center gap-3 p-3 rounded-2xl border border-white/5 bg-slate-900/50">
                <div className="size-8 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/20">
                  <Shield size={16} />
                </div>
                <div>
                  <p className="text-xs font-semibold text-white">Role-Based Access</p>
                  <p className="text-[11px] text-slate-400">Tailored workspace for every role</p>
                </div>
              </div>

              <div className="flex items-center gap-3 p-3 rounded-2xl border border-white/5 bg-slate-900/50">
                <div className="size-8 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/20">
                  <CheckCircle2 size={16} />
                </div>
                <div>
                  <p className="text-xs font-semibold text-white">Live Academic Operations</p>
                  <p className="text-[11px] text-slate-400">Timetable, marks, assignments & library</p>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </main>

      {/* Clean Minimal Footer */}
      <footer className="relative z-10 px-6 py-4 text-center text-xs text-slate-500 max-w-7xl mx-auto w-full">
        <span>© {new Date().getFullYear()} Drishya Student Management System. Made by Samyak </span>
      </footer>
    </div>
  );
}
