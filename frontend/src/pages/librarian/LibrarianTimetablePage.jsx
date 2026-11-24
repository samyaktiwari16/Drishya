import { useCallback, useEffect, useState } from "react";
import { Menu, CalendarDays, Library, BookMarked, AlertTriangle, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import Sidebar from "../../components/Sidebar";
import Dropdown from "../../components/Dropdown";
import { Card, LoadingSpinner, EmptyState } from "../../components/UIComponents";
import api from "../../services/api";

const LIBRARIAN_NAV = [
  { label: "Dashboard", to: "/librarian/dashboard", icon: Library },
  { label: "Book Catalog", to: "/librarian/books", icon: BookMarked },
  { label: "Issue Book", to: "/librarian/issue", icon: BookMarked },
  { label: "Issued Books", to: "/librarian/issued-books", icon: BookMarked },
  { label: "Overdue Books", to: "/librarian/overdue", icon: AlertTriangle },
  { label: "Reservations", to: "/librarian/reservations", icon: BookMarked },
  { label: "Timetable", to: "/librarian/timetable", icon: CalendarDays },
  { label: "Library Policy", to: "/librarian/policy", icon: BookMarked },
];

const DAYS = [
  { key: "MON", label: "Monday" },
  { key: "TUE", label: "Tuesday" },
  { key: "WED", label: "Wednesday" },
  { key: "THU", label: "Thursday" },
  { key: "FRI", label: "Friday" },
  { key: "SAT", label: "Saturday" },
];

const PERIOD_COLORS = [
  "bg-emerald-50 dark:bg-emerald-950/20 border-emerald-100 dark:border-emerald-900/30 text-emerald-800 dark:text-emerald-200",
  "bg-indigo-50 dark:bg-indigo-950/20 border-indigo-100 dark:border-indigo-900/30 text-indigo-800 dark:text-indigo-200",
  "bg-orange-50 dark:bg-orange-950/20 border-orange-100 dark:border-orange-900/30 text-orange-800 dark:text-orange-200",
  "bg-violet-50 dark:bg-violet-950/20 border-violet-100 dark:border-violet-900/30 text-violet-800 dark:text-violet-200",
  "bg-rose-50 dark:bg-rose-950/20 border-rose-100 dark:border-rose-900/30 text-rose-800 dark:text-rose-200",
  "bg-amber-50 dark:bg-amber-950/20 border-amber-100 dark:border-amber-900/30 text-amber-800 dark:text-amber-200",
  "bg-blue-50 dark:bg-blue-950/20 border-blue-100 dark:border-blue-900/30 text-blue-800 dark:text-blue-200",
  "bg-teal-50 dark:bg-teal-950/20 border-teal-100 dark:border-teal-900/30 text-teal-800 dark:text-teal-200",
];

function TimetableGrid({ timetable, filterDay }) {
  const filtered = filterDay && filterDay !== "ALL"
    ? timetable.filter((t) => t.day === filterDay)
    : timetable;

  const byDay = {};
  DAYS.forEach(({ key }) => { byDay[key] = []; });
  filtered.forEach((t) => {
    if (byDay[t.day]) byDay[t.day].push(t);
  });

  const allPeriods = [...new Set(timetable.map((t) => t.period))].sort((a, b) => a - b);

  if (filtered.length === 0) {
    return <EmptyState icon={CalendarDays} title="No timetable entries" description="No scheduled classes found." />;
  }

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full border-separate border-spacing-1">
        <thead>
          <tr>
            <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 text-left w-20">Period</th>
            {DAYS.filter(d => !filterDay || filterDay === "ALL" || d.key === filterDay).map(({ key, label }) => (
              <th key={key} className="py-2 px-3 text-[11px] font-bold text-slate-700 dark:text-slate-300 min-w-[140px]">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {allPeriods.map((period) => (
            <tr key={period}>
              <td className="py-1.5 px-3">
                <span className="flex size-7 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-400">
                  P{period}
                </span>
              </td>
              {DAYS.filter(d => !filterDay || filterDay === "ALL" || d.key === filterDay).map(({ key }) => {
                const entry = byDay[key]?.find((t) => t.period === period);
                const colorClass = PERIOD_COLORS[(period - 1) % PERIOD_COLORS.length];
                return (
                  <td key={key} className="py-1 px-1">
                    {entry ? (
                      <div className={`rounded-xl border p-2.5 ${colorClass}`}>
                        <p className="text-[11px] font-bold leading-tight truncate">
                          {entry.subject_name || entry.subject?.name || "—"}
                        </p>
                        <p className="text-[10px] mt-0.5 opacity-80 truncate">
                          {entry.teacher_name || entry.teacher?.user?.username || "—"}
                        </p>
                        {entry.class_section_name && (
                          <p className="text-[10px] mt-0.5 opacity-70 truncate">
                            {entry.class_section_name}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-2.5 flex items-center justify-center">
                        <span className="text-[10px] text-slate-300 dark:text-slate-700">—</span>
                      </div>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function LibrarianTimetablePage() {
  const [view, setView] = useState("all"); // "all" | "student"
  const [allTimetable, setAllTimetable] = useState([]);
  const [classSections, setClassSections] = useState([]);
  const [selectedClass, setSelectedClass] = useState("");
  const [filteredTimetable, setFilteredTimetable] = useState([]);
  const [dayFilter, setDayFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ttRes, csRes] = await Promise.allSettled([
        api.get("/users/timetable/"),
        api.get("/management/class-sections/"),
      ]);
      if (ttRes.status === "fulfilled") {
        const d = ttRes.value.data;
        setAllTimetable(Array.isArray(d) ? d : d.results || []);
      }
      if (csRes.status === "fulfilled") {
        const d = csRes.value.data;
        setClassSections(Array.isArray(d) ? d : d.results || []);
      }
    } catch {
      toast.error("Failed to load timetable.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  useEffect(() => {
    if (view === "student" && selectedClass) {
      api.get("/users/timetable/", { params: { class_section: selectedClass } })
        .then((r) => {
          const d = r.data;
          setFilteredTimetable(Array.isArray(d) ? d : d.results || []);
        })
        .catch(() => toast.error("Failed to load class timetable."));
    }
  }, [view, selectedClass]);

  const classOptions = classSections.map((c) => ({
    value: String(c.id),
    label: `${c.standard} - ${c.section}`,
    sublabel: c.class_teacher_name || "",
  }));

  const dayOptions = [
    { value: "ALL", label: "All Days" },
    ...DAYS.map(({ key, label }) => ({ value: key, label })),
  ];

  const timetableToShow = view === "student" ? filteredTimetable : allTimetable;

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      <Sidebar role="LIBRARIAN" isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} customNav={LIBRARIAN_NAV} />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/95 sm:px-6">
          <button onClick={() => setSidebarOpen(true)} className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden">
            <Menu size={18} />
          </button>
          <CalendarDays size={18} className="text-emerald-500" />
          <h1 className="text-base font-bold text-slate-900 dark:text-white">School Timetable</h1>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-4">
          {/* View Switch */}
          <Card noPadding>
            <div className="p-4 flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800/60 p-1 border border-slate-200/60 dark:border-slate-700/60">
                {[
                  { key: "all", label: "All Classes" },
                  { key: "student", label: "Class-wise View" },
                ].map(({ key, label }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setView(key)}
                    className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-all ${
                      view === key
                        ? "bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {view === "student" && (
                  <div className="w-56">
                    <Dropdown
                      value={selectedClass}
                      onChange={setSelectedClass}
                      options={classOptions}
                      placeholder="Select Class Section"
                      searchable
                    />
                  </div>
                )}

                <div className="w-40">
                  <Dropdown
                    value={dayFilter}
                    onChange={setDayFilter}
                    options={dayOptions}
                    placeholder="All Days"
                    searchable={false}
                  />
                </div>
              </div>
            </div>
          </Card>

          <Card noPadding>
            <div className="p-4 border-b border-slate-100 dark:border-slate-800/60">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {view === "student" && selectedClass
                  ? `Timetable for ${classOptions.find(c => c.value === selectedClass)?.label || "Selected Class"}`
                  : "Full School Timetable"}
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {timetableToShow.length} entries
              </p>
            </div>
            <div className="p-4">
              {loading ? (
                <LoadingSpinner text="Loading timetable..." />
              ) : (
                <TimetableGrid timetable={timetableToShow} filterDay={dayFilter !== "ALL" ? dayFilter : null} />
              )}
            </div>
          </Card>
        </main>
      </div>
    </div>
  );
}
