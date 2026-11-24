import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import {
  Sparkles,
  School,
  ShieldCheck,
  CalendarDays,
  Bell,
  GraduationCap,
  Heart,
  Layers,
} from "lucide-react";

const MOTTO_PHRASES = [
  "Empowering tomorrow's leaders through academic excellence, innovation, and character.",
  "Drishya Academy — Unified digital governance, continuous learning, and student success.",
  "Nurturing knowledge, inspiring curiosity, and shaping future-ready minds every day.",
  "Fostering creativity, critical thinking, and disciplined ambition in every scholar.",
];

export default function DashboardFooter({ role = "STUDENT" }) {
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [displayedText, setDisplayedText] = useState("");
  const [isTyping, setIsTyping] = useState(true);

  const currentPhrase = useMemo(
    () => MOTTO_PHRASES[phraseIndex % MOTTO_PHRASES.length],
    [phraseIndex]
  );

  // Slowly text appearing (typewriter / sequential reveal) effect
  useEffect(() => {
    let timeoutId;
    if (isTyping) {
      if (displayedText.length < currentPhrase.length) {
        timeoutId = setTimeout(() => {
          setDisplayedText(currentPhrase.slice(0, displayedText.length + 1));
        }, 45); // Smooth, steady typing speed
      } else {
        // Pause at full text
        timeoutId = setTimeout(() => {
          setIsTyping(false);
        }, 4500);
      }
    } else {
      // Erase slowly or transition to next phrase
      if (displayedText.length > 0) {
        timeoutId = setTimeout(() => {
          setDisplayedText(displayedText.slice(0, -1));
        }, 20); // Faster backspace
      } else {
        setPhraseIndex((prev) => (prev + 1) % MOTTO_PHRASES.length);
        setIsTyping(true);
      }
    }

    return () => clearTimeout(timeoutId);
  }, [displayedText, isTyping, currentPhrase]);

  const year = new Date().getFullYear();

  const noticesUrl =
    role === "TEACHER"
      ? "/teacher/notices"
      : role === "MANAGEMENT" || role === "PRINCIPAL"
      ? "/management/notices"
      : "/student/notices";

  const timetableUrl =
    role === "TEACHER"
      ? "/teacher/timetable"
      : role === "LIBRARIAN"
      ? "/librarian/timetable"
      : "/timetable";

  return (
    <footer className="mt-auto border-t border-slate-200/80 dark:border-slate-800/80 bg-white/70 dark:bg-slate-900/70 backdrop-blur-md transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-6 space-y-4">
        {/* Slowly text appearing motto banner */}
        <div className="rounded-2xl border border-emerald-200/60 dark:border-emerald-900/40 bg-linear-to-r from-emerald-50/60 via-teal-50/40 to-slate-50/60 dark:from-emerald-950/30 dark:via-teal-950/20 dark:to-slate-900/30 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <div className="size-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs shadow-emerald-600/30">
              <Sparkles size={15} />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-700 dark:text-emerald-400 block mb-0.5">
                Campus Vision & Mission
              </span>
              <p className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 min-h-[22px] flex items-center">
                <span>{displayedText}</span>
                <span className="inline-block w-1.5 h-3.5 bg-emerald-500 animate-pulse ml-1 rounded-xs" />
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100/80 dark:bg-emerald-950/80 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
              <span className="size-1.5 rounded-full bg-emerald-500 animate-ping" />
              All Systems Active
            </span>
          </div>
        </div>

        {/* Bottom bar with branding and links */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <div className="flex size-6 items-center justify-center rounded-lg bg-emerald-600 text-white font-black text-xs">
              D
            </div>
            <span className="font-bold text-slate-800 dark:text-slate-200">
              Drishya SMS
            </span>
            <span>•</span>
            <span>Educational Governance Platform</span>
            <span>•</span>
            <span>© {year}</span>
          </div>

          <div className="flex items-center gap-4 flex-wrap">
            <Link
              to={noticesUrl}
              className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors flex items-center gap-1"
            >
              <Bell size={13} />
              <span>Campus Notices</span>
            </Link>

            <Link
              to={timetableUrl}
              className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors flex items-center gap-1"
            >
              <CalendarDays size={13} />
              <span>Timetable</span>
            </Link>

            <span className="text-slate-400 dark:text-slate-600 hidden sm:inline">|</span>

            <span className="text-[11px] text-slate-400">
              Academic Excellence in Every Step
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
