import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  CalendarDays,
  Clock,
  School,
  BookOpen,
  Users,
  Plus,
  Trash2,
  Edit2,
  RefreshCw,
  Printer,
  ChevronRight,
  Search,
  CheckCircle2,
  AlertCircle,
  X,
  GraduationCap,
  Sparkles,
  ArrowLeft,
  Bell,
  Menu,
} from "lucide-react";
import { toast } from "sonner";
import { confirmWithToast } from "../../services/confirmToast";
import api from "../../services/api";
import Sidebar from "../../components/Sidebar";
import DashboardHeader from "../../components/DashboardHeader";
import DayPills, { DAYS_CONFIG } from "../../components/DayPills";
import { Card, Badge, EmptyState, LoadingSpinner } from "../../components/UIComponents";

const DAYS = DAYS_CONFIG;
const PERIODS = [1, 2, 3, 4, 5, 6, 7, 8];

function getItems(response) {
  const data = response?.data;
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.timetable)) return data.timetable;
  return [];
}

function getSubjectBadgeColor(subjectName = "") {
  const s = subjectName.toLowerCase();
  if (s.includes("math")) return "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800";
  if (s.includes("sci") || s.includes("bio") || s.includes("chem") || s.includes("phys"))
    return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800";
  if (s.includes("computer") || s.includes("it") || s.includes("tech"))
    return "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800";
  if (s.includes("eng") || s.includes("hindi") || s.includes("lang"))
    return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800";
  if (s.includes("hist") || s.includes("geo") || s.includes("social"))
    return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800";
  return "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
}

export default function TimetablePage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const userRole = (localStorage.getItem("role") || sessionStorage.getItem("role") || "").toUpperCase();
  const isManagement = userRole === "MANAGEMENT" || userRole === "PRINCIPAL";
  const isLoggedIn = Boolean(localStorage.getItem("access") || sessionStorage.getItem("access"));

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [timetable, setTimetable] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [teachers, setTeachers] = useState([]);

  const [selectedClassId, setSelectedClassId] = useState("");
  const [selectedDay, setSelectedDay] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);

  // Modal State for Add & Edit
  const [modalMode, setModalMode] = useState("add"); // 'add' | 'edit'
  const [editingEntry, setEditingEntry] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    day: "MON",
    period: 1,
    subject: "",
    teacher: "",
  });

  // Load all timetable data
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const timetableUrl = isManagement ? "/management/timetable/" : "/users/timetable/";
      const [ttRes, clRes, subRes, teachRes] = await Promise.allSettled([
        api.get(timetableUrl),
        api.get("/management/class-sections/"),
        api.get("/management/subjects/"),
        isManagement ? api.get("/management/teachers/") : Promise.resolve({ data: [] }),
      ]);

      const ttData = ttRes.status === "fulfilled" ? getItems(ttRes.value) : [];
      const clData = clRes.status === "fulfilled" ? getItems(clRes.value) : [];
      const subData = subRes.status === "fulfilled" ? getItems(subRes.value) : [];
      const teachData = teachRes.status === "fulfilled" ? getItems(teachRes.value) : [];

      setTimetable(ttData);
      setClasses(clData);
      setSubjects(subData);
      setTeachers(teachData);

      // Initialize selected class from query param or first available class
      const paramClass = searchParams.get("class");
      if (paramClass && clData.some((c) => String(c.id) === String(paramClass))) {
        setSelectedClassId(String(paramClass));
      } else if (clData.length > 0 && !selectedClassId) {
        setSelectedClassId(String(clData[0].id));
      }
    } catch (err) {
      toast.error("Unable to load timetable data.");
    } finally {
      setLoading(false);
    }
  }, [isManagement, searchParams, selectedClassId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSelectClass = (classId) => {
    setSelectedClassId(String(classId));
    setSearchParams({ class: classId });
  };

  // Currently selected class object
  const selectedClass = useMemo(() => {
    return classes.find((c) => String(c.id) === String(selectedClassId)) || classes[0] || null;
  }, [classes, selectedClassId]);

  // Filter timetable entries for selected class
  const classTimetableEntries = useMemo(() => {
    if (!selectedClass) return [];
    return timetable.filter((item) => {
      if (String(item.class_section) === String(selectedClass.id)) return true;
      const expectedName1 = `${selectedClass.standard} - ${selectedClass.section}`;
      const expectedName2 = `${selectedClass.standard} ${selectedClass.section}`;
      return (
        item.class_section_name === expectedName1 ||
        item.class_section_name === expectedName2
      );
    });
  }, [timetable, selectedClass]);

  // Construct grid: map[DAY][PERIOD] -> entry
  const grid = useMemo(() => {
    const map = {};
    DAYS.forEach((d) => {
      map[d.key] = {};
    });

    classTimetableEntries.forEach((item) => {
      const d = String(item.day || "").toUpperCase();
      const p = Number(item.period);
      if (map[d] && p) {
        map[d][p] = item;
      }
    });

    return map;
  }, [classTimetableEntries]);

  // Day counts for pills
  const dayCounts = useMemo(() => {
    const counts = {};
    DAYS.forEach((d) => {
      counts[d.key] = Object.keys(grid[d.key] || {}).length;
    });
    return counts;
  }, [grid]);

  // Display days based on filter
  const displayDays = useMemo(() => {
    if (selectedDay === "ALL") return DAYS;
    return DAYS.filter((d) => d.key === selectedDay);
  }, [selectedDay]);

  // Class metrics
  const classMetrics = useMemo(() => {
    const totalPeriods = classTimetableEntries.length;
    const distinctSubjects = new Set(
      classTimetableEntries.map((e) => e.subject_name).filter(Boolean)
    ).size;
    const distinctTeachers = new Set(
      classTimetableEntries.map((e) => e.teacher_name).filter(Boolean)
    ).size;
    return { totalPeriods, distinctSubjects, distinctTeachers };
  }, [classTimetableEntries]);

  // Open modal in ADD mode
  const handleOpenAddModal = (dayKey = "MON", periodNum = 1) => {
    setModalMode("add");
    setEditingEntry(null);
    setFormData({
      day: dayKey,
      period: periodNum,
      subject: subjects[0]?.id ? String(subjects[0].id) : "",
      teacher: teachers[0]?.id ? String(teachers[0].id) : "",
    });
    setIsModalOpen(true);
  };

  // Open modal in EDIT mode
  const handleOpenEditModal = (entry) => {
    setModalMode("edit");
    setEditingEntry(entry);
    setFormData({
      day: entry.day || "MON",
      period: Number(entry.period) || 1,
      subject: entry.subject ? String(entry.subject) : "",
      teacher: entry.teacher ? String(entry.teacher) : "",
    });
    setIsModalOpen(true);
  };

  // Submit Add or Edit Period
  const handleSavePeriod = async (e) => {
    e.preventDefault();
    if (!selectedClass) {
      toast.error("Please select a class section first.");
      return;
    }

    if (!formData.subject || !formData.teacher) {
      toast.error("Please select both subject and teacher.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        class_section: Number(selectedClass.id),
        day: formData.day,
        period: Number(formData.period),
        subject: Number(formData.subject),
        teacher: Number(formData.teacher),
      };

      if (modalMode === "edit" && editingEntry) {
        await api.patch(`/management/timetable/${editingEntry.id}/`, payload);
        toast.success(`Period ${formData.period} on ${formData.day} updated successfully!`);
      } else {
        await api.post("/management/timetable/", payload);
        toast.success(`Scheduled Period ${formData.period} on ${formData.day} successfully!`);
      }

      setIsModalOpen(false);
      loadData();
    } catch (err) {
      const detail =
        err.response?.data?.non_field_errors?.[0] ||
        err.response?.data?.detail ||
        (typeof err.response?.data === "string"
          ? err.response.data
          : "Failed to save timetable period. Please check conflicts.");
      toast.error(detail);
    } finally {
      setSubmitting(false);
    }
  };

  // Delete Timetable Entry
  const handleDeleteEntry = (id) => {
    confirmWithToast(
      "Are you sure you want to remove this period from the timetable?",
      async () => {
        try {
          await api.delete(`/management/timetable/${id}/`);
          toast.success("Period removed from timetable.");
          setDeleteConfirmId(null);
          loadData();
        } catch (err) {
          toast.error("Failed to delete timetable entry.");
        }
      },
      {
        confirmText: "Remove Period",
        description: "This period allocation will be removed from the schedule.",
      }
    );
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 transition-colors">
      <Sidebar
        role={userRole || "MANAGEMENT"}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header matching Teacher and Student layouts */}
        <DashboardHeader
          title="Class Timetable"
          subtitle="Weekly instructional schedule & period management across all class sections."
          onOpenSidebar={() => setSidebarOpen(true)}
          actions={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrint}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                title="Print Timetable"
              >
                <Printer size={14} />
                <span>Print</span>
              </button>

              <button
                type="button"
                onClick={loadData}
                disabled={loading}
                className="flex size-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title="Refresh schedule"
              >
                <RefreshCw size={15} className={loading ? "animate-spin text-emerald-600" : ""} />
              </button>

              {isManagement && (
                <Link
                  to={userRole === "PRINCIPAL" ? "/principal/ai-timetable" : "/management/ai-timetable"}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1.5 sm:py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors"
                >
                  <Sparkles size={14} />
                  <span>AI Timetable Agent</span>
                </Link>
              )}

              {isManagement && selectedClass && (
                <button
                  type="button"
                  onClick={() => handleOpenAddModal(selectedDay !== "ALL" ? selectedDay : "MON", 1)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 sm:py-2 text-xs font-semibold text-white shadow-sm shadow-emerald-600/30 hover:bg-emerald-500 transition-all hover:scale-[1.02] cursor-pointer"
                >
                  <Plus size={15} />
                  <span>Add Period</span>
                </button>
              )}
            </div>
          }
        />

        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 max-w-7xl mx-auto w-full">
          {/* Class Selection & Quick Stats Toolbar */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 flex-wrap min-w-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 font-bold">
                    <School size={20} />
                  </div>
                  <div className="min-w-0">
                    <label htmlFor="class-selector" className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                      Active Class Section
                    </label>
                    <select
                      id="class-selector"
                      value={selectedClassId}
                      onChange={(e) => handleSelectClass(e.target.value)}
                      className="mt-0.5 block w-full sm:w-auto min-w-[180px] max-w-[260px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/80 px-2.5 py-1.5 text-xs sm:text-sm font-bold text-slate-900 dark:text-white outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:focus:ring-emerald-950 cursor-pointer truncate"
                    >
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.standard} - {c.section}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {selectedClass && (
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 text-xs shrink-0 max-w-full">
                    <span className="text-slate-500 dark:text-slate-400">Class Teacher:</span>
                    <strong className="text-slate-900 dark:text-slate-100 font-semibold truncate max-w-[180px]">
                      {selectedClass.class_teacher_name || "Unassigned"}
                    </strong>
                  </div>
                )}
              </div>

              {/* Stats badges */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/50 dark:border-emerald-800/50 px-2.5 py-1 font-bold text-emerald-700 dark:text-emerald-300">
                  {classMetrics.totalPeriods} Periods / Week
                </span>
                <span className="rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/50 dark:border-emerald-800/50 px-2.5 py-1 font-bold text-emerald-700 dark:text-emerald-300">
                  {classMetrics.distinctSubjects} Subjects
                </span>
                <span className="rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1 font-bold text-slate-700 dark:text-slate-300">
                  {classMetrics.distinctTeachers} Teachers
                </span>
              </div>
            </div>
          </div>

          {/* Day Filter Pills */}
          <div className="flex items-center justify-between gap-3 overflow-x-auto pb-1">
            <DayPills
              selectedDay={selectedDay}
              onSelectDay={setSelectedDay}
              dayCounts={dayCounts}
              totalCount={classMetrics.totalPeriods}
              allLabel="Weekly View"
            />
          </div>

          {/* Timetable Period Grid (Matching Teacher & Student page layout) */}
          {loading ? (
            <div className="flex items-center justify-center p-16">
              <LoadingSpinner size="lg" text="Loading timetable schedule..." />
            </div>
          ) : classes.length === 0 ? (
            <EmptyState
              title="No class sections registered"
              description="Create class sections first in Class Sections before setting up timetables."
            />
          ) : (
            <div className="space-y-4">
              {displayDays.map((day) => {
                const dayEntryMap = grid[day.key] || {};
                const activeCount = Object.keys(dayEntryMap).length;

                return (
                  <Card key={day.key} noPadding className="overflow-hidden">
                    {/* Day Row Header */}
                    <div className="flex items-center justify-between bg-slate-50/80 dark:bg-slate-800/60 px-4 sm:px-5 py-2.5 sm:py-3 border-b border-slate-200 dark:border-slate-800">
                      <div className="flex items-center gap-2.5">
                        <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                          {day.label}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          ({activeCount} {activeCount === 1 ? "Class" : "Classes"})
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
                          {day.key}
                        </span>
                        {isManagement && (
                          <button
                            type="button"
                            onClick={() => handleOpenAddModal(day.key, activeCount + 1 <= 8 ? activeCount + 1 : 1)}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 transition-colors cursor-pointer"
                          >
                            <Plus size={12} />
                            <span>Add</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 8 Periods Responsive Grid */}
                    <div className="grid grid-cols-2 xs:grid-cols-2 sm:grid-cols-4 md:grid-cols-8 divide-x divide-y md:divide-y-0 divide-slate-100 dark:divide-slate-800/80">
                      {PERIODS.map((periodNum) => {
                        const item = dayEntryMap[periodNum];
                        const subjectColor = item ? getSubjectBadgeColor(item.subject_name) : "";

                        return (
                          <div
                            key={periodNum}
                            className={`group relative p-2.5 sm:p-3 min-h-[110px] sm:min-h-[115px] flex flex-col justify-between transition-colors ${
                              item
                                ? "bg-white dark:bg-slate-900/90 hover:bg-emerald-50/20 dark:hover:bg-slate-800/40"
                                : "bg-slate-50/40 dark:bg-slate-950/40 hover:bg-slate-100/60 dark:hover:bg-slate-900/40 text-slate-400"
                            }`}
                          >
                            {/* Period Header */}
                            <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase">
                              <span>P{periodNum}</span>
                              {item ? (
                                <span className="size-1.5 rounded-full bg-emerald-500" />
                              ) : isManagement ? (
                                <button
                                  type="button"
                                  onClick={() => handleOpenAddModal(day.key, periodNum)}
                                  className="opacity-0 group-hover:opacity-100 text-emerald-600 hover:text-emerald-800 transition-opacity cursor-pointer"
                                  title={`Schedule Period ${periodNum}`}
                                >
                                  <Plus size={12} />
                                </button>
                              ) : null}
                            </div>

                            {/* Scheduled Content or Free Slot */}
                            {item ? (
                              <div className="my-1 min-w-0 overflow-hidden">
                                <p
                                  className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1"
                                  title={item.subject_name || "Subject"}
                                >
                                  {item.subject_name || (typeof item.subject === "object" ? item.subject.name : "Subject")}
                                </p>
                                <p
                                  className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 truncate mt-0.5 flex items-center gap-1"
                                  title={item.teacher_name || "Instructor"}
                                >
                                  <Users size={11} className="shrink-0" />
                                  <span className="truncate">{item.teacher_name || "Faculty Member"}</span>
                                </p>
                              </div>
                            ) : (
                              <div
                                onClick={() => isManagement && handleOpenAddModal(day.key, periodNum)}
                                className={`flex flex-col items-center justify-center h-full my-auto ${
                                  isManagement ? "cursor-pointer" : ""
                                }`}
                              >
                                <span className="text-[11px] text-slate-300 dark:text-slate-700 font-semibold group-hover:text-emerald-500 transition-colors">
                                  Free
                                </span>
                                {isManagement && (
                                  <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-semibold opacity-0 group-hover:opacity-100 transition-opacity mt-0.5">
                                    + Add
                                  </span>
                                )}
                              </div>
                            )}

                            {/* Footer / Management Actions (Edit & Delete) */}
                            <div className="flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                              <span className="truncate">{item?.code || ""}</span>

                              {isManagement && item && (
                                <div className="flex items-center gap-1">
                                  {deleteConfirmId === item.id ? (
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteEntry(item.id)}
                                        className="rounded bg-rose-600 px-1 py-0.2 text-[9px] font-bold text-white hover:bg-rose-700 cursor-pointer"
                                      >
                                        Yes
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setDeleteConfirmId(null)}
                                        className="rounded bg-slate-200 dark:bg-slate-700 px-1 py-0.2 text-[9px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                                      >
                                        No
                                      </button>
                                    </div>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleOpenEditModal(item)}
                                        className="opacity-0 group-hover:opacity-100 p-0.5 text-slate-400 hover:text-emerald-600 transition-opacity cursor-pointer"
                                        title="Edit this period"
                                      >
                                        <Edit2 size={11} />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setDeleteConfirmId(item.id)}
                                        className="opacity-0 group-hover:opacity-100 p-0.5 text-slate-400 hover:text-rose-600 transition-opacity cursor-pointer"
                                        title="Delete this period"
                                      >
                                        <Trash2 size={11} />
                                      </button>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </main>

        {/* Add / Edit Period Modal */}
        {isModalOpen && selectedClass && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 animate-fadeIn">
            <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-2xl border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="absolute right-5 top-5 rounded-full p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:text-slate-300 transition-colors"
              >
                <X size={18} />
              </button>

              <div className="flex items-center gap-3 mb-6">
                <div className="flex size-11 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-800">
                  <CalendarDays size={22} />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    {modalMode === "edit" ? "Edit Scheduled Period" : "Schedule Timetable Period"}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Target Class: <strong className="text-emerald-600 dark:text-emerald-400">{selectedClass.standard} - {selectedClass.section}</strong>
                  </p>
                </div>
              </div>

              <form onSubmit={handleSavePeriod} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  {/* Day */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Day of the Week <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={formData.day}
                      onChange={(e) => setFormData({ ...formData, day: e.target.value })}
                      required
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:focus:ring-emerald-950"
                    >
                      {DAYS.map((d) => (
                        <option key={d.key} value={d.key}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Period */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Period Number <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={formData.period}
                      onChange={(e) => setFormData({ ...formData, period: Number(e.target.value) })}
                      required
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:focus:ring-emerald-950"
                    >
                      {PERIODS.map((num) => (
                        <option key={num} value={num}>
                          Period {num}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Subject Selection */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Curriculum Subject <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formData.subject}
                    onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                    required
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:focus:ring-emerald-950"
                  >
                    <option value="">-- Choose Subject --</option>
                    {subjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name} {sub.code ? `(${sub.code})` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Teacher Selection */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Assigned Teaching Faculty <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formData.teacher}
                    onChange={(e) => setFormData({ ...formData, teacher: e.target.value })}
                    required
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:focus:ring-emerald-950"
                  >
                    <option value="">-- Choose Faculty Member --</option>
                    {teachers.map((t) => {
                      const isAssigned =
                        t.assigned_classes?.some((c) => String(c.id) === String(selectedClass.id)) ||
                        t.assigned_class_ids?.some((id) => String(id) === String(selectedClass.id));
                      return (
                        <option key={t.id} value={t.id}>
                          {t.full_name || t.username} {t.qualification ? `(${t.qualification})` : ""} {isAssigned ? "✓ (Assigned to this class)" : ""}
                        </option>
                      );
                    })}
                  </select>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Teachers can teach in any class to which they are assigned. If unassigned, the class will be added automatically upon scheduling.
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-500 shadow-emerald-600/25 disabled:opacity-50 cursor-pointer"
                  >
                    {submitting
                      ? "Saving..."
                      : modalMode === "edit"
                      ? "Save Changes"
                      : "Schedule Period"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}