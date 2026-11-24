export default function ResponsiveTabs({
  tabs = [],
  activeTab = "",
  onChangeTab = () => {},
  variant = "indigo", // 'indigo' | 'emerald'
  className = "",
}) {
  const activeClass =
    variant === "emerald"
      ? "bg-emerald-600 text-white shadow-xs"
      : "bg-indigo-600 text-white shadow-xs";

  return (
    <div className={`flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none max-w-full ${className}`}>
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;

        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChangeTab(tab.id)}
            className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer whitespace-nowrap ${
              isActive
                ? activeClass
                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            {Icon && <Icon size={14} className="shrink-0" />}
            <span>{tab.label}</span>
            {typeof tab.count === "number" && (
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                  isActive
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
