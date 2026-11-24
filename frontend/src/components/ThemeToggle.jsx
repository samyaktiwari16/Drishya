import { Sun, Moon } from "lucide-react";
import { useTheme } from "../context/ThemeContext";

export default function ThemeToggle({ className = "", compact = false }) {
  const { theme, toggleTheme, isDark } = useTheme();

  if (compact) {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={`Switch to ${isDark ? "light" : "dark"} mode`}
        className={`relative inline-flex size-9 items-center justify-center rounded-xl border transition-all ${
          isDark
            ? "border-slate-700 bg-slate-800/80 text-amber-300 hover:bg-slate-700 hover:text-amber-200"
            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-indigo-600 shadow-xs"
        } ${className}`}
        title={`Switch to ${isDark ? "Light" : "Dark"} Mode`}
      >
        {isDark ? (
          <Sun size={17} className="transition-transform duration-300 hover:rotate-45" />
        ) : (
          <Moon size={17} className="transition-transform duration-300 hover:-rotate-12" />
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${isDark ? "light" : "dark"} mode`}
      className={`inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold border transition-all ${
        isDark
          ? "border-slate-700 bg-slate-800/90 text-slate-200 hover:bg-slate-700"
          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 shadow-xs"
      } ${className}`}
    >
      <div
        className={`flex size-5 items-center justify-center rounded-md transition-colors ${
          isDark ? "bg-amber-400/20 text-amber-300" : "bg-indigo-50 text-indigo-600"
        }`}
      >
        {isDark ? <Sun size={13} /> : <Moon size={13} />}
      </div>
      <span>{isDark ? "Light Mode" : "Dark Mode"}</span>
    </button>
  );
}
