import { Loader2, Search, Inbox } from "lucide-react";

export function Badge({ children, variant = "neutral", className = "" }) {
  const VARIANTS = {
    neutral: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    indigo: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800",
    emerald: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
    teal: "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800",
    amber: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
    rose: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
    violet: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800",
  };

  const style = VARIANTS[variant] || VARIANTS.neutral;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-0.5 text-xs font-semibold border ${style} ${className}`}
    >
      {children}
    </span>
  );
}

export function Card({ children, className = "", noPadding = false }) {
  return (
    <div
      className={`rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90 text-slate-800 dark:text-slate-100 ${
        noPadding ? "" : "p-5 sm:p-6"
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function EmptyState({
  icon: Icon = Inbox,
  title = "No data found",
  description = "There are no records to display at this moment.",
  action = null,
  className = "",
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center p-8 sm:p-12 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-900/30 ${className}`}
    >
      <div className="flex size-14 items-center justify-center rounded-2xl bg-white shadow-xs border border-slate-200/80 text-slate-400 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400 mb-3">
        <Icon size={26} />
      </div>
      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">{title}</h3>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingSpinner({ text = "Loading data..." }) {
  return (
    <div className="flex flex-col items-center justify-center p-12 text-center">
      <Loader2 size={30} className="animate-spin text-emerald-600 dark:text-emerald-400 mb-2" />
      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{text}</p>
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = "Search...", className = "" }) {
  return (
    <div className={`relative ${className}`}>
      <Search
        size={16}
        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-400 pointer-events-none"
      />
      <input
        type="text"
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3.5 text-xs text-slate-800 placeholder-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:placeholder-slate-400"
      />
    </div>
  );
}

export function SectionDivider({ label = null, className = "" }) {
  return (
    <div className={`py-1 ${className}`} role="separator" aria-orientation="horizontal">
      {label ? (
        <div className="flex items-center gap-3">
          <div className="h-[2px] flex-1 rounded-full bg-gradient-to-r from-emerald-500 via-green-500 to-teal-400/75 dark:from-emerald-400 dark:via-green-400 dark:to-teal-400/75 shadow-[0_0_8px_rgba(34,197,94,0.28)]" />
          <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-700 dark:text-emerald-400 shrink-0">
            {label}
          </span>
          <div className="h-[2px] flex-1 rounded-full bg-gradient-to-l from-emerald-500 via-green-500 to-teal-400/75 dark:from-emerald-400 dark:via-green-400 dark:to-teal-400/75 shadow-[0_0_8px_rgba(34,197,94,0.28)]" />
        </div>
      ) : (
        <div className="h-[2px] w-full rounded-full bg-gradient-to-r from-emerald-500 via-green-500 to-teal-400/75 dark:from-emerald-400 dark:via-green-400 dark:to-teal-400/75 shadow-[0_0_8px_rgba(34,197,94,0.28)]" />
      )}
    </div>
  );
}
