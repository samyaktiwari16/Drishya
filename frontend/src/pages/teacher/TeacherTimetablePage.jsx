import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Clock,
  School,
  BookOpen,
  User,
  Filter,
  RefreshCw,
  Printer,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import api from "../../services/api";
import Sidebar from "../../components/Sidebar";
import DashboardHeader from "../../components/DashboardHeader";
import DayPills, { DAYS_CONFIG } from "../../components/DayPills";
import ResponsiveTabs from "../../components/ResponsiveTabs";
import TimetablePeriodGrid from "../../components/TimetablePeriodGrid";
import { Card, Badge, EmptyState, LoadingSpinner } from "../../components/UIComponents";

const DAYS = DAYS_CONFIG;
const PERIODS = [1, 2, 3, 4, 5, 6, 7, 8];

export default function TeacherTimetablePage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [timetableTab, setTimetableTab] = useState("my-schedule"); // 'my-schedule' | 'class-schedule'

  // My Timetable data
  const [myTimetable, setMyTimetable] = useState([]);
  const [loadingMy, setLoadingMy] = useState(true);

  // Class Timetable data
  const [classes, setClasses] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [classTimetable, setClassTimetable] = useState([]);
  const [loadingClass, setLoadingClass] = useState(false);

  // Filter
  const [selectedDay, setSelectedDay] = useState("ALL");

  // Load My Timetable and Class List
  const loadInitialData = useCallback(async () => {
    setLoadingMy(true);
    try {
      const [myRes, classRes] = await Promise.allSettled([
        api.get("/teacher/my-timetable/"),
        api.get("/management/class-sections/"),
      ]);

      if (myRes.status === "fulfilled") {
        const loaded = myRes.value.data?.timetable || (Array.isArray(myRes.value.data) ? myRes.value.data : []);
        setMyTimetable(loaded);
      }

      if (classRes.status === "fulfilled") {
        const loadedClasses = Array.isArray(classRes.value.data) ? classRes.value.data : classRes.value.data?.results || [];
        setClasses(loadedClasses);
        if (loadedClasses.length > 0 && !selectedClassId) {
          setSelectedClassId(String(loadedClasses[0].id));
        }
      }
    } catch (err) {
      toast.error("Could not load timetable.");
    } finally {
      setLoadingMy(false);
    }
  }, [selectedClassId]);

  useEffect(() => {
    loadInitialData();
  }, []);

  // Load Class Timetable when selectedClassId changes
  const loadClassSchedule = useCallback(async () => {
    if (!selectedClassId) return;
    setLoadingClass(true);
    try {
      const res = await api.get(`/users/timetable/?class_section=${selectedClassId}`);
      const loaded = Array.isArray(res.data) ? res.data : res.data?.results || [];
      setClassTimetable(loaded);
    } catch (err) {
      toast.error("Failed to load class section timetable.");
      setClassTimetable([]);
    } finally {
      setLoadingClass(false);
    }
  }, [selectedClassId]);

  useEffect(() => {
    if (timetableTab === "class-schedule" && selectedClassId) {
      loadClassSchedule();
    }
  }, [timetableTab, selectedClassId, loadClassSchedule]);

  // Construct a grid lookup map: map[DAY][PERIOD] -> entry
  const constructGrid = (entries) => {
    const grid = {};
    DAYS.forEach((d) => {
      grid[d.key] = {};
    });

    entries.forEach((item) => {
      const day = String(item.day || "").toUpperCase();
      const period = Number(item.period);
      if (grid[day] && period) {
        grid[day][period] = item;
      }
    });

    return grid;
  };

  const myScheduleGrid = useMemo(() => constructGrid(myTimetable), [myTimetable]);
  const classScheduleGrid = useMemo(() => constructGrid(classTimetable), [classTimetable]);

  const activeGrid = timetableTab === "my-schedule" ? myScheduleGrid : classScheduleGrid;
  const currentEntries = timetableTab === "my-schedule" ? myTimetable : classTimetable;

  const dayCounts = useMemo(() => {
    const counts = {};
    DAYS.forEach((d) => {
      counts[d.key] = Object.keys(activeGrid[d.key] || {}).length;
    });
    return counts;
  }, [activeGrid]);

  const displayDays = useMemo(() => {
    if (selectedDay === "ALL") return DAYS;
    return DAYS.filter((d) => d.key === selectedDay);
  }, [selectedDay]);

  const selectedClassObj = useMemo(() => {
    return classes.find((c) => String(c.id) === String(selectedClassId)) || null;
  }, [classes, selectedClassId]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      <Sidebar role="TEACHER" isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 min-w-0 flex flex-col">
        <DashboardHeader
          title="Teaching Timetable"
          subtitle="Access your personal instructional schedule or inspect the full timetable for any class section."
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
                onClick={() => {
                  loadInitialData();
                  if (timetableTab === "class-schedule") loadClassSchedule();
                }}
                className="flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 transition-colors"
                title="Refresh"
              >
                <RefreshCw size={15} className={loadingMy || loadingClass ? "animate-spin" : ""} />
              </button>
            </div>
          }
        />

        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 max-w-7xl mx-auto w-full">
          {/* View Mode Tabs & Class Selection Toolbar */}
          <div className="flex flex-col gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <ResponsiveTabs
                tabs={[
                  { id: "my-schedule", label: "My Assigned Schedule", icon: Clock, count: myTimetable.length },
                  { id: "class-schedule", label: "Class Section Schedule", icon: School },
                ]}
                activeTab={timetableTab}
                onChangeTab={setTimetableTab}
                variant="emerald"
              />

              {/* Class Section Picker (visible when in class-schedule mode) */}
              {timetableTab === "class-schedule" && (
                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    Class:
                  </label>
                  <select
                    value={selectedClassId}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.standard} - {c.section}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Day filter pills */}
            <div className="pt-1">
              <DayPills
                selectedDay={selectedDay}
                onSelectDay={setSelectedDay}
                dayCounts={dayCounts}
                totalCount={currentEntries.length}
              />
            </div>
          </div>

          {/* Timetable Content */}
          {loadingMy || loadingClass ? (
            <LoadingSpinner text="Loading timetable schedule..." />
          ) : (
            <div className="space-y-4">
              {/* Context Header */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    {timetableTab === "my-schedule"
                      ? "My Assigned Weekly Schedule"
                      : `Class Timetable: ${selectedClassObj?.standard || ""} - ${selectedClassObj?.section || ""}`}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {timetableTab === "my-schedule"
                      ? "Weekly periods and class sections you are scheduled to teach."
                      : "All subjects, faculty, and periods scheduled for this class section."}
                  </p>
                </div>

                <Badge variant="emerald">
                  {currentEntries.length} Active Periods
                </Badge>
              </div>

              {/* Master Weekly Grid View */}
              <div className="space-y-4">
                {displayDays.map((day) => {
                  const dayEntries = activeGrid[day.key] || {};
                  const periodList = PERIODS.map((p) => ({ period: p, item: dayEntries[p] || null }));
                  const activePeriodCount = Object.keys(dayEntries).length;

                  return (
                    <TimetablePeriodGrid
                      key={day.key}
                      day={day}
                      periodList={periodList}
                      activeCount={activePeriodCount}
                      accentColor="emerald"
                      getSubtitle={(item) =>
                        timetableTab === "my-schedule"
                          ? item.class_section_name || "Assigned Class"
                          : item.teacher_name || "Faculty Member"
                      }
                    />
                  );
                })}
              </div>

              {currentEntries.length === 0 && (
                <EmptyState
                  icon={CalendarDays}
                  title="No timetable entries found"
                  description={
                    timetableTab === "my-schedule"
                      ? "You do not have any scheduled teaching periods assigned in the institutional timetable yet."
                      : "No scheduled periods have been entered for this class section yet."
                  }
                />
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
