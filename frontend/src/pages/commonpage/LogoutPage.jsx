import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LogOut, CheckCircle2, ArrowRight, ShieldCheck, Sparkles } from "lucide-react";
import ThemeToggle from "../../components/ThemeToggle";

export default function LogoutPage() {
  const navigate = useNavigate();
  const [countdown, setCountdown] = useState(3);

  useEffect(() => {
    // Clear all storage and authentication tokens
    localStorage.removeItem("access");
    localStorage.removeItem("refresh");
    localStorage.removeItem("role");
    localStorage.removeItem("username");
    localStorage.removeItem("management_level");

    sessionStorage.clear();
    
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
  }, [navigate]);

  return (
    <div className="relative min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-slate-50 via-emerald-50/20 to-slate-100 dark:from-slate-950 dark:via-slate-900 dark:to-emerald-950/20 text-slate-800 dark:text-slate-100 transition-colors">
      {/* Top right theme toggle */}
      <div className="absolute top-6 right-6 z-20">
        <ThemeToggle />
      </div>

      {/* Decorative Background Elements */}
      <div className="absolute top-1/4 left-1/4 size-72 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 size-72 rounded-full bg-teal-500/10 blur-3xl pointer-events-none" />

      {/* Logout Card */}
      <div className="relative z-10 w-full max-w-md rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 p-8 shadow-2xl shadow-emerald-950/10 backdrop-blur-xl text-center animate-in fade-in zoom-in-95 duration-200">
        {/* Animated Badge Icon */}
        <div className="mx-auto mb-6 flex size-20 items-center justify-center rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white shadow-lg shadow-emerald-600/30">
          <ShieldCheck size={40} className="animate-pulse" />
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 mb-3">
          <CheckCircle2 size={13} />
          Secure Session Termination
        </div>

        <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">
          Logged Out Successfully
        </h1>

        <p className="mt-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
          Your credentials and active tokens have been cleared from this browser. Thank you for using Drishya SMS.
        </p>

        {/* Redirect Timer Status */}
        <div className="mt-6 rounded-2xl border border-emerald-100 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/30 p-4">
          <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Redirecting to sign-in portal in{" "}
            <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
              {countdown}s
            </span>
            ...
          </p>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-emerald-200/50 dark:bg-emerald-950">
            <div
              className="h-full bg-emerald-500 transition-all duration-1000 ease-linear"
              style={{ width: `${((3 - countdown) / 3) * 100}%` }}
            />
          </div>
        </div>

        {/* Action Button */}
        <div className="mt-6">
          <Link
            to="/"
            replace
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-md shadow-emerald-600/25 hover:bg-emerald-500 transition-all hover:scale-[1.02]"
          >
            <span>Log In Again Immediately</span>
            <ArrowRight size={16} />
          </Link>
        </div>

        <p className="mt-4 text-[11px] text-slate-400 dark:text-slate-500">
          Drishya SMS • Version 2.0 • Secure Education Portal
        </p>
      </div>
    </div>
  );
}
