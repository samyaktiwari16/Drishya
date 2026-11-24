import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Clock,
  School,
  BookOpen,
  User,
  RefreshCw,
  Printer,
} from "lucide-react";
import { toast } from "sonner";
import api from "../../services/api";
import Sidebar from "../../components/Sidebar";
import DashboardHeader from "../../components/DashboardHeader";
import DayPills, { DAYS_CONFIG } from "../../components/DayPills";
import TimetablePeriodGrid from "../../components/TimetablePeriodGrid";
import { Card, Badge, EmptyState, LoadingSpinner } from "../../components/UIComponents";

const DAYS = DAYS_CONFIG;
const PERIODS = [1, 2, 3, 4, 5, 6, 7, 8];

export default function StudentTimetablePage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [timetable, setTimetable] = useState([]);
  const [classSectionName, setClassSectionName] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState("ALL");

  const loadTimetable = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/student/timetable/");
      const data = res.data;
      setTimetable(data?.timetable || []);
      setClassSectionName(data?.class_section || "Enrolled Class");
    } catch (err) {
      toast.error("Could not load class timetable.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTimetable();
  }, [loadTimetable]);

  // Construct a grid lookup map: map[DAY][PERIOD] -> entry
  const grid = useMemo(() => {
    const map = {};
    DAYS.forEach((d) => {
      map[d.key] = {};
    });

    timetable.forEach((item) => {
      const d = String(item.day || "").toUpperCase();
      const p = Number(item.period);
      if (map[d] && p) {
        map[d][p] = item;
      }
    });

    return map;
  }, [timetable]);

  const dayCounts = useMemo(() => {
    const counts = {};
    DAYS.forEach((d) => {
      counts[d.key] = Object.keys(grid[d.key] || {}).length;
    });
    return counts;
  }, [grid]);

  const displayDays = useMemo(() => {
    if (selectedDay === "ALL") return DAYS;
    return DAYS.filter((d) => d.key === selectedDay);
  }, [selectedDay]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      <Sidebar role="STUDENT" isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 min-w-0 flex flex-col">
        <DashboardHeader
          title="Class Timetable"
          subtitle={`Weekly schedule for ${classSectionName}`}
          onOpenSidebar={() => setSidebarOpen(true)}
          actions={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrint}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 transition-colors"
                title="Print Timetable"
              >
                <Printer size={14} />
                <span>Print</span>
              </button>
              <button
                type="button"
                onClick={loadTimetable}
                className="flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 transition-colors"
                title="Refresh"
              >
                <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
              </button>
            </div>
          }
        />

        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 max-w-7xl mx-auto w-full">
          {/* Header & Filter Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Badge variant="emerald">{classSectionName}</Badge>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {timetable.length} Scheduled Periods / Week
              </span>
            </div>

            {/* Day filters via reusable DayPills */}
            <DayPills
              selectedDay={selectedDay}
              onSelectDay={setSelectedDay}
              dayCounts={dayCounts}
              totalCount={timetable.length}
            />
          </div>

          {loading ? (
            <LoadingSpinner text="Loading your class timetable..." />
          ) : (
            <div className="space-y-4">
              {displayDays.map((day) => {
                const dayEntries = grid[day.key] || {};
                const periodList = PERIODS.map((p) => ({ period: p, item: dayEntries[p] || null }));
                const activeCount = Object.keys(dayEntries).length;

                return (
                  <TimetablePeriodGrid
                    key={day.key}
                    day={day}
                    periodList={periodList}
                    activeCount={activeCount}
                    accentColor="emerald"
                    getSubtitle={(item) => item?.teacher_name || "Assigned Faculty"}
                  />
                );
              })}

              {timetable.length === 0 && (
                <EmptyState
                  icon={CalendarDays}
                  title="No timetable scheduled yet"
                  description="Your class section does not have scheduled classes entered in the system yet."
                />
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
