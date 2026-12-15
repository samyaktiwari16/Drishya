import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import gsap from "gsap";
import {
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  BookOpen,
  Laptop,
  Sparkles,
  Pause,
  Play,
  MousePointerClick,
} from "lucide-react";
import ThemeToggle from "../../components/ThemeToggle";
import ThreeSchoolLogoutCanvas from "../../components/ThreeSchoolLogoutCanvas";
import Background3D from "../../components/BannerBg";

const TOTAL_COUNTDOWN = 8;

export default function LogoutPage() {
  const navigate = useNavigate();
  const [countdown, setCountdown] = useState(TOTAL_COUNTDOWN);
  const [paused, setPaused] = useState(false);

  const pageRef = useRef(null);
  const cardRef = useRef(null);

  // Clear credentials & session immediately on mount
  useEffect(() => {
    localStorage.removeItem("access");
    localStorage.removeItem("refresh");
    localStorage.removeItem("role");
    localStorage.removeItem("username");
    localStorage.removeItem("management_level");
    sessionStorage.clear();
  }, []);

  // Countdown auto-redirect unless paused to explore 3D campus
  useEffect(() => {
    if (paused) return;

    const interval = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          navigate("/", { replace: true });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [paused, navigate]);

  // GSAP 3D entrance & pointer-reactive card perspective tilt
  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) return;

    gsap.set(card, { transformPerspective: 1000, transformStyle: "preserve-3d" });

    gsap.fromTo(
      card,
      { opacity: 0, y: 28, scale: 0.94, rotateX: 8 },
      { opacity: 1, y: 0, scale: 1, rotateX: 0, duration: 0.9, ease: "power3.out" }
    );

    const rotYTo = gsap.quickTo(card, "rotationY", { duration: 0.6, ease: "power3.out" });
    const rotXTo = gsap.quickTo(card, "rotationX", { duration: 0.6, ease: "power3.out" });
    const moveXTo = gsap.quickTo(card, "x", { duration: 0.7, ease: "power2.out" });
    const moveYTo = gsap.quickTo(card, "y", { duration: 0.7, ease: "power2.out" });

    const handlePointerMove = (e) => {
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      const nx = (clientX / window.innerWidth) * 2 - 1;
      const ny = -(clientY / window.innerHeight) * 2 + 1;

      rotYTo(nx * 6.5);
      rotXTo(ny * 4.5);
      moveXTo(nx * 10);
      moveYTo(-ny * 8);
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("touchmove", handlePointerMove, { passive: true });

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("touchmove", handlePointerMove);
      gsap.killTweensOf(card);
    };
  }, []);

  const progressPct = ((TOTAL_COUNTDOWN - countdown) / TOTAL_COUNTDOWN) * 100;

  return (
    <div
      ref={pageRef}
      className="relative min-h-screen flex flex-col justify-between p-4 sm:p-8 bg-gradient-to-br from-sky-50 via-emerald-50/40 to-amber-50/40 dark:from-slate-950 dark:via-slate-900 dark:to-emerald-950/30 text-slate-800 dark:text-slate-100 transition-colors overflow-hidden"
    >
      {/* Interactive Three.js + GSAP 3D School Campus (Studying, Laptops & Playground) */}
      <ThreeSchoolLogoutCanvas />

      {/* Top Bar: Campus Scene Pills + Theme Toggle */}
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-2 rounded-2xl border border-white/60 dark:border-slate-800/80 bg-white/75 dark:bg-slate-900/75 px-3.5 py-2 backdrop-blur-md shadow-sm text-[11px] font-semibold">
          <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
            <BookOpen size={13} />
            Studying
          </span>
          <span className="text-slate-300 dark:text-slate-700">•</span>
          <span className="inline-flex items-center gap-1.5 text-sky-700 dark:text-sky-300">
            <Laptop size={13} />
            Coding on Laptops
          </span>
          <span className="text-slate-300 dark:text-slate-700">•</span>
          <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-300">
            <Sparkles size={13} />
            Playground Fun
          </span>
          <span className="hidden sm:inline text-slate-300 dark:text-slate-700">|</span>
          <span className="hidden sm:inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
            <MousePointerClick size={12} />
            Move pointer for 3D effect
          </span>
        </div>

        <ThemeToggle />
      </div>

      {/* Main Content: Anchored cleanly on left/bottom on desktop so center-right 3D campus shines */}
      <div className="relative z-10 flex flex-1 items-end lg:items-center justify-center lg:justify-start lg:pl-8 py-6">
        <div
          ref={cardRef}
          className="w-full max-w-md rounded-3xl border border-white/70 dark:border-slate-800/90 bg-white/80 dark:bg-slate-900/80 p-6 sm:p-7 shadow-2xl shadow-emerald-950/15 backdrop-blur-xl text-center"
        >
          <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white shadow-lg shadow-emerald-600/30">
            <ShieldCheck size={32} className="animate-pulse" />
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 mb-2.5">
            <CheckCircle2 size={12} />
            Secure Session Termination
          </div>

          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
            Logged Out Successfully
          </h1>

          <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Your credentials and tokens have been cleared. See you back on campus soon!
          </p>

          {/* Redirect Timer Status with Pause/Explore button */}
          <div className="mt-5 rounded-2xl border border-emerald-100 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/40 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {paused ? (
                  <span>3D Campus exploration mode active</span>
                ) : (
                  <>
                    Redirecting to login in{" "}
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                      {countdown}s
                    </span>
                  </>
                )}
              </p>
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950 transition-colors cursor-pointer"
              >
                {paused ? <Play size={11} /> : <Pause size={11} />}
                <span>{paused ? "Resume" : "Stay & View 3D"}</span>
              </button>
            </div>

            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-emerald-200/60 dark:bg-emerald-950">
              <div
                className="h-full bg-emerald-500 transition-all duration-1000 ease-linear"
                style={{ width: `${paused ? 100 : progressPct}%` }}
              />
            </div>
          </div>

          {/* Action Button */}
          <div className="mt-5">
            <Link
              to="/"
              replace
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-md shadow-emerald-600/25 hover:bg-emerald-500 transition-all hover:scale-[1.02]"
            >
              <span>Log In Again Immediately</span>
              <ArrowRight size={16} />
            </Link>
          </div>

          <p className="mt-3.5 text-[11px] text-slate-500 dark:text-slate-400">
            Drishya SMS • Interactive Three.js & GSAP 3D Campus
          </p>
        </div>
      </div>
    </div>
  );
}
