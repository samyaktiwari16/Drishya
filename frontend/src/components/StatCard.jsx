export default function StatCard({
  title,
  value,
  subtitle = "",
  icon: Icon,
  colorScheme = "indigo", // "indigo", "emerald", "amber", "rose", "violet", "blue", "orange"
  trend = null,
  onClick = null,
  className = "",
}) {
  const COLOR_MAP = {
    indigo: {
      bg: "bg-indigo-50/70 dark:bg-indigo-950/30",
      border: "border-indigo-100 dark:border-indigo-900/40",
      iconBg: "bg-indigo-600 text-white shadow-indigo-500/20",
      accent: "text-indigo-600 dark:text-indigo-400",
      glow: "hover:border-indigo-300 dark:hover:border-indigo-700/60",
    },
    emerald: {
      bg: "bg-emerald-50/70 dark:bg-emerald-950/30",
      border: "border-emerald-100 dark:border-emerald-900/40",
      iconBg: "bg-emerald-600 text-white shadow-emerald-500/20",
      accent: "text-emerald-600 dark:text-emerald-400",
      glow: "hover:border-emerald-300 dark:hover:border-emerald-700/60",
    },
    orange: {
      bg: "bg-orange-50/70 dark:bg-orange-950/30",
      border: "border-orange-100 dark:border-orange-900/40",
      iconBg: "bg-orange-600 text-white shadow-orange-500/20",
      accent: "text-orange-600 dark:text-orange-400",
      glow: "hover:border-orange-300 dark:hover:border-orange-700/60",
    },
    amber: {
      bg: "bg-amber-50/70 dark:bg-amber-950/30",
      border: "border-amber-100 dark:border-amber-900/40",
      iconBg: "bg-amber-600 text-white shadow-amber-500/20",
      accent: "text-amber-600 dark:text-amber-400",
      glow: "hover:border-amber-300 dark:hover:border-amber-700/60",
    },
    rose: {
      bg: "bg-rose-50/70 dark:bg-rose-950/30",
      border: "border-rose-100 dark:border-rose-900/40",
      iconBg: "bg-rose-600 text-white shadow-rose-500/20",
      accent: "text-rose-600 dark:text-rose-400",
      glow: "hover:border-rose-300 dark:hover:border-rose-700/60",
    },
    violet: {
      bg: "bg-violet-50/70 dark:bg-violet-950/30",
      border: "border-violet-100 dark:border-violet-900/40",
      iconBg: "bg-violet-600 text-white shadow-violet-500/20",
      accent: "text-violet-600 dark:text-violet-400",
      glow: "hover:border-violet-300 dark:hover:border-violet-700/60",
    },
    blue: {
      bg: "bg-blue-50/70 dark:bg-blue-950/30",
      border: "border-blue-100 dark:border-blue-900/40",
      iconBg: "bg-blue-600 text-white shadow-blue-500/20",
      accent: "text-blue-600 dark:text-blue-400",
      glow: "hover:border-blue-300 dark:hover:border-blue-700/60",
    },
  };

  const scheme = COLOR_MAP[colorScheme] || COLOR_MAP.indigo;

  return (
    <div
      onClick={onClick}
      className={`group relative overflow-hidden rounded-2xl border p-4.5 sm:p-5 transition-all duration-200 ${
        scheme.bg
      } ${scheme.border} ${scheme.glow} ${
        onClick ? "cursor-pointer hover:-translate-y-0.5 hover:shadow-md" : ""
      } bg-white dark:bg-slate-900/80 shadow-xs ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">
            {title}
          </p>
          <div className="mt-1.5 flex items-baseline gap-2">
            <h3 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              {value}
            </h3>
            {trend && (
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                {trend}
              </span>
            )}
          </div>
          {subtitle && (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
              {subtitle}
            </p>
          )}
        </div>

        {Icon && (
          <div
            className={`flex size-11 shrink-0 items-center justify-center rounded-xl shadow-md transition-transform duration-300 group-hover:scale-110 ${scheme.iconBg}`}
          >
            <Icon size={20} />
          </div>
        )}
      </div>
    </div>
  );
}
