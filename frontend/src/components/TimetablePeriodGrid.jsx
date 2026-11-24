import { Card } from "./UIComponents";

export default function TimetablePeriodGrid({
  day,
  periodList = [],
  activeCount = 0,
  getSubtitle = (item) => item?.teacher_name || "",
  accentColor = "indigo", // 'indigo' | 'emerald'
}) {
  const isIndigo = accentColor === "indigo";
  const badgeClass = isIndigo
    ? "text-indigo-600 dark:text-indigo-400"
    : "text-emerald-600 dark:text-emerald-400";
  const dotClass = isIndigo ? "bg-indigo-500" : "bg-emerald-500";
  const subtitleClass = isIndigo
    ? "text-indigo-600 dark:text-indigo-400"
    : "text-emerald-600 dark:text-emerald-400";

  return (
    <Card noPadding className="overflow-hidden">
      {/* Day Row Header */}
      <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-800/60 px-4 sm:px-5 py-2.5 sm:py-3 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
            {day.label}
          </span>
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            ({activeCount} {activeCount === 1 ? "Class" : "Classes"})
          </span>
        </div>
        <span className={`font-mono text-xs font-bold ${badgeClass}`}>
          {day.key}
        </span>
      </div>

      {/* 8 Periods Responsive Grid */}
      <div className="grid grid-cols-2 xs:grid-cols-2 sm:grid-cols-4 md:grid-cols-8 divide-x divide-y md:divide-y-0 divide-slate-100 dark:divide-slate-800/80">
        {periodList.map(({ period, item }) => (
          <div
            key={period}
            className={`p-2.5 sm:p-3 min-h-[90px] sm:min-h-[95px] flex flex-col justify-between transition-colors ${
              item
                ? "bg-white dark:bg-slate-900/90 hover:bg-slate-50/80 dark:hover:bg-slate-800/50"
                : "bg-slate-50/40 dark:bg-slate-950/40 text-slate-400"
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase">
              <span>P{period}</span>
              {item && <span className={`size-1.5 rounded-full ${dotClass}`} />}
            </div>

            {item ? (
              <div className="mt-1">
                <p className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1" title={item.subject_name || "Subject"}>
                  {item.subject_name || (typeof item.subject === "object" ? item.subject.name : "Subject")}
                </p>
                <p className={`text-[11px] font-semibold ${subtitleClass} truncate mt-0.5`} title={getSubtitle(item)}>
                  {getSubtitle(item)}
                </p>
              </div>
            ) : (
              <div className="flex items-center justify-center h-full my-auto">
                <span className="text-[11px] text-slate-300 dark:text-slate-700 font-semibold">
                  Free
                </span>
              </div>
            )}

            <div className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
              {item?.code || ""}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
