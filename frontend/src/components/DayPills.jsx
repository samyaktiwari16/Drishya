export const DAYS_CONFIG = [
  { key: "MON", label: "Monday", short: "Mon" },
  { key: "TUE", label: "Tuesday", short: "Tue" },
  { key: "WED", label: "Wednesday", short: "Wed" },
  { key: "THU", label: "Thursday", short: "Thu" },
  { key: "FRI", label: "Friday", short: "Fri" },
  { key: "SAT", label: "Saturday", short: "Sat" },
];

export default function DayPills({
  selectedDay = "ALL",
  onSelectDay = () => {},
  dayCounts = null, // Optional map { MON: 3, TUE: 2, ... }
  showAllOption = true,
  allLabel = "All Days",
  totalCount = null,
}) {
  return (
    <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1 scrollbar-none max-w-full">
      {showAllOption && (
        <button
          type="button"
          onClick={() => onSelectDay("ALL")}
          className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all shrink-0 cursor-pointer whitespace-nowrap ${
            selectedDay === "ALL"
              ? "bg-slate-900 text-white shadow-xs dark:bg-white dark:text-slate-950"
              : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
          }`}
        >
          <span>{allLabel}</span>
          {typeof totalCount === "number" && (
            <span
              className={`ml-1.5 rounded-full px-1.5 py-0.2 text-[10px] ${
                selectedDay === "ALL"
                  ? "bg-white/20 text-white dark:bg-slate-900/20 dark:text-slate-950"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-500"
              }`}
            >
              {totalCount}
            </span>
          )}
        </button>
      )}

      {DAYS_CONFIG.map((day) => {
        const isActive = selectedDay === day.key;
        const count = dayCounts ? dayCounts[day.key] : null;

        return (
          <button
            key={day.key}
            type="button"
            onClick={() => onSelectDay(day.key)}
            className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all shrink-0 cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              isActive
                ? "bg-indigo-600 text-white shadow-xs"
                : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
            }`}
          >
            <span>{day.short}</span>
            {typeof count === "number" && (
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                  isActive
                    ? "bg-white/25 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                }`}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
