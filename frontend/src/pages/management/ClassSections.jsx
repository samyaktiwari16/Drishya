import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  GraduationCap,
  RefreshCw,
  School,
  Users,
  AlertCircle,
  CalendarDays,
  Plus,
  Check,
  X,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Trash2,
  Lock,
  Layers,
  ChevronRight,
  BookMarked,
  Filter,
  Menu,
  LogOut,
} from "lucide-react";
import { toast } from "sonner";
import { confirmWithToast } from "../../services/confirmToast";
import api from "../../services/api";
import Sidebar from "../../components/Sidebar";
import ThemeToggle from "../../components/ThemeToggle";
import DashboardFooter from "../../components/DashboardFooter";

const STANDARD_CHOICES = [
  "Nursery",
  "LKG",
  "UKG",
  "1st Grade",
  "2nd Grade",
  "3rd Grade",
  "4th Grade",
  "5th Grade",
  "6th Grade",
  "7th Grade",
  "8th Grade",
  "9th Grade",
  "10th Grade",
  "11th Grade PCMB",
  "11th Grade PCB",
  "11th Grade PCM",
  "11th Grade Humanities",
  "11th Grade Commerce",
  "12th Grade PCMB",
  "12th Grade PCB",
  "12th Grade PCM",
  "12th Grade Humanities",
  "12th Grade Commerce",
];

const getItems = (response) => {
  const data = response?.data;
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.data)) return data.data;
  return [];
};

export default function ClassSectionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  // Core data states
  const [classSections, setClassSections] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [allocations, setAllocations] = useState([]);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Tab state: 'sections' | 'faculty-subjects' | 'allocations'
  const [activeTab, setActiveTab] = useState(searchParams.get("tab") || "sections");

  // Filter & Search states
  const [sectionSearch, setSectionSearch] = useState("");
  const [standardFilter, setStandardFilter] = useState("ALL");
  const [teacherSearch, setTeacherSearch] = useState("");
  const [selectedClassForAllocations, setSelectedClassForAllocations] = useState(null);

  // Modal states
  const [isCreateClassModalOpen, setIsCreateClassModalOpen] = useState(false);
  const [assignClassTeacherModal, setAssignClassTeacherModal] = useState(null); // classSection object
  const [assignSubjectsTeacherModal, setAssignSubjectsTeacherModal] = useState(null); // teacher object
  const [isAllocateModalOpen, setIsAllocateModalOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Form states
  const [createClassForm, setCreateClassForm] = useState({
    standard: STANDARD_CHOICES[6], // Default 4th Grade
    section: "A",
    class_teacher: "",
  });

  const [assignClassTeacherValue, setAssignClassTeacherValue] = useState("");
  const [selectedSubjectIdsForTeacher, setSelectedSubjectIdsForTeacher] = useState([]);

  const [allocateForm, setAllocateForm] = useState({
    class_section: "",
    subject: "",
    teacher: "",
  });

  // Load All Management Data
  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [classRes, teacherRes, subjectRes, allocRes] = await Promise.allSettled([
        api.get("/management/class-sections/"),
        api.get("/management/teachers/"),
        api.get("/management/subjects/"),
        api.get("/management/teacher-class-subjects/"),
      ]);

      const classesData = classRes.status === "fulfilled" ? getItems(classRes.value) : [];
      const teachersData = teacherRes.status === "fulfilled" ? getItems(teacherRes.value) : [];
      const subjectsData = subjectRes.status === "fulfilled" ? getItems(subjectRes.value) : [];
      const allocsData = allocRes.status === "fulfilled" ? getItems(allocRes.value) : [];

      setClassSections(classesData);
      setTeachers(teachersData);
      setSubjects(subjectsData);
      setAllocations(allocsData);

      // Set default selected class for allocation tab if none selected
      if (classesData.length > 0 && !selectedClassForAllocations) {
        setSelectedClassForAllocations(classesData[0].id);
      }
    } catch (err) {
      setError("Unable to load class sections and faculty data. Please verify network connection.");
    } finally {
      setLoading(false);
    }
  }, [selectedClassForAllocations]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  // Sync tab with URL search parameter
  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("tab", tab);
      return next;
    });
  };

  // Metrics
  const stats = useMemo(() => {
    const totalSections = classSections.length;
    const assignedClassTeachers = classSections.filter((c) => c.class_teacher != null).length;
    const totalFaculty = teachers.length;
    const facultyWithSubjects = teachers.filter((t) => t.assigned_subject_ids?.length > 0).length;
    const totalAllocations = allocations.length;
    return {
      totalSections,
      assignedClassTeachers,
      totalFaculty,
      facultyWithSubjects,
      totalAllocations,
    };
  }, [classSections, teachers, allocations]);

  // Filtered Class Sections
  const filteredClassSections = useMemo(() => {
    return classSections.filter((item) => {
      const matchStd = standardFilter === "ALL" || item.standard === standardFilter;
      const q = sectionSearch.trim().toLowerCase();
      const matchSearch =
        !q ||
        item.standard?.toLowerCase().includes(q) ||
        item.section?.toLowerCase().includes(q) ||
        item.class_teacher_name?.toLowerCase().includes(q);
      return matchStd && matchSearch;
    });
  }, [classSections, standardFilter, sectionSearch]);

  // Filtered Teachers
  const filteredTeachers = useMemo(() => {
    const q = teacherSearch.trim().toLowerCase();
    if (!q) return teachers;
    return teachers.filter(
      (t) =>
        t.full_name?.toLowerCase().includes(q) ||
        t.username?.toLowerCase().includes(q) ||
        t.employee_id?.toLowerCase().includes(q) ||
        t.qualification?.toLowerCase().includes(q) ||
        t.assigned_subjects?.some((s) => s.name?.toLowerCase().includes(q))
    );
  }, [teachers, teacherSearch]);

  // Currently Selected Class Section for Allocations Tab
  const currentClassForAllocations = useMemo(() => {
    return classSections.find((c) => c.id === Number(selectedClassForAllocations)) || classSections[0] || null;
  }, [classSections, selectedClassForAllocations]);

  // Allocations for the selected class section
  const currentClassAllocations = useMemo(() => {
    if (!currentClassForAllocations) return [];
    return allocations.filter((a) => a.class_section === currentClassForAllocations.id);
  }, [allocations, currentClassForAllocations]);

  // ---------------------------------------------------------------------------
  // Action Handlers
  // ---------------------------------------------------------------------------

  // 1. Create Class Section
  const handleOpenCreateClassModal = () => {
    setCreateClassForm({
      standard: STANDARD_CHOICES[6],
      section: "A",
      class_teacher: "",
    });
    setIsCreateClassModalOpen(true);
  };

  const handleCreateClassSection = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        standard: createClassForm.standard,
        section: createClassForm.section.trim().toUpperCase(),
        class_teacher: createClassForm.class_teacher ? Number(createClassForm.class_teacher) : null,
      };

      const res = await api.post("/management/class-sections/", payload);
      toast.success(`Class Section "${payload.standard} - ${payload.section}" created successfully!`);
      setIsCreateClassModalOpen(false);
      loadDashboardData();
    } catch (err) {
      const detail =
        err.response?.data?.non_field_errors?.[0] ||
        err.response?.data?.detail ||
        err.response?.data?.standard?.[0] ||
        err.response?.data?.section?.[0] ||
        err.response?.data?.class_teacher?.[0] ||
        "Failed to create class section. Please check standard and section combination.";
      toast.error(detail);
    } finally {
      setSubmitting(false);
    }
  };

  // 2. Assign Class Teacher
  const handleOpenAssignClassTeacher = (classSection) => {
    setAssignClassTeacherModal(classSection);
    setAssignClassTeacherValue(classSection.class_teacher ? String(classSection.class_teacher) : "");
  };

  const handleSaveClassTeacher = async (e) => {
    e.preventDefault();
    if (!assignClassTeacherModal) return;

    setSubmitting(true);
    try {
      const teacherId = assignClassTeacherValue ? Number(assignClassTeacherValue) : null;
      await api.patch(`/management/class-sections/${assignClassTeacherModal.id}/`, {
        class_teacher: teacherId,
      });

      toast.success(
        teacherId
          ? `Class Teacher updated for ${assignClassTeacherModal.standard} - ${assignClassTeacherModal.section}!`
          : `Class Teacher unassigned from ${assignClassTeacherModal.standard} - ${assignClassTeacherModal.section}.`
      );
      setAssignClassTeacherModal(null);
      loadDashboardData();
    } catch (err) {
      const detail =
        err.response?.data?.class_teacher?.[0] ||
        err.response?.data?.detail ||
        "Failed to update class teacher.";
      toast.error(detail);
    } finally {
      setSubmitting(false);
    }
  };

  // 3. Assign Subjects to Teacher ("assign subject to teachers")
  const handleOpenAssignSubjectsTeacher = (teacher) => {
    setAssignSubjectsTeacherModal(teacher);
    setSelectedSubjectIdsForTeacher(teacher.assigned_subject_ids ? [...teacher.assigned_subject_ids] : []);
  };

  const toggleSubjectForTeacher = (subjectId) => {
    setSelectedSubjectIdsForTeacher((prev) =>
      prev.includes(subjectId) ? prev.filter((id) => id !== subjectId) : [...prev, subjectId]
    );
  };

  const handleSaveTeacherSubjects = async (e) => {
    e.preventDefault();
    if (!assignSubjectsTeacherModal) return;

    setSubmitting(true);
    try {
      const res = await api.post(
        `/management/teachers/${assignSubjectsTeacherModal.id}/assign-subjects/`,
        { subject_ids: selectedSubjectIdsForTeacher }
      );

      toast.success(res.data?.message || "Teacher subjects updated successfully!");
      setAssignSubjectsTeacherModal(null);
      loadDashboardData();
    } catch (err) {
      const detail = err.response?.data?.detail || "Failed to update teacher subjects.";
      toast.error(detail);
    } finally {
      setSubmitting(false);
    }
  };

  // 4. Allocate Subject Teacher to Class Section ("teachers can teach only assigned subject in any class section")
  const handleOpenAllocateModal = (prefillClassId = null) => {
    const classId = prefillClassId || selectedClassForAllocations || (classSections[0] ? classSections[0].id : "");
    setAllocateForm({
      class_section: classId ? String(classId) : "",
      subject: "",
      teacher: "",
    });
    setIsAllocateModalOpen(true);
  };

  // All teachers are available for selection with qualification
  const allTeachersForAllocation = useMemo(() => teachers, [teachers]);
  const allSubjectsForAllocation = useMemo(() => subjects, [subjects]);

  const handleSubjectChangeInAllocate = (subId) => {
    setAllocateForm((prev) => ({
      ...prev,
      subject: subId,
    }));
  };

  const handleTeacherChangeInAllocate = (teacherId) => {
    setAllocateForm((prev) => ({
      ...prev,
      teacher: teacherId,
    }));
  };

  const handleCreateAllocation = async (e) => {
    e.preventDefault();
    if (!allocateForm.class_section || !allocateForm.subject || !allocateForm.teacher) {
      toast.error("Please select Class Section, Subject, and Teacher.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        class_section: Number(allocateForm.class_section),
        subject: Number(allocateForm.subject),
        teacher: Number(allocateForm.teacher),
      };

      await api.post("/management/teacher-class-subjects/", payload);
      toast.success("Subject teacher assigned to class section successfully!");
      setIsAllocateModalOpen(false);
      loadDashboardData();
    } catch (err) {
      const detail =
        err.response?.data?.subject?.[0] ||
        err.response?.data?.non_field_errors?.[0] ||
        err.response?.data?.detail ||
        (typeof err.response?.data === "string" ? err.response.data : JSON.stringify(err.response?.data || "Allocation failed."));
      toast.error(detail);
    } finally {
      setSubmitting(false);
    }
  };

  // Delete Allocation
  const handleDeleteAllocation = (allocId) => {
    confirmWithToast(
      "Are you sure you want to remove this teacher allocation from the class section?",
      async () => {
        try {
          await api.delete(`/management/teacher-class-subjects/${allocId}/`);
          toast.success("Subject allocation removed from class section.");
          loadDashboardData();
        } catch (err) {
          toast.error("Failed to remove subject allocation.");
        }
      },
      {
        confirmText: "Remove Allocation",
        description: "The teacher will no longer be assigned to teach this subject in this section.",
      }
    );
  };

  const userRole = (
    localStorage.getItem("role") ||
    sessionStorage.getItem("role") ||
    "MANAGEMENT"
  ).toUpperCase();

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 transition-colors">
      {/* Universal Management Sidebar */}
      <Sidebar
        role={userRole}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Top Header */}
        <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 py-4 sm:px-8">
          <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
                aria-label="Open sidebar"
              >
                <Menu size={20} />
              </button>

              <Link
                to="/management/dashboard"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <ArrowLeft size={16} />
                <span>Dashboard</span>
              </Link>

              <div>
                <div className="flex items-center gap-2">
                  <span className="flex size-8 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
                    <School size={18} />
                  </span>
                  <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                    Class & Faculty Governance
                  </h1>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 hidden sm:block">
                  Class section creation • Class teacher appointment • Faculty subject assignment & governance
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <Link
                to="/timetable"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <CalendarDays size={15} className="text-emerald-600 dark:text-emerald-400" />
                <span className="hidden sm:inline">Timetable Hub</span>
              </Link>

              {/* Theme Toggle */}
              <ThemeToggle compact />

              <button
                onClick={loadDashboardData}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
              >
                <RefreshCw
                  size={15}
                  className={loading ? "animate-spin text-emerald-600" : "text-slate-500 dark:text-slate-400"}
                />
                <span className="hidden sm:inline">Refresh</span>
              </button>

              <button
                onClick={handleOpenCreateClassModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-emerald-600/30 hover:bg-emerald-500 transition-all hover:scale-[1.02]"
              >
                <Plus size={16} />
                <span>Create Class Section</span>
              </button>

              <Link
                to="/logout"
                title="Logout"
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-2.5 sm:px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors"
              >
                <LogOut size={14} />
                <span className="hidden sm:inline">Logout</span>
              </Link>
            </div>
          </div>
        </header>

      <main className="flex-1 w-full mx-auto max-w-7xl p-4 sm:p-6 lg:p-8 space-y-7">
        {/* Error Banner */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 p-4 text-sm text-rose-800 dark:text-rose-200"
          >
            <AlertCircle size={20} className="mt-0.5 shrink-0 text-rose-600 dark:text-rose-400" />
            <div>
              <p className="font-semibold text-rose-900 dark:text-rose-200">Connection notice</p>
              <p className="mt-0.5 text-rose-700 dark:text-rose-300">{error}</p>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* STATS OVERVIEW CARDS */}
        {/* ========================================================================= */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Class Sections
                </p>
                <p className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                  {stats.totalSections}
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Active divisions</p>
              </div>
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/60 p-3 text-emerald-600 dark:text-emerald-400">
                <School size={24} />
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Class Teachers
                </p>
                <p className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                  {stats.assignedClassTeachers}{" "}
                  <span className="text-sm font-normal text-slate-400 dark:text-slate-500">/ {stats.totalSections}</span>
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Assigned homerooms</p>
              </div>
              <div className="rounded-xl bg-teal-50 dark:bg-teal-950/60 p-3 text-teal-600 dark:text-teal-400">
                <UserCheck size={24} />
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Faculty Specialization
                </p>
                <p className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                  {stats.facultyWithSubjects}{" "}
                  <span className="text-sm font-normal text-slate-400 dark:text-slate-500">/ {stats.totalFaculty}</span>
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Teachers with subjects</p>
              </div>
              <div className="rounded-xl bg-sky-50 dark:bg-sky-950/60 p-3 text-sky-600 dark:text-sky-400">
                <BookOpen size={24} />
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Subject Allocations
                </p>
                <p className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                  {stats.totalAllocations}
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Section-subject mappings</p>
              </div>
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/60 p-3 text-amber-600 dark:text-amber-400">
                <Layers size={24} />
              </div>
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* TABS NAVIGATION */}
        {/* ========================================================================= */}
        <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-px overflow-x-auto scrollbar-none">
          <button
            onClick={() => handleTabChange("sections")}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "sections"
                ? "border-emerald-600 text-emerald-700 dark:border-emerald-400 dark:text-emerald-400"
                : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700"
            }`}
          >
            <School size={17} />
            <span>Class Sections & Class Teachers</span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs ${
                activeTab === "sections"
                  ? "bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
              }`}
            >
              {classSections.length}
            </span>
          </button>

          <button
            onClick={() => handleTabChange("faculty-subjects")}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "faculty-subjects"
                ? "border-emerald-600 text-emerald-700 dark:border-emerald-400 dark:text-emerald-400"
                : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700"
            }`}
          >
            <Users size={17} />
            <span>Assign Subjects to Teachers</span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs ${
                activeTab === "faculty-subjects"
                  ? "bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
              }`}
            >
              {teachers.length}
            </span>
          </button>

          <button
            onClick={() => handleTabChange("allocations")}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "allocations"
                ? "border-emerald-600 text-emerald-700 dark:border-emerald-400 dark:text-emerald-400"
                : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700"
            }`}
          >
            <Layers size={17} />
            <span>Section Subject Allocations</span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs ${
                activeTab === "allocations"
                  ? "bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
              }`}
            >
              {allocations.length}
            </span>
          </button>
        </div>

        {/* ========================================================================= */}
        {/* TAB 1: CLASS SECTIONS & CLASS TEACHERS */}
        {/* ========================================================================= */}
        {activeTab === "sections" && (
          <div className="space-y-5">
            {/* Filter toolbar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
              <div className="flex flex-1 items-center gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search standard, section or teacher..."
                    value={sectionSearch}
                    onChange={(e) => setSectionSearch(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 py-2 pl-9 pr-3 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>

                <select
                  value={standardFilter}
                  onChange={(e) => setStandardFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 outline-none focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-emerald-500/20"
                >
                  <option value="ALL">All Grades</option>
                  {Array.from(new Set(classSections.map((c) => c.standard))).map((std) => (
                    <option key={std} value={std}>
                      {std}
                    </option>
                  ))}
                </select>
              </div>

              <button
                onClick={handleOpenCreateClassModal}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-500 transition-colors cursor-pointer"
              >
                <Plus size={15} />
                <span>New Class Section</span>
              </button>
            </div>

            {/* Class Sections Table */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
              <div className="border-b border-slate-100 dark:border-slate-800 px-5 py-4 flex items-center justify-between">
                <div>
                  <h2 className="font-bold text-slate-900 dark:text-white">All Class Sections</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Click "Assign Class Teacher" to appoint or change the homeroom teacher.
                  </p>
                </div>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {filteredClassSections.length} Sections
                </span>
              </div>

              {loading ? (
                <div className="flex items-center justify-center gap-3 p-12 text-slate-500 dark:text-slate-400">
                  <RefreshCw size={20} className="animate-spin text-emerald-600 dark:text-emerald-400" />
                  <span className="text-xs font-semibold">Loading class sections...</span>
                </div>
              ) : filteredClassSections.length === 0 ? (
                <div className="p-12 text-center">
                  <School size={36} className="mx-auto mb-3 text-slate-300 dark:text-slate-700" />
                  <p className="font-semibold text-slate-700 dark:text-slate-200">No class sections found</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {sectionSearch || standardFilter !== "ALL"
                      ? "No sections match your search criteria."
                      : "Create your first class section using the button above."}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50/80 dark:bg-slate-800/50 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-200/80 dark:border-slate-800">
                      <tr>
                        <th className="px-5 py-3.5">#</th>
                        <th className="px-5 py-3.5">Class / Standard</th>
                        <th className="px-5 py-3.5">Section</th>
                        <th className="px-5 py-3.5">Class Teacher</th>
                        <th className="px-5 py-3.5">Teaching Faculty</th>
                        <th className="px-5 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                      {filteredClassSections.map((item, index) => {
                        const classAllocs = allocations.filter((a) => a.class_section === item.id);
                        return (
                          <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                            <td className="px-5 py-4 text-xs font-medium text-slate-400">
                              {index + 1}
                            </td>

                            <td className="px-5 py-4">
                              <span className="font-semibold text-slate-900 dark:text-white">{item.standard}</span>
                            </td>

                            <td className="px-5 py-4">
                              <span className="inline-flex size-7 items-center justify-center rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-xs font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                {item.section}
                              </span>
                            </td>

                            <td className="px-5 py-4">
                              {item.class_teacher ? (
                                <div className="flex items-center gap-2">
                                  <div className="flex size-7 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300">
                                    <GraduationCap size={15} />
                                  </div>
                                  <div>
                                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                                      {item.class_teacher_name || "Assigned"}
                                    </p>
                                    <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
                                      Class Teacher Appointed
                                    </p>
                                  </div>
                                </div>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-950/60 px-2.5 py-1 text-xs font-medium text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800">
                                  Unassigned
                                </span>
                              )}
                            </td>

                            <td className="px-5 py-4">
                              <button
                                onClick={() => {
                                  setSelectedClassForAllocations(item.id);
                                  handleTabChange("allocations");
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                              >
                                <Users size={13} className="text-emerald-600 dark:text-emerald-400" />
                                <span>{classAllocs.length} Subject Teachers</span>
                              </button>
                            </td>

                            <td className="px-5 py-4 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  onClick={() => handleOpenAssignClassTeacher(item)}
                                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 transition-colors cursor-pointer"
                                >
                                  <UserCheck size={14} />
                                  <span>{item.class_teacher ? "Change Teacher" : "Assign Teacher"}</span>
                                </button>

                                <Link
                                  to={`/timetable?class=${item.id}`}
                                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                                >
                                  <CalendarDays size={14} className="text-slate-500 dark:text-slate-400" />
                                  <span>Schedule</span>
                                </Link>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 2: FACULTY SUBJECT ASSIGNMENT ("assign subject to teachers") */}
        {/* ========================================================================= */}
        {activeTab === "faculty-subjects" && (
          <div className="space-y-5">
            {/* Rule Explanatory Banner */}
            <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/40 p-4 text-emerald-950 dark:text-emerald-100 shadow-xs">
              <Sparkles size={20} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div>
                <p className="font-bold text-sm text-emerald-950 dark:text-emerald-100">
                  Faculty Teaching Qualifications & Subject Assignment
                </p>
                <p className="mt-0.5 text-xs text-emerald-800 dark:text-emerald-200/90 leading-relaxed">
                  Management staff assigns subjects to teachers here. Under school policy,{" "}
                  <strong>teachers can teach only assigned subjects in any class section</strong>. Once
                  subjects are assigned to a teacher, they can be scheduled for those subjects across all class
                  sections.
                </p>
              </div>
            </div>

            {/* Search & Actions Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
              <div className="relative flex-1 max-w-md">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search faculty by name, employee ID, qualification or subject..."
                  value={teacherSearch}
                  onChange={(e) => setTeacherSearch(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 py-2 pl-9 pr-3 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              <Link
                to="/management/create-subject"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-2xs hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
              >
                <BookOpen size={14} className="text-emerald-600 dark:text-emerald-400" />
                <span>Manage Subjects Catalog</span>
              </Link>
            </div>

            {/* Teachers Table */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
              <div className="border-b border-slate-100 dark:border-slate-800 px-5 py-4 flex items-center justify-between">
                <div>
                  <h2 className="font-bold text-slate-900 dark:text-white">Teaching Faculty Directory</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Select any teacher to configure their assigned teaching subjects.
                  </p>
                </div>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {filteredTeachers.length} Faculty Members
                </span>
              </div>

              {loading ? (
                <div className="flex items-center justify-center gap-3 p-12 text-slate-500 dark:text-slate-400">
                  <RefreshCw size={20} className="animate-spin text-emerald-600 dark:text-emerald-400" />
                  <span className="text-xs font-semibold">Loading faculty profiles...</span>
                </div>
              ) : filteredTeachers.length === 0 ? (
                <div className="p-12 text-center">
                  <Users size={36} className="mx-auto mb-3 text-slate-300 dark:text-slate-700" />
                  <p className="font-semibold text-slate-700 dark:text-slate-200">No teachers found</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {teacherSearch ? "No faculty members match your search." : "No teachers registered yet."}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50/80 dark:bg-slate-800/50 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-200/80 dark:border-slate-800">
                      <tr>
                        <th className="px-5 py-3.5">#</th>
                        <th className="px-5 py-3.5">Faculty Member</th>
                        <th className="px-5 py-3.5">Employee ID</th>
                        <th className="px-5 py-3.5">Qualification</th>
                        <th className="px-5 py-3.5">Assigned Subjects</th>
                        <th className="px-5 py-3.5">Homeroom Role</th>
                        <th className="px-5 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                      {filteredTeachers.map((teacher, index) => {
                        const assignedSubs = teacher.assigned_subjects || [];
                        return (
                          <tr key={teacher.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                            <td className="px-5 py-4 text-xs font-medium text-slate-400">
                              {index + 1}
                            </td>

                            <td className="px-5 py-4">
                              <div className="flex items-center gap-2.5">
                                <div className="flex size-8 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold text-xs">
                                  {teacher.first_name?.[0] || teacher.username?.[0] || "T"}
                                </div>
                                <div>
                                  <p className="font-semibold text-slate-900 dark:text-white">{teacher.full_name}</p>
                                  <p className="text-[11px] text-slate-400">@{teacher.username}</p>
                                </div>
                              </div>
                            </td>

                            <td className="px-5 py-4">
                              <span className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md">
                                {teacher.employee_id || "—"}
                              </span>
                            </td>

                            <td className="px-5 py-4 text-xs text-slate-600 dark:text-slate-300">
                              {teacher.qualification || "—"}
                            </td>

                            <td className="px-5 py-4">
                              <div className="flex flex-wrap items-center gap-1.5 max-w-md">
                                {assignedSubs.length > 0 ? (
                                  assignedSubs.map((sub) => (
                                    <span
                                      key={sub.id}
                                      className="inline-flex items-center gap-1 rounded-md bg-emerald-50 dark:bg-emerald-950/60 px-2 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/70"
                                    >
                                      <BookOpen size={11} />
                                      {sub.name}
                                    </span>
                                  ))
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300 border border-amber-200/50 dark:border-amber-800/60">
                                    No subjects assigned
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="px-5 py-4">
                              {teacher.class_section ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-200/50 dark:border-emerald-800">
                                  <UserCheck size={12} />
                                  {teacher.class_section.name || "Class Teacher"}
                                </span>
                              ) : (
                                <span className="text-xs text-slate-400">None</span>
                              )}
                            </td>

                            <td className="px-5 py-4 text-right">
                              <button
                                onClick={() => handleOpenAssignSubjectsTeacher(teacher)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 transition-colors cursor-pointer"
                              >
                                <BookMarked size={14} />
                                <span>Assign Subjects</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 3: SECTION SUBJECT ALLOCATIONS */}
        {/* ========================================================================= */}
        {activeTab === "allocations" && (
          <div className="space-y-5">
            {/* Rule Enforcement Notice */}
            <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/40 p-4 text-emerald-950 dark:text-emerald-100 shadow-xs">
              <ShieldCheck size={20} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div>
                <p className="font-bold text-sm">
                  Active Rule: Teachers can teach only assigned subjects in any class section
                </p>
                <p className="mt-0.5 text-xs text-emerald-800 dark:text-emerald-200/90 leading-relaxed">
                  When assigning a subject teacher to this section, our governance engine filters teachers
                  strictly by their assigned subjects. You cannot assign a teacher to teach a subject they are not
                  assigned to.
                </p>
              </div>
            </div>

            {/* Class Section Selector & Allocate Button */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-3">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Target Class Section:
                </span>
                <select
                  value={selectedClassForAllocations || ""}
                  onChange={(e) => setSelectedClassForAllocations(Number(e.target.value))}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-emerald-500/20"
                >
                  {classSections.map((cs) => (
                    <option key={cs.id} value={cs.id}>
                      {cs.standard} - {cs.section} {cs.class_teacher_name ? `(${cs.class_teacher_name})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleOpenAllocateModal(selectedClassForAllocations)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-500 transition-colors cursor-pointer"
                >
                  <Plus size={16} />
                  <span>Allocate Subject Teacher</span>
                </button>

                {currentClassForAllocations && (
                  <Link
                    to={`/timetable?class=${currentClassForAllocations.id}`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                  >
                    <CalendarDays size={15} className="text-emerald-600 dark:text-emerald-400" />
                    <span>View Section Timetable</span>
                  </Link>
                )}
              </div>
            </div>

            {/* Current Class Allocations Table */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
              <div className="border-b border-slate-100 dark:border-slate-800 px-5 py-4 flex items-center justify-between">
                <div>
                  <h2 className="font-bold text-slate-900 dark:text-white">
                    Subject Teachers for{" "}
                    {currentClassForAllocations
                      ? `${currentClassForAllocations.standard} - ${currentClassForAllocations.section}`
                      : "Class Section"}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Faculty assigned to teach designated curriculum subjects in this section.
                  </p>
                </div>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {currentClassAllocations.length} Assigned Subjects
                </span>
              </div>

              {loading ? (
                <div className="flex items-center justify-center gap-3 p-12 text-slate-500 dark:text-slate-400">
                  <RefreshCw size={20} className="animate-spin text-emerald-600 dark:text-emerald-400" />
                  <span className="text-xs font-semibold">Loading allocations...</span>
                </div>
              ) : currentClassAllocations.length === 0 ? (
                <div className="p-12 text-center">
                  <Layers size={36} className="mx-auto mb-3 text-slate-300 dark:text-slate-700" />
                  <p className="font-semibold text-slate-700 dark:text-slate-200">No subject teachers allocated yet</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                    Click "Allocate Subject Teacher" to assign teachers to teach subjects in this section.
                    Remember: faculty can only teach their assigned subjects.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50/80 dark:bg-slate-800/50 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-200/80 dark:border-slate-800">
                      <tr>
                        <th className="px-5 py-3.5">#</th>
                        <th className="px-5 py-3.5">Subject</th>
                        <th className="px-5 py-3.5">Teaching Faculty</th>
                        <th className="px-5 py-3.5">Verification</th>
                        <th className="px-5 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                      {currentClassAllocations.map((alloc, index) => {
                        return (
                          <tr key={alloc.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                            <td className="px-5 py-4 text-xs font-medium text-slate-400">
                              {index + 1}
                            </td>

                            <td className="px-5 py-4">
                              <div className="flex items-center gap-2">
                                <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                                  <BookOpen size={14} />
                                </span>
                                <div>
                                  <p className="font-semibold text-slate-900 dark:text-white">{alloc.subject_name}</p>
                                </div>
                              </div>
                            </td>

                            <td className="px-5 py-4">
                              <div className="flex items-center gap-2">
                                <div className="flex size-7 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                  <GraduationCap size={15} />
                                </div>
                                <span className="font-semibold text-slate-800 dark:text-slate-100">
                                  {alloc.teacher_name}
                                </span>
                              </div>
                            </td>

                            <td className="px-5 py-4">
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-200/50 dark:border-emerald-800">
                                <Check size={12} />
                                Verified Subject Match
                              </span>
                            </td>

                            <td className="px-5 py-4 text-right">
                              <button
                                onClick={() => handleDeleteAllocation(alloc.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300 transition-colors cursor-pointer"
                              >
                                <Trash2 size={13} />
                                <span>Remove</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      <DashboardFooter role={userRole} />

      {/* ========================================================================= */}
      {/* MODAL 1: CREATE CLASS SECTION */}
      {/* ========================================================================= */}
      {isCreateClassModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                  <School size={19} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">Create Class Section</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Define standard, section & homeroom teacher</p>
                </div>
              </div>
              <button
                onClick={() => setIsCreateClassModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateClassSection} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Grade / Standard *
                </label>
                <select
                  value={createClassForm.standard}
                  onChange={(e) => setCreateClassForm({ ...createClassForm, standard: e.target.value })}
                  required
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 p-2.5 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-emerald-500/20"
                >
                  {STANDARD_CHOICES.map((std) => (
                    <option key={std} value={std}>
                      {std}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Section Identifier (e.g. A, B, C) *
                </label>
                <input
                  type="text"
                  maxLength={5}
                  value={createClassForm.section}
                  onChange={(e) => setCreateClassForm({ ...createClassForm, section: e.target.value.toUpperCase() })}
                  required
                  placeholder="e.g. A"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 p-2.5 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-emerald-500/20 uppercase"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Class Teacher (Optional)
                </label>
                <select
                  value={createClassForm.class_teacher}
                  onChange={(e) => setCreateClassForm({ ...createClassForm, class_teacher: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 p-2.5 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-emerald-500/20"
                >
                  <option value="">-- No Class Teacher Assigned --</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.full_name} ({t.employee_id}) {t.class_section ? `[Already in ${t.class_section.name}]` : ""}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-slate-400">
                  Each teacher can be class teacher of at most one section.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCreateClassModalOpen(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-500 disabled:opacity-50"
                >
                  {submitting ? "Creating..." : "Create Section"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: ASSIGN / CHANGE CLASS TEACHER */}
      {/* ========================================================================= */}
      {assignClassTeacherModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                  <UserCheck size={19} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">Assign Class Teacher</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {assignClassTeacherModal.standard} - {assignClassTeacherModal.section}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setAssignClassTeacherModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveClassTeacher} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Select Appointed Class Teacher
                </label>
                <select
                  value={assignClassTeacherValue}
                  onChange={(e) => setAssignClassTeacherValue(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 p-2.5 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 outline-none transition-all duration-300 ease-in-out hover:border-emerald-400 focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
                >
                  <option value="">-- Remove / No Class Teacher --</option>
                  {teachers.map((t) => {
                    const isAlreadyAssignedElsewhere =
                      t.class_section && t.class_section.id !== assignClassTeacherModal.id;
                    return (
                      <option key={t.id} value={t.id}>
                        {t.full_name} ({t.employee_id}){" "}
                        {isAlreadyAssignedElsewhere ? `[Class Teacher of ${t.class_section.name}]` : ""}
                      </option>
                    );
                  })}
                </select>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Select a faculty member to manage attendance and homeroom responsibilities.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setAssignClassTeacherModal(null)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-500 disabled:opacity-50"
                >
                  {submitting ? "Saving..." : "Confirm Class Teacher"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: ASSIGN SUBJECTS TO TEACHER ("assign subject to teachers") */}
      {/* ========================================================================= */}
      {assignSubjectsTeacherModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-2xl animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                  <BookMarked size={19} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">Assign Teaching Subjects</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Faculty: <strong>{assignSubjectsTeacherModal.full_name}</strong> ({assignSubjectsTeacherModal.employee_id})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setAssignSubjectsTeacherModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X size={18} />
              </button>
            </div>

            <div className="my-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3 text-xs text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
              <p className="font-semibold text-slate-800 dark:text-slate-100">Teaching Eligibility Rule:</p>
              <p className="mt-0.5">
                This teacher will ONLY be permitted to teach the subjects selected below across all class sections.
              </p>
            </div>

            <form onSubmit={handleSaveTeacherSubjects} className="flex-1 flex flex-col overflow-hidden">
              <div className="flex items-center justify-between py-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <span>Select Subjects ({selectedSubjectIdsForTeacher.length} selected):</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedSubjectIdsForTeacher(subjects.map((s) => s.id))}
                    className="text-emerald-600 dark:text-emerald-400 hover:underline"
                  >
                    Select All
                  </button>
                  <span>•</span>
                  <button
                    type="button"
                    onClick={() => setSelectedSubjectIdsForTeacher([])}
                    className="text-slate-500 dark:text-slate-400 hover:underline"
                  >
                    Clear All
                  </button>
                </div>
              </div>

              {/* Subjects Checklist */}
              <div className="flex-1 overflow-y-auto space-y-2 py-2 pr-1">
                {subjects.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">
                    No subjects found in the catalog. Create subjects first.
                  </p>
                ) : (
                  subjects.map((subject) => {
                    const isChecked = selectedSubjectIdsForTeacher.includes(subject.id);
                    return (
                      <label
                        key={subject.id}
                        className={`flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer ${
                          isChecked
                            ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-100 shadow-2xs"
                            : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSubjectForTeacher(subject.id)}
                            className="size-4 rounded-md border-slate-300 text-emerald-600 focus:ring-emerald-500 accent-emerald-600"
                          />
                          <div>
                            <p className="font-semibold text-xs sm:text-sm">{subject.name}</p>
                            <p className="text-[11px] text-slate-400 font-mono">Code: {subject.code}</p>
                          </div>
                        </div>

                        {isChecked && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                            <Check size={14} /> Assigned
                          </span>
                        )}
                      </label>
                    );
                  })
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800 mt-2">
                <button
                  type="button"
                  onClick={() => setAssignSubjectsTeacherModal(null)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-500 disabled:opacity-50"
                >
                  {submitting ? "Updating..." : `Save Assigned Subjects (${selectedSubjectIdsForTeacher.length})`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: ALLOCATE SUBJECT TEACHER ("teachers can teach only assigned subject in any class section") */}
      {/* ========================================================================= */}
      {isAllocateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                  <Layers size={19} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">Allocate Subject Teacher</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Cross-validated by faculty subject assignment</p>
                </div>
              </div>
              <button
                onClick={() => setIsAllocateModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateAllocation} className="mt-5 space-y-4">
              {/* Class Section Select */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Target Class Section <span className="text-rose-500">*</span>
                </label>
                <select
                  value={allocateForm.class_section}
                  onChange={(e) => setAllocateForm({ ...allocateForm, class_section: e.target.value })}
                  required
                  className="custom-select w-full max-w-full rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/30 dark:bg-emerald-950/20 p-2.5 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 truncate"
                >
                  <option value="">-- Choose Class Section --</option>
                  {classSections.map((cs) => (
                    <option key={cs.id} value={cs.id}>
                      {cs.standard} - {cs.section}
                    </option>
                  ))}
                </select>
              </div>

              {/* Subject Select */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Curriculum Subject <span className="text-rose-500">*</span>
                </label>
                <select
                  value={allocateForm.subject}
                  onChange={(e) => handleSubjectChangeInAllocate(e.target.value)}
                  required
                  className="custom-select w-full max-w-full rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/30 dark:bg-emerald-950/20 p-2.5 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 truncate"
                >
                  <option value="">-- Choose Subject --</option>
                  {subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name} ({sub.code})
                    </option>
                  ))}
                </select>
              </div>

              {/* Teacher Select (Shows all teachers with qualification) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Teaching Faculty <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    {teachers.length} faculty members
                  </span>
                </div>

                <select
                  value={allocateForm.teacher}
                  onChange={(e) => handleTeacherChangeInAllocate(e.target.value)}
                  required
                  className="custom-select w-full max-w-full rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/30 dark:bg-emerald-950/20 p-2.5 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 truncate"
                >
                  <option value="">-- Select Teaching Faculty --</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.full_name} — Qualification: {t.qualification || "Faculty Specialist"} (Emp ID: {t.employee_id})
                    </option>
                  ))}
                </select>

                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Select any qualified faculty member. If unassigned, the subject will automatically be assigned to the teacher upon allocation.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAllocateModalOpen(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !allocateForm.class_section || !allocateForm.subject || !allocateForm.teacher}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-500 disabled:opacity-50"
                >
                  {submitting ? "Allocating..." : "Confirm Allocation"}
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
