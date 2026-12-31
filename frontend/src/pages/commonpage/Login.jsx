import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, Link, useSearchParams, useLocation } from "react-router-dom";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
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
  CalendarDays,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  BarChart3,
  FileCheck2,
  Library,
  Compass,
  Mail,
  KeyRound,
  X,
} from "lucide-react";
import { toast } from "sonner";
import api from "../../services/api";
import {
  clearAuthSession,
  recordUserActivity,
} from "../../services/authSession";
import ThemeToggle from "../../components/ThemeToggle";
import TypingText from "../../effect/Typing";
import ThreeLoginCanvas from "../../components/ThreeLoginCanvas";

gsap.registerPlugin(ScrollTrigger);

const roleRoutes = {
  STUDENT: "/student/dashboard",
  TEACHER: "/teacher/dashboard",
  MANAGEMENT: "/management/dashboard",
  PRINCIPAL: "/principal/dashboard",
  LIBRARIAN: "/librarian/dashboard",
};

const ROLES = [
  {
    role: "PRINCIPAL",
    label: "Principal",
    user: "principal",
    icon: Shield,
    desc: "Executive campus governance, school-wide academic analytics & class rosters.",
    badge: "Leadership",
  },
  {
    role: "MANAGEMENT",
    label: "Management",
    user: "samyak",
    icon: School,
    desc: "Admissions, timetable matrix, subject allocations & staff coordination.",
    badge: "Admin",
  },
  {
    role: "TEACHER",
    label: "Teacher",
    user: "Raghu",
    icon: Users,
    desc: "Online examinations, automatic evaluation, attendance & student grading.",
    badge: "Faculty",
  },
  {
    role: "LIBRARIAN",
    label: "Librarian",
    user: "librarian",
    icon: BookOpen,
    desc: "Book catalog tracking, issue/return cycles, reservations & fine policy.",
    badge: "Library",
  },
  {
    role: "STUDENT",
    label: "Student",
    user: "Priya",
    icon: GraduationCap,
    desc: "Timed examinations, assignment uploads, live timetable & performance marks.",
    badge: "Scholar",
  },
];

const CAMPUS_FEATURES = [
  {
    title: "3D Interactive Academic Hub",
    desc: "Unified workspace connecting leadership, educators, librarians, and scholars in real time.",
    icon: Compass,
    tag: "Core Architecture",
  },
  {
    title: "Smart Test & Auto-Evaluation",
    desc: "Timed exams with auto-submit protection, instant MCQ grading, and detailed answer inspection.",
    icon: FileCheck2,
    tag: "Examinations",
  },
  {
    title: "Performance Analytics & KPIs",
    desc: "Visual grade distributions, subject bar comparisons, and student dossiers for management.",
    icon: BarChart3,
    tag: "Analytics",
  },
  {
    title: "Digital Library & Attendance",
    desc: "Live attendance tracking, catalog reservations, and class timetables synced institution-wide.",
    icon: Library,
    tag: "Operations",
  },
];

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const pageRef = useRef(null);
  const lenisRef = useRef(null);
  const scrollProgressRef = useRef(0);

  const [form, setForm] = useState({
    username: "",
    password: "",
  });

  const [savedUsernames, setSavedUsernames] = useState(() => {
    try {
      const raw = localStorage.getItem("drishya_saved_usernames");
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [savePassword, setSavePassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(() => {
    if (location.state?.timedOut) {
      return "Your session timed out after 15 minutes of inactivity. Please sign in again.";
    }
    if (location.state?.authRequired) {
      return "Please sign in with your credentials to continue.";
    }
    return "";
  });

  // Forgot / Reset Password Modal State (lazily initialized from URL reset params if present)
  const initialUid = searchParams.get("uid") || "";
  const initialToken = searchParams.get("token") || "";
  const [forgotOpen, setForgotOpen] = useState(Boolean(initialUid && initialToken));
  const [forgotStep, setForgotStep] = useState(initialUid && initialToken ? "reset" : "request"); // "request" | "reset"
  const [forgotForm, setForgotForm] = useState({
    email: "",
    otp: "",
    uid: initialUid,
    token: initialToken,
    new_password: "",
    confirm_password: "",
  });
  const [forgotLoading, setForgotLoading] = useState(false);
  const [showResetPw, setShowResetPw] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) return;

    // 1. Initialize Lenis Smooth Scroll
    const lenis = new Lenis({
      duration: 1.2,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      wheelMultiplier: 0.95,
    });
    lenisRef.current = lenis;

    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    // 2. GSAP Entrance + ScrollTrigger Choreography
    const ctx = gsap.context(() => {
      // Master page scroll progress -> drives Three.js 3D camera/object transforms
      ScrollTrigger.create({
        trigger: pageRef.current,
        start: "top top",
        end: "bottom bottom",
        scrub: true,
        onUpdate: (self) => {
          scrollProgressRef.current = self.progress;
        },
      });

      // Hero Entrance Timeline (above the fold)
      const introTl = gsap.timeline({ defaults: { ease: "power3.out" } });
      introTl
        .fromTo(
          ".gsap-login-card",
          { y: 34, opacity: 0, scale: 0.96 },
          { y: 0, opacity: 1, scale: 1, duration: 0.8, clearProps: "transform,opacity" }
        )
        .fromTo(
          ".gsap-hero-stagger",
          { y: 24, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.65, stagger: 0.1, clearProps: "transform,opacity" },
          "-=0.45"
        );

      // Scroll-Triggered Fade Out on Hero Section as user scrolls down
      gsap.utils.toArray(".gsap-fade-out", pageRef.current).forEach((el) => {
        gsap.fromTo(
          el,
          { opacity: 1, y: 0, scale: 1 },
          {
            opacity: 0.12,
            y: -45,
            scale: 0.96,
            ease: "none",
            scrollTrigger: {
              trigger: "#login-hero-section",
              start: "top top",
              end: "bottom top",
              scrub: 0.85,
              invalidateOnRefresh: true,
            },
          }
        );
      });

      // Parallax depth orbs & 3D HUD badges
      gsap.utils.toArray(".gsap-parallax", pageRef.current).forEach((el) => {
        const speed = Number(el.dataset.speed ?? -36);
        gsap.to(el, {
          y: speed,
          ease: "none",
          scrollTrigger: {
            trigger: el.closest("section") || el,
            start: "top bottom",
            end: "bottom top",
            scrub: 1,
            invalidateOnRefresh: true,
          },
        });
      });

      // Parallax Reveal for 3D Campus Showcase panels
      gsap.utils.toArray(".gsap-parallax-reveal", pageRef.current).forEach((el) => {
        const offset = Number(el.dataset.offset ?? 48);
        gsap.fromTo(
          el,
          { y: offset, opacity: 0.1, scale: 0.95 },
          {
            y: 0,
            opacity: 1,
            scale: 1,
            ease: "power2.out",
            scrollTrigger: {
              trigger: el,
              start: "top 95%",
              end: "top 52%",
              scrub: 0.9,
              invalidateOnRefresh: true,
            },
          }
        );
      });

      // Staggered Reveal for Role Portals & Feature Grids
      gsap.utils.toArray(".gsap-stagger-group", pageRef.current).forEach((group) => {
        const items = group.querySelectorAll(".gsap-stagger-item");
        if (!items.length) return;
        gsap.fromTo(
          items,
          { y: 32, opacity: 0, scale: 0.96 },
          {
            y: 0,
            opacity: 1,
            scale: 1,
            duration: 0.65,
            stagger: 0.09,
            ease: "power3.out",
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: group,
              start: "top 88%",
              once: true,
            },
          }
        );
      });
    }, pageRef);

    const rafId = requestAnimationFrame(() => ScrollTrigger.refresh());

    return () => {
      cancelAnimationFrame(rafId);
      ctx.revert();
      gsap.ticker.remove(tick);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  const handleChange = (e) => {
    setForm((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleRoleSelect = (roleItem, scrollToForm = false) => {
    setForm((prev) => ({
      ...prev,
      username: roleItem.user,
    }));
    if (scrollToForm && lenisRef.current) {
      lenisRef.current.scrollTo(0, { duration: 1.0 });
    } else if (scrollToForm) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleScrollToShowcase = () => {
    const el = document.getElementById("campus-architecture");
    if (!el) return;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(el, { offset: -20, duration: 1.1 });
    } else {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  const completeAuthSession = useCallback(
    async (data, credentialsUsed = null) => {
      const { access, refresh, username, role, management_level } = data;
      const normalizedRole = role?.toUpperCase();

      if (!access || !refresh || !roleRoutes[normalizedRole]) {
        setError("Invalid login response or unsupported user role.");
        return;
      }

      clearAuthSession();

      const storage = rememberMe ? localStorage : sessionStorage;
      const resolvedUser = username || credentialsUsed?.username || "";

      storage.setItem("access", access);
      storage.setItem("refresh", refresh);
      storage.setItem("role", normalizedRole);
      storage.setItem("username", resolvedUser);
      storage.setItem("management_level", management_level || "");
      recordUserActivity();

      if (savePassword && resolvedUser) {
        try {
          const nextSaved = [
            resolvedUser,
            ...savedUsernames.filter((u) => u !== resolvedUser),
          ].slice(0, 4);
          localStorage.setItem("drishya_saved_usernames", JSON.stringify(nextSaved));
          setSavedUsernames(nextSaved);

          if (
            credentialsUsed?.password &&
            typeof window !== "undefined" &&
            "PasswordCredential" in window &&
            navigator.credentials?.store
          ) {
            const cred = new window.PasswordCredential({
              id: resolvedUser,
              password: credentialsUsed.password,
              name: resolvedUser,
            });
            await navigator.credentials.store(cred).catch(() => {});
          }
        } catch {
          // Ignore browser credential storage restrictions cleanly
        }
      }

      navigate(roleRoutes[normalizedRole], { replace: true });
    },
    [navigate, rememberMe, savePassword, savedUsernames]
  );

  const handleForgotRequest = async (e) => {
    e.preventDefault();
    if (!forgotForm.email.trim()) {
      toast.error("Please enter your registered email or username.");
      return;
    }
    setForgotLoading(true);
    try {
      const res = await api.post("/users/forgot-password/", {
        identifier: forgotForm.email.trim(),
      });
      toast.success(
        res.data?.message ||
          "Password reset link and 6-digit code sent if your account has a registered email."
      );
      setForgotStep("reset");
    } catch (err) {
      toast.error(err.response?.data?.email?.[0] || "Failed to send reset email.");
    } finally {
      setForgotLoading(false);
    }
  };

  const handleForgotResetSubmit = async (e) => {
    e.preventDefault();
    if (forgotForm.new_password !== forgotForm.confirm_password) {
      toast.error("Passwords do not match.");
      return;
    }
    setForgotLoading(true);
    try {
      const payload = {
        new_password: forgotForm.new_password,
        confirm_password: forgotForm.confirm_password,
      };
      if (forgotForm.uid && forgotForm.token) {
        payload.uid = forgotForm.uid;
        payload.token = forgotForm.token;
      } else {
        payload.email = forgotForm.email.trim();
        payload.otp = forgotForm.otp.trim();
      }
      const res = await api.post("/users/reset-password/", payload);
      toast.success(res.data?.message || "Password reset successful! Sign in below.");
      setForgotOpen(false);
      setForgotStep("request");
      setForgotForm({
        email: "",
        otp: "",
        uid: "",
        token: "",
        new_password: "",
        confirm_password: "",
      });
      if (searchParams.get("uid")) setSearchParams({}, { replace: true });
    } catch (err) {
      const errData = err.response?.data || {};
      toast.error(
        errData.message ||
          errData.new_password?.[0] ||
          errData.confirm_password?.[0] ||
          "Failed to reset password."
      );
    } finally {
      setForgotLoading(false);
    }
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

      await completeAuthSession(response.data, {
        username: form.username.trim(),
        password: form.password,
      });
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
    <div
      ref={pageRef}
      className="auth-ambient-bg auth-stroke-icons relative min-h-screen w-full overflow-x-hidden bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 flex flex-col justify-between selection:bg-emerald-500 selection:text-white"
    >
      {/* Interactive Three.js 3D WebGL Background + Orbital Campus Core */}
      <ThreeLoginCanvas scrollProgressRef={scrollProgressRef} />

      {/* Subtle Ambient Glows with Parallax */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div
          data-speed="-40"
          className="gsap-parallax absolute -top-32 -left-32 size-[420px] rounded-full bg-emerald-600/15 blur-[120px]"
        />
        <div
          data-speed="45"
          className="gsap-parallax absolute top-1/2 -right-32 size-[450px] rounded-full bg-teal-600/15 blur-[140px]"
        />
        <div
          data-speed="-25"
          className="gsap-parallax absolute -bottom-32 left-1/3 size-[400px] rounded-full bg-emerald-500/10 blur-[120px]"
        />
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

      {/* SECTION 1: Hero Login + Three.js 3D Interactive Stage */}
      <section
        id="login-hero-section"
        className="relative z-10 min-h-[calc(100vh-80px)] flex flex-col items-center justify-center p-4 sm:p-6"
      >
        <div className="gsap-fade-out w-full max-w-5xl grid lg:grid-cols-12 gap-8 items-center my-auto">
          {/* Left: Frosted Glass Sign In Card */}
          <div className="gsap-login-card lg:col-span-6 w-full max-w-md mx-auto">
            <div className="auth-glass-card rounded-3xl border border-slate-200/90 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/70 p-7 sm:p-9 shadow-2xl shadow-slate-900/10 dark:shadow-slate-950/60 backdrop-blur-md">
              {/* Header */}
              <div className="mb-5">
                <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <svg
                    className="size-3.5 text-emerald-600 dark:text-emerald-400"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                    <path d="m9 12 2 2 4-4" />
                  </svg>
                  <span>Encrypted Campus Access</span>
                </div>
                <h1 className="text-3xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400">
                  Welcome back
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Sign in to your institutional account
                </p>
              </div>

              {/* Form */}
              <form method="post" autoComplete="on" onSubmit={handleSubmit} className="space-y-4">

                {/* Username */}
                <div>
                  <label htmlFor="username" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Username
                  </label>
                  <div className="auth-input-shimmer relative flex items-center">
                    <User
                      size={16}
                      strokeWidth={1.75}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="absolute left-3.5 z-10 text-slate-400 pointer-events-none"
                    />
                    <input
                      id="username"
                      name="username"
                      type="text"
                      placeholder="Enter username"
                      value={form.username}
                      onChange={handleChange}
                      required
                      autoComplete="username"
                      className="auth-input-field w-full rounded-xl py-2.5 pl-10 pr-3 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                    />
                  </div>
                </div>

                {/* Password */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="password" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotStep("request");
                        setForgotOpen(true);
                      }}
                      className="text-xs text-emerald-600 hover:text-emerald-500 dark:text-emerald-400 dark:hover:text-emerald-300 transition-colors cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="auth-input-shimmer relative flex items-center">
                    <Lock
                      size={16}
                      strokeWidth={1.75}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="absolute left-3.5 z-10 text-slate-400 pointer-events-none"
                    />
                    <input
                      id="password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="Enter password"
                      value={form.password}
                      onChange={handleChange}
                      required
                      autoComplete="current-password"
                      className="auth-input-field w-full rounded-xl py-2.5 pl-10 pr-10 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 z-10 p-1 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-300 transition-colors cursor-pointer"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? (
                        <EyeOff size={16} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
                      ) : (
                        <Eye size={16} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Remember Me & Save Password */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="size-3.5 rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-emerald-600 focus:ring-0 accent-emerald-600"
                    />
                    <span>Remember session</span>
                  </label>

                  <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={savePassword}
                      onChange={(e) => setSavePassword(e.target.checked)}
                      className="size-3.5 rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-emerald-600 focus:ring-0 accent-emerald-600"
                    />
                    <span>Save password</span>
                  </label>
                </div>

                {/* Error Banner */}
                {error && (
                  <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
                    <AlertCircle size={15} className="shrink-0 text-rose-500 dark:text-rose-400" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Sign In Button */}
                <button
                  type="submit"
                  disabled={loading}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-linear-to-r from-emerald-600 to-teal-600 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-emerald-600/25 transition-all hover:from-emerald-500 hover:to-teal-500 hover:scale-[1.01] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                >
                  {loading ? (
                    <span className="size-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  ) : (
                    <>
                      <span>Sign In</span>
                      <ArrowRight size={15} />
                    </>
                  )}
                </button>
              </form>

              {/* Bottom Public Links */}
              <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400 sm:hidden flex justify-center gap-4">
                <Link to="/timetable" className="hover:text-slate-900 dark:hover:text-white">Timetable</Link>
                <span>•</span>
                <Link to="/notifications" className="hover:text-slate-900 dark:hover:text-white">Notices</Link>
              </div>
            </div>
          </div>

          {/* Right: 3D Showcase Framing & Animated Typographic HUD (Desktop) */}
          <div className="hidden lg:flex lg:col-span-6 flex-col justify-center space-y-6 pl-6">
            <div className="gsap-hero-stagger space-y-3">
              <h2 className="text-3xl sm:text-4xl font-extrabold text-orange-500 tracking-tight leading-snug">
                Unified Portal for <br />
                <span className="bg-linear-to-r from-emerald-500 to-teal-400 dark:from-emerald-300 dark:to-teal-300 bg-clip-text text-transparent">
                  <TypingText />
                </span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-md backdrop-blur-xs rounded-xl bg-white/40 dark:bg-slate-900/40 p-3 border border-slate-200/60 dark:border-white/5">
                Move your cursor to interact with the 3D institutional core, or scroll smoothly below to explore all academic portals.
              </p>
            </div>

            {/* Interactive 3D Depth Floating Feature Pills */}
            <div className="gsap-hero-stagger space-y-3 pt-1 max-w-md">
              <div
                data-speed="-18"
                className="gsap-parallax flex items-center gap-3 p-3.5 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/75 dark:bg-slate-900/70 backdrop-blur-md shadow-lg shadow-slate-950/5"
              >
                <div className="size-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/25">
                  <Shield size={17} />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">Role-Based Access</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Tailored 3D-smooth workspace for every role</p>
                </div>
              </div>

              <div
                data-speed="14"
                className="gsap-parallax flex items-center gap-3 p-3.5 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/75 dark:bg-slate-900/70 backdrop-blur-md shadow-lg shadow-slate-950/5"
              >
                <div className="size-9 rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0 border border-teal-500/25">
                  <CheckCircle2 size={17} />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">Live Academic Operations</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Examinations, analytics, assignments & library</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Scroll Prompt Button */}
        <button
          type="button"
          onClick={handleScrollToShowcase}
          className="mt-6 inline-flex flex-col items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-emerald-500 transition-colors cursor-pointer"
        >
          <span>Scroll to Explore Institutional Ecosystem</span>
          <ChevronDown size={16} className="animate-bounce text-emerald-500" />
        </button>
      </section>

      {/* SECTION 2: Scroll-Triggered Parallax Reveal + Staggered Role Ecosystem */}
      <section
        id="campus-architecture"
        className="relative z-10 max-w-6xl mx-auto w-full px-4 sm:px-6 py-16 space-y-16"
      >
        {/* Parallax Reveal Showcase Banner */}
        <div
          data-offset="50"
          className="gsap-parallax-reveal rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl p-6 sm:p-10 shadow-2xl shadow-slate-950/10"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200/70 dark:border-slate-800 pb-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                <CalendarDays size={13} />
                <span>Next-Gen Campus Modules</span>
              </span>
              <h2 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Built for Every Academic Role
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
                Select any institutional portal card below to pre-fill your login role and launch into your dedicated dashboard.
              </p>
            </div>
          </div>

          {/* Staggered Reveal Role Cards */}
          <div className="gsap-stagger-group mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {ROLES.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.role}
                  type="button"
                  onClick={() => handleRoleSelect(item, true)}
                  className="gsap-stagger-item group text-left rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 p-4 hover:border-emerald-500/60 hover:-translate-y-1 transition-all shadow-xs cursor-pointer flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 group-hover:scale-110 transition-transform">
                        <Icon size={18} />
                      </div>
                      <span className="rounded-md bg-slate-200/70 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:text-slate-300">
                        {item.badge}
                      </span>
                    </div>
                    <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                      {item.label}
                    </h3>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      {item.desc}
                    </p>
                  </div>
                  <div className="mt-4 pt-2.5 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                    <span>Select Portal</span>
                    <ArrowRight size={13} className="group-hover:translate-x-1 transition-transform" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Staggered Reveal Feature Architecture Row */}
        <div className="gsap-stagger-group grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {CAMPUS_FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="gsap-stagger-item rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-slate-900/75 backdrop-blur-lg p-5 shadow-md hover:border-emerald-400/50 transition-all"
              >
                <div className="flex items-center justify-between">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-linear-to-tr from-emerald-500/20 to-teal-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                    <Icon size={18} />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                    {feat.tag}
                  </span>
                </div>
                <h4 className="mt-3.5 text-sm font-bold text-slate-900 dark:text-white">
                  {feat.title}
                </h4>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {feat.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Clean Minimal Footer */}
      <footer className="relative z-10 px-6 py-6 text-center text-xs text-slate-500 max-w-7xl mx-auto w-full border-t border-slate-200/50 dark:border-slate-800/50">
        <span>© {new Date().getFullYear()} Drishya Student Management System. Made by Samyak</span>
      </footer>

      {/* Forgot / Reset Password Modal */}
      {forgotOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900 p-6 sm:p-7 text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
                  <KeyRound size={18} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    {forgotStep === "request" ? "Forgot Password" : "Reset Password"}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {forgotStep === "request"
                      ? "We'll send a reset link & 6-digit verification code via email."
                      : "Enter your 6-digit OTP (or email link) and set a new password."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {forgotStep === "request" ? (
              <form onSubmit={handleForgotRequest} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Registered Email or Username *
                  </label>
                  <div className="relative flex items-center">
                    <Mail size={15} className="absolute left-3.5 text-slate-500" />
                    <input
                      type="text"
                      required
                      value={forgotForm.email}
                      onChange={(e) => setForgotForm({ ...forgotForm, email: e.target.value })}
                      placeholder="name@school.edu or username"
                      className="w-full rounded-xl border border-slate-700 bg-slate-800/70 py-2.5 pl-10 pr-3 text-xs sm:text-sm text-white outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setForgotStep("reset")}
                    className="text-xs font-semibold text-emerald-400 hover:underline cursor-pointer"
                  >
                    Already have an OTP?
                  </button>
                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                  >
                    {forgotLoading ? "Sending..." : "Send Reset Email"}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleForgotResetSubmit} className="mt-5 space-y-4">
                {!(forgotForm.uid && forgotForm.token) && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Email or Username *
                      </label>
                      <input
                        type="text"
                        required
                        value={forgotForm.email}
                        onChange={(e) => setForgotForm({ ...forgotForm, email: e.target.value })}
                        placeholder="Enter email or username"
                        className="w-full rounded-xl border border-slate-700 bg-slate-800/70 p-2.5 text-xs text-white outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        6-Digit Email Code (OTP) *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={6}
                        value={forgotForm.otp}
                        onChange={(e) => setForgotForm({ ...forgotForm, otp: e.target.value })}
                        placeholder="e.g. 482910"
                        className="w-full rounded-xl border border-slate-700 bg-slate-800/70 p-2.5 text-xs font-mono tracking-widest text-white outline-none focus:border-emerald-500"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    New Password *
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={showResetPw ? "text" : "password"}
                      required
                      value={forgotForm.new_password}
                      onChange={(e) => setForgotForm({ ...forgotForm, new_password: e.target.value })}
                      placeholder="Minimum 8 characters"
                      className="w-full rounded-xl border border-slate-700 bg-slate-800/70 p-2.5 pr-9 text-xs text-white outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetPw((p) => !p)}
                      className="absolute right-2.5 text-slate-400 hover:text-white"
                    >
                      {showResetPw ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Confirm New Password *
                  </label>
                  <input
                    type={showResetPw ? "text" : "password"}
                    required
                    value={forgotForm.confirm_password}
                    onChange={(e) => setForgotForm({ ...forgotForm, confirm_password: e.target.value })}
                    placeholder="Re-enter new password"
                    className="w-full rounded-xl border border-slate-700 bg-slate-800/70 p-2.5 text-xs text-white outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setForgotStep("request")}
                    className="text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
                  >
                    ← Back
                  </button>
                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                  >
                    {forgotLoading ? "Resetting..." : "Update Password"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
