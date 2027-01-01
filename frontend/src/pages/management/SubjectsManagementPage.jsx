import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Users,
  School,
  Plus,
  Check,
  Trash2,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Layers,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { confirmWithToast } from "../../services/confirmToast";
import api from "../../services/api";
import Sidebar from "../../components/Sidebar";
import DashboardHeader from "../../components/DashboardHeader";
import StatCard from "../../components/StatCard";
import Modal from "../../components/Modal";
import { Card, Badge, EmptyState, LoadingSpinner, SearchInput } from "../../components/UIComponents";

export default function SubjectsManagementPage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("assign-faculty"); // 'assign-faculty' | 'class-allocations' | 'all-subjects'

  // Data states
  const [subjects, setSubjects] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [classSections, setClassSections] = useState([]);
  const [allocations, setAllocations] = useState([]);
  const [loading, setLoading] = useState(true);

  // Search & Filter states
  const [teacherSearch, setTeacherSearch] = useState("");
  const [selectedTeacherId, setSelectedTeacherId] = useState("");
  const [teacherSubjectIds, setTeacherSubjectIds] = useState([]);
  const [teacherClassIds, setTeacherClassIds] = useState([]);
  const [isSavingTeacherAssignments, setIsSavingTeacherAssignments] = useState(false);
  const [mobileSubjectSheetOpen, setMobileSubjectSheetOpen] = useState(false);

  // Subject creation form
  const [newSubject, setNewSubject] = useState({ name: "", code: "" });
  const [isCreatingSubject, setIsCreatingSubject] = useState(false);
  const [isCreateSubjectModalOpen, setIsCreateSubjectModalOpen] = useState(false);

  // Class allocation modal & form
  const [isAllocModalOpen, setIsAllocModalOpen] = useState(false);
  const [allocFilterClass, setAllocFilterClass] = useState("ALL");
  const [allocForm, setAllocForm] = useState({
    class_section: "",
    subject: "",
    teacher: "",
  });
  const [isAllocating, setIsAllocating] = useState(false);

  // Load all necessary management data
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [subjRes, teachRes, classRes, allocRes] = await Promise.allSettled([
        api.get("/management/subjects/"),
        api.get("/management/teachers/"),
        api.get("/management/class-sections/"),
        api.get("/management/teacher-class-subjects/"),
      ]);

      let loadedSubjects = [];
      let loadedTeachers = [];

      if (subjRes.status === "fulfilled") {
        loadedSubjects = Array.isArray(subjRes.value.data) ? subjRes.value.data : subjRes.value.data?.results || [];
        setSubjects(loadedSubjects);
      }

      if (teachRes.status === "fulfilled") {
        loadedTeachers = Array.isArray(teachRes.value.data) ? teachRes.value.data : teachRes.value.data?.results || [];
        setTeachers(loadedTeachers);

        // Select initial teacher if none selected
        if (loadedTeachers.length > 0 && !selectedTeacherId) {
          const first = loadedTeachers[0];
          setSelectedTeacherId(String(first.id));
          const subIds = first.assigned_subjects?.map((s) => s.id) || first.assigned_subject_ids || [];
          const clsIds = first.assigned_classes?.map((c) => c.id) || first.assigned_class_ids || [];
          setTeacherSubjectIds(subIds);
          setTeacherClassIds(clsIds);
        }
      }

      if (classRes.status === "fulfilled") {
        const cls = Array.isArray(classRes.value.data) ? classRes.value.data : classRes.value.data?.results || [];
        setClassSections(cls);
      }

      if (allocRes.status === "fulfilled") {
        const alc = Array.isArray(allocRes.value.data) ? allocRes.value.data : allocRes.value.data?.results || [];
        setAllocations(alc);
      }
    } catch (err) {
      toast.error("Failed to load subject & faculty data.");
    } finally {
      setLoading(false);
    }
  }, [selectedTeacherId]);

  useEffect(() => {
    loadData();
  }, []);

  // Filtered teachers for assignment list
  const filteredTeachers = useMemo(() => {
    if (!teacherSearch) return teachers;
    const q = teacherSearch.toLowerCase();
    return teachers.filter(
      (t) =>
        t.full_name?.toLowerCase().includes(q) ||
        t.username?.toLowerCase().includes(q) ||
        t.employee_id?.toLowerCase().includes(q)
    );
  }, [teachers, teacherSearch]);

  const selectedTeacher = useMemo(() => {
    return teachers.find((t) => String(t.id) === String(selectedTeacherId)) || teachers[0] || null;
  }, [teachers, selectedTeacherId]);

  // When teacher is selected from list
  const handleSelectTeacher = (teacher) => {
    setSelectedTeacherId(String(teacher.id));
    const subIds = teacher.assigned_subjects?.map((s) => s.id) || teacher.assigned_subject_ids || [];
    const clsIds = teacher.assigned_classes?.map((c) => c.id) || teacher.assigned_class_ids || [];
    setTeacherSubjectIds(subIds);
    setTeacherClassIds(clsIds);
    // On phone only (< 640px), immediately pop out the subject list sheet
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 639px)").matches) {
      setMobileSubjectSheetOpen(true);
    }
  };

  // Prevent background scrolling while the phone-only subject sheet is open
  useEffect(() => {
    if (!mobileSubjectSheetOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileSubjectSheetOpen]);

  const handleToggleSubject = (subjectId) => {
    setTeacherSubjectIds((prev) =>
      prev.includes(subjectId)
        ? prev.filter((id) => id !== subjectId)
        : [...prev, subjectId]
    );
  };

  const handleSelectAllSubjects = () => {
    setTeacherSubjectIds(subjects.map((s) => s.id));
  };

  const handleClearAllSubjects = () => {
    setTeacherSubjectIds([]);
  };

  const handleToggleClass = (classId) => {
    setTeacherClassIds((prev) =>
      prev.includes(classId)
        ? prev.filter((id) => id !== classId)
        : [...prev, classId]
    );
  };

  const handleSelectAllClasses = () => {
    setTeacherClassIds(classSections.map((c) => c.id));
  };

  const handleClearAllClasses = () => {
    setTeacherClassIds([]);
  };

  // Save assigned classes & subjects for selected teacher
  const handleSaveTeacherAssignments = async () => {
    if (!selectedTeacher) {
      toast.error("Please select a faculty member first.");
      return;
    }

    setIsSavingTeacherAssignments(true);
    try {
      await Promise.all([
        api.post(`/management/teachers/${selectedTeacher.id}/assign-subjects/`, {
          subject_ids: teacherSubjectIds,
        }),
        api.post(`/management/teachers/${selectedTeacher.id}/assign-classes/`, {
          class_ids: teacherClassIds,
        }),
      ]);

      const teacherName = selectedTeacher.full_name || selectedTeacher.username;
      toast.success(`Updated: ${teacherClassIds.length} classes & ${teacherSubjectIds.length} subjects assigned to ${teacherName}!`);

      // Refresh teachers in state
      const updatedTeachersRes = await api.get("/management/teachers/");
      const updated = Array.isArray(updatedTeachersRes.data)
        ? updatedTeachersRes.data
        : updatedTeachersRes.data?.results || [];
      setTeachers(updated);
      setMobileSubjectSheetOpen(false);
    } catch (err) {
      const msg = err.response?.data?.detail || "Could not save faculty assignments.";
      toast.error(msg);
    } finally {
      setIsSavingTeacherAssignments(false);
    }
  };

  // Create new curriculum subject
  const handleCreateSubject = async (e) => {
    e.preventDefault();
    if (!newSubject.name.trim() || !newSubject.code.trim()) {
      toast.error("Please provide both subject name and code.");
      return;
    }

    setIsCreatingSubject(true);
    try {
      const res = await api.post("/management/subjects/", {
        name: newSubject.name.trim(),
        code: newSubject.code.trim().toUpperCase(),
      });

      toast.success(`Subject "${res.data.name}" (${res.data.code}) created successfully!`);
      setNewSubject({ name: "", code: "" });
      setIsCreateSubjectModalOpen(false);

      // Refresh subjects
      const subjRes = await api.get("/management/subjects/");
      const loaded = Array.isArray(subjRes.data) ? subjRes.data : subjRes.data?.results || [];
      setSubjects(loaded);
    } catch (err) {
      const msg =
        err.response?.data?.name?.[0] ||
        err.response?.data?.code?.[0] ||
        err.response?.data?.detail ||
        "Failed to create subject.";
      toast.error(msg);
    } finally {
      setIsCreatingSubject(false);
    }
  };

  // Delete subject
  const handleDeleteSubject = (id, name) => {
    confirmWithToast(
      `Are you sure you want to delete the subject "${name}"?`,
      async () => {
        try {
          await api.delete(`/management/subjects/${id}/`);
          toast.success(`Subject "${name}" deleted.`);
          setSubjects((prev) => prev.filter((s) => s.id !== id));
        } catch (err) {
          toast.error(err.response?.data?.detail || "Could not delete subject.");
        }
      },
      {
        confirmText: "Delete Subject",
        description: "This curriculum subject will be permanently removed from the catalog.",
      }
    );
  };

  // Allocate Subject Teacher to Class Section
  const handleCreateAllocation = async (e) => {
    e.preventDefault();
    if (!allocForm.class_section || !allocForm.subject || !allocForm.teacher) {
      toast.error("Please select Class Section, Subject, and Teacher.");
      return;
    }

    setIsAllocating(true);
    try {
      const res = await api.post("/management/teacher-class-subjects/", {
        class_section: Number(allocForm.class_section),
        subject: Number(allocForm.subject),
        teacher: Number(allocForm.teacher),
      });

      toast.success("Subject teacher assigned to class section successfully!");
      setIsAllocModalOpen(false);
      setAllocForm({ class_section: "", subject: "", teacher: "" });

      // Refresh allocations & teachers
      const [allocRes, teachRes] = await Promise.all([
        api.get("/management/teacher-class-subjects/"),
        api.get("/management/teachers/"),
      ]);
      setAllocations(Array.isArray(allocRes.data) ? allocRes.data : allocRes.data?.results || []);
      setTeachers(Array.isArray(teachRes.data) ? teachRes.data : teachRes.data?.results || []);
    } catch (err) {
      const detail =
        err.response?.data?.subject?.[0] ||
        err.response?.data?.non_field_errors?.[0] ||
        err.response?.data?.detail ||
        "Allocation failed.";
      toast.error(detail);
    } finally {
      setIsAllocating(false);
    }
  };

  // Delete Allocation
  const handleDeleteAllocation = (id) => {
    confirmWithToast(
      "Remove this teacher allocation from the class section?",
      async () => {
        try {
          await api.delete(`/management/teacher-class-subjects/${id}/`);
          toast.success("Allocation removed successfully.");
          setAllocations((prev) => prev.filter((a) => a.id !== id));
        } catch (err) {
          toast.error("Failed to remove allocation.");
        }
      },
      {
        confirmText: "Remove Allocation",
        description: "The teacher will be unassigned from this class section.",
      }
    );
  };

  // Filtered allocations for tab 2
  const filteredAllocations = useMemo(() => {
    if (allocFilterClass === "ALL") return allocations;
    return allocations.filter((a) => String(a.class_section) === String(allocFilterClass));
  }, [allocations, allocFilterClass]);

  const totalAssignedTeachers = useMemo(() => {
    return teachers.filter((t) => (t.assigned_subjects?.length || t.assigned_subject_ids?.length || 0) > 0).length;
  }, [teachers]);

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      <Sidebar role="MANAGEMENT" isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 min-w-0 flex flex-col">
        <DashboardHeader
          title="Subject Management & Faculty Assignment"
          subtitle="Configure curriculum subjects, authorize teaching faculty, and allocate teachers to class sections."
          onOpenSidebar={() => setSidebarOpen(true)}
          actions={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsCreateSubjectModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-orange-500 transition-colors"
              >
                <Plus size={15} />
                <span>New Subject</span>
              </button>
              <button
                type="button"
                onClick={loadData}
                className="flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 transition-colors"
                title="Refresh"
              >
                <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
              </button>
            </div>
          }
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto w-full">
          {/* Key Metrics */}
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              title="Curriculum Subjects"
              value={subjects.length}
              subtitle="Registered in curriculum"
              icon={BookOpen}
              colorScheme="orange"
            />
            <StatCard
              title="Certified Faculty"
              value={`${totalAssignedTeachers} / ${teachers.length}`}
              subtitle="Faculty with assigned subjects"
              icon={Users}
              colorScheme="emerald"
            />
            <StatCard
              title="Class Allocations"
              value={allocations.length}
              subtitle="Subject-class pairings"
              icon={School}
              colorScheme="emerald"
            />
          </div>

          {/* Tab Navigation */}
          <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
            <button
              type="button"
              onClick={() => setActiveTab("assign-faculty")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === "assign-faculty"
                  ? "bg-orange-600 text-white shadow-xs"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-300"
              }`}
            >
              <Users size={15} />
              <span>1. Assign Subjects to Faculty</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("class-allocations")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === "class-allocations"
                  ? "bg-orange-600 text-white shadow-xs"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-300"
              }`}
            >
              <School size={15} />
              <span>2. Class Section Allocations</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("all-subjects")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === "all-subjects"
                  ? "bg-orange-600 text-white shadow-xs"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-300"
              }`}
            >
              <BookOpen size={15} />
              <span>3. All Subjects & Curriculum</span>
            </button>
          </div>

          {loading ? (
            <LoadingSpinner text="Loading curriculum and faculty data..." />
          ) : (
            <>
              {/* TAB 1: ASSIGN SUBJECTS TO FACULTY */}
              {activeTab === "assign-faculty" && (
                <div className="space-y-6">
                  {/* Governance Notice Banner */}
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                    <div className="flex items-start gap-3">
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-xs">
                        <ShieldCheck size={18} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="text-xs font-bold text-emerald-950 dark:text-emerald-200">
                          Institutional Subject Assignment Rule
                        </h4>
                        <p className="mt-0.5 text-xs text-emerald-800/80 dark:text-emerald-300">
                          Management authorizes faculty members for specific subjects. Once assigned, teachers can be
                          scheduled to teach those subjects across any standard and section.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-6 lg:grid-cols-12">
                    {/* Faculty Selection Column */}
                    <div className="lg:col-span-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          Select Faculty Member ({filteredTeachers.length})
                        </h3>
                      </div>

                      <SearchInput
                        value={teacherSearch}
                        onChange={(e) => setTeacherSearch(e.target.value)}
                        placeholder="Search faculty by name or ID..."
                      />

                      <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
                        {filteredTeachers.map((teacher) => {
                          const isSelected = String(teacher.id) === String(selectedTeacherId);
                          const assignedCount = teacher.assigned_subjects?.length || teacher.assigned_subject_ids?.length || 0;

                          return (
                            <button
                              key={teacher.id}
                              type="button"
                              onClick={() => handleSelectTeacher(teacher)}
                              className={`w-full text-left rounded-xl p-3.5 border transition-all flex items-center justify-between ${
                                isSelected
                                  ? "border-orange-500 bg-orange-50/60 dark:bg-orange-950/30 dark:border-orange-500/80 shadow-xs"
                                  : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div
                                  className={`flex size-10 shrink-0 items-center justify-center rounded-xl font-bold text-xs ${
                                    isSelected
                                      ? "bg-orange-600 text-white"
                                      : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                  }`}
                                >
                                  {(teacher.full_name || teacher.username).charAt(0).toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                    {teacher.full_name || teacher.username}
                                  </p>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {teacher.employee_id || "No ID"} • {teacher.qualification || "Faculty"}
                                  </p>
                                </div>
                              </div>

                              <div className="text-right shrink-0 flex flex-col items-end gap-1">
                                <span
                                  className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                    (teacher.assigned_classes?.length || teacher.assigned_class_ids?.length || 0) > 0
                                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                      : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                                  }`}
                                >
                                  {teacher.assigned_classes?.length || teacher.assigned_class_ids?.length || 0} classes
                                </span>
                                <span
                                  className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                    assignedCount > 0
                                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                      : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                                  }`}
                                >
                                  {assignedCount} subjects
                                </span>
                              </div>
                            </button>
                          );
                        })}

                        {filteredTeachers.length === 0 && (
                          <EmptyState
                            title="No faculty found"
                            description="No teachers match your search filter."
                          />
                        )}
                      </div>
                    </div>

                    {/* Faculty Assignment Panel (Classes & Subjects) — hidden on phone; phones use pop-out sheet */}
                    <div className="hidden sm:block lg:col-span-7">
                      {selectedTeacher ? (
                        <div className="space-y-6">
                          {/* Header Bar */}
                          <Card>
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                              <div>
                                <div className="flex items-center gap-2">
                                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                    Teaching Authorization: {selectedTeacher.full_name || selectedTeacher.username}
                                  </h3>
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                  Teachers can teach any of their assigned subjects in any class to which they are assigned.
                                </p>
                              </div>

                              <button
                                type="button"
                                onClick={handleSaveTeacherAssignments}
                                disabled={isSavingTeacherAssignments}
                                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-emerald-600 text-white shadow-md shadow-emerald-600/25 hover:bg-emerald-500 transition-colors disabled:opacity-50 cursor-pointer self-start sm:self-auto"
                              >
                                <CheckCircle2 size={16} />
                                <span>{isSavingTeacherAssignments ? "Saving..." : "Save All Assignments"}</span>
                              </button>
                            </div>

                            {/* Section 1: Assigned Classes */}
                            <div className="mt-5 space-y-3">
                              <div className="flex flex-col xs:flex-row xs:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                                <div className="flex items-center gap-2">
                                  <School size={16} className="text-emerald-600 dark:text-emerald-400" />
                                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                                    Assigned Class Sections
                                  </h4>
                                  <Badge variant="emerald">{teacherClassIds.length} Classes</Badge>
                                </div>

                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={handleSelectAllClasses}
                                    className="px-2 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                                  >
                                    All Classes
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleClearAllClasses}
                                    className="px-2 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                                  >
                                    Clear
                                  </button>
                                </div>
                              </div>

                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                Select all class sections in which {selectedTeacher.full_name || selectedTeacher.username} is authorized to teach:
                              </p>

                              <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-3 max-h-60 overflow-y-auto pr-1">
                                {classSections.map((cs) => {
                                  const isChecked = teacherClassIds.includes(cs.id);
                                  const isHomeroom = cs.class_teacher === selectedTeacher.id;

                                  return (
                                    <button
                                      key={cs.id}
                                      type="button"
                                      onClick={() => handleToggleClass(cs.id)}
                                      className={`flex items-center justify-between p-3 rounded-xl border text-left transition-all ${
                                        isChecked
                                          ? "border-emerald-500 bg-emerald-50/50 dark:border-emerald-500/80 dark:bg-emerald-950/30 text-emerald-950 dark:text-emerald-100 shadow-xs"
                                          : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-slate-700 text-slate-700 dark:text-slate-300"
                                      }`}
                                    >
                                      <div className="min-w-0 pr-2">
                                        <p className="text-xs font-bold truncate">
                                          {cs.standard} - {cs.section}
                                        </p>
                                        <p className="text-[10px] text-slate-400">
                                          {isHomeroom ? "Homeroom Class Teacher" : "Teaching Assignment"}
                                        </p>
                                      </div>

                                      <div
                                        className={`flex size-5 shrink-0 items-center justify-center rounded-md text-xs font-bold transition-colors ${
                                          isChecked
                                            ? "bg-emerald-600 text-white"
                                            : "border border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-800"
                                        }`}
                                      >
                                        {isChecked && <Check size={12} />}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>

                              {classSections.length === 0 && (
                                <p className="text-xs text-slate-500 p-3 text-center border border-dashed rounded-xl">
                                  No class sections available. Create class sections first.
                                </p>
                              )}
                            </div>

                            {/* Section 2: Assigned Subjects */}
                            <div className="mt-7 pt-5 border-t border-slate-100 dark:border-slate-800 space-y-3">
                              <div className="flex flex-col xs:flex-row xs:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                                <div className="flex items-center gap-2">
                                  <BookOpen size={16} className="text-emerald-600 dark:text-emerald-400" />
                                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                                    Assigned Curriculum Subjects
                                  </h4>
                                  <Badge variant="emerald">{teacherSubjectIds.length} Subjects</Badge>
                                </div>

                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={handleSelectAllSubjects}
                                    className="px-2 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                                  >
                                    All Subjects
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleClearAllSubjects}
                                    className="px-2 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                                  >
                                    Clear
                                  </button>
                                </div>
                              </div>

                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                Select which curriculum subjects this teacher will instruct in their assigned classes:
                              </p>

                              <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-3 max-h-60 overflow-y-auto pr-1">
                                {subjects.map((subj) => {
                                  const isChecked = teacherSubjectIds.includes(subj.id);

                                  return (
                                    <button
                                      key={subj.id}
                                      type="button"
                                      onClick={() => handleToggleSubject(subj.id)}
                                      className={`flex items-center justify-between p-3 rounded-xl border text-left transition-all ${
                                        isChecked
                                          ? "border-emerald-500 bg-emerald-50/50 dark:border-emerald-500/80 dark:bg-emerald-950/30 text-emerald-950 dark:text-emerald-100 shadow-xs"
                                          : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-slate-700 text-slate-700 dark:text-slate-300"
                                      }`}
                                    >
                                      <div className="min-w-0 pr-2">
                                        <p className="text-xs font-bold truncate">{subj.name}</p>
                                        <p className="text-[10px] font-mono text-slate-400 dark:text-slate-400">
                                          {subj.code}
                                        </p>
                                      </div>

                                      <div
                                        className={`flex size-5 shrink-0 items-center justify-center rounded-md text-xs font-bold transition-colors ${
                                          isChecked
                                            ? "bg-emerald-600 text-white"
                                            : "border border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-800"
                                        }`}
                                      >
                                        {isChecked && <Check size={12} />}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>

                              {subjects.length === 0 && (
                                <EmptyState
                                  title="No subjects registered"
                                  description="Create subjects first before assigning them to faculty."
                                />
                              )}
                            </div>

                            {/* Bottom Save Action */}
                            <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                              <button
                                type="button"
                                onClick={handleSaveTeacherAssignments}
                                disabled={isSavingTeacherAssignments}
                                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold rounded-xl bg-emerald-600 text-white shadow-md shadow-emerald-600/25 hover:bg-emerald-500 transition-colors disabled:opacity-50 cursor-pointer"
                              >
                                <CheckCircle2 size={16} />
                                <span>{isSavingTeacherAssignments ? "Saving Changes..." : "Save All Faculty Assignments"}</span>
                              </button>
                            </div>
                          </Card>
                        </div>
                      ) : (
                        <Card>
                          <EmptyState
                            title="No faculty member selected"
                            description="Select a faculty member from the left panel to manage their assigned subjects."
                          />
                        </Card>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: CLASS SECTION ALLOCATIONS */}
              {activeTab === "class-allocations" && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Filter by Class:
                      </label>
                      <select
                        value={allocFilterClass}
                        onChange={(e) => setAllocFilterClass(e.target.value)}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <option value="ALL">All Classes ({classSections.length})</option>
                        {classSections.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.standard} - {c.section}
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsAllocModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-500 transition-colors"
                    >
                      <Plus size={15} />
                      <span>Allocate Subject Teacher to Class</span>
                    </button>
                  </div>

                  <Card noPadding>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-bold uppercase tracking-wider">
                          <tr>
                            <th className="px-5 py-3.5">Class Section</th>
                            <th className="px-5 py-3.5">Subject</th>
                            <th className="px-5 py-3.5">Assigned Teacher</th>
                            <th className="px-5 py-3.5 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                          {filteredAllocations.map((alloc) => (
                            <tr
                              key={alloc.id}
                              className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                            >
                              <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white">
                                {alloc.class_section_name || `Class #${alloc.class_section}`}
                              </td>
                              <td className="px-5 py-3.5">
                                <span className="font-semibold text-slate-800 dark:text-slate-200">
                                  {alloc.subject_name || `Subject #${alloc.subject}`}
                                </span>
                              </td>
                              <td className="px-5 py-3.5">
                                <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-bold">
                                  {alloc.teacher_name || `Teacher #${alloc.teacher}`}
                                </span>
                              </td>
                              <td className="px-5 py-3.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAllocation(alloc.id)}
                                  className="p-1.5 text-rose-500 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 rounded-lg transition-colors"
                                  title="Remove allocation"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </td>
                            </tr>
                          ))}

                          {filteredAllocations.length === 0 && (
                            <tr>
                              <td colSpan={4} className="p-8 text-center text-slate-500 dark:text-slate-400">
                                No subject teacher allocations found. Click "Allocate Subject Teacher to Class" to assign teachers.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                </div>
              )}

              {/* TAB 3: ALL SUBJECTS & CURRICULUM */}
              {activeTab === "all-subjects" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Curriculum Subjects ({subjects.length})
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Official academic courses taught at Drishya SMS.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsCreateSubjectModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-orange-500 transition-colors"
                    >
                      <Plus size={15} />
                      <span>Create New Subject</span>
                    </button>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                    {subjects.map((sub) => {
                      // Count faculty teaching this subject
                      const facultyCount = teachers.filter((t) =>
                        t.assigned_subjects?.some((s) => s.id === sub.id) ||
                        t.assigned_subject_ids?.includes(sub.id)
                      ).length;

                      // Count allocations
                      const allocCount = allocations.filter((a) => a.subject === sub.id).length;

                      return (
                        <Card key={sub.id} className="relative group">
                          <div className="flex items-start justify-between">
                            <div>
                              <span className="font-mono text-[10px] font-bold text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/60 px-2 py-0.5 rounded-md">
                                {sub.code}
                              </span>
                              <h4 className="mt-2 text-sm font-bold text-slate-900 dark:text-white truncate">
                                {sub.name}
                              </h4>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleDeleteSubject(sub.id, sub.name)}
                              className="text-slate-400 hover:text-rose-600 p-1 rounded-md transition-colors"
                              title="Delete Subject"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>

                          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <div>
                              <span className="block font-bold text-slate-800 dark:text-slate-200">
                                {facultyCount}
                              </span>
                              <span>Certified Faculty</span>
                            </div>
                            <div>
                              <span className="block font-bold text-slate-800 dark:text-slate-200">
                                {allocCount}
                              </span>
                              <span>Class Sections</span>
                            </div>
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* MODAL 1: CREATE SUBJECT */}
      <Modal
        isOpen={isCreateSubjectModalOpen}
        onClose={() => setIsCreateSubjectModalOpen(false)}
        title="Create New Curriculum Subject"
        subtitle="Add a subject to the institutional curriculum catalog"
      >
        <form onSubmit={handleCreateSubject} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Subject Name *
            </label>
            <input
              type="text"
              required
              value={newSubject.name}
              onChange={(e) => setNewSubject({ ...newSubject, name: e.target.value })}
              placeholder="e.g. Mathematics, Physics, English Literature"
              className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Subject Code *
            </label>
            <input
              type="text"
              required
              value={newSubject.code}
              onChange={(e) => setNewSubject({ ...newSubject, code: e.target.value })}
              placeholder="e.g. MATH101, PHY201, ENG01"
              className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-mono uppercase text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsCreateSubjectModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isCreatingSubject}
              className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-orange-500 disabled:opacity-50"
            >
              <Plus size={14} />
              <span>{isCreatingSubject ? "Creating..." : "Create Subject"}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL 2: ALLOCATE TEACHER TO CLASS SECTION */}
      <Modal
        isOpen={isAllocModalOpen}
        onClose={() => setIsAllocModalOpen(false)}
        title="Allocate Subject Teacher to Class Section"
        subtitle="Pair an authorized teacher with a subject for a specific grade & section"
      >
        <form onSubmit={handleCreateAllocation} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Select Class Section *
            </label>
            <select
              required
              value={allocForm.class_section}
              onChange={(e) => setAllocForm({ ...allocForm, class_section: e.target.value })}
              className="custom-select w-full max-w-full rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/30 dark:bg-emerald-950/20 p-2.5 text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 truncate"
            >
              <option value="">-- Choose Class Section --</option>
              {classSections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.standard} - {c.section}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Select Subject *
            </label>
            <select
              required
              value={allocForm.subject}
              onChange={(e) => setAllocForm({ ...allocForm, subject: e.target.value })}
              className="custom-select w-full max-w-full rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/30 dark:bg-emerald-950/20 p-2.5 text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 truncate"
            >
              <option value="">-- Choose Subject --</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Select Faculty Member *
            </label>
            <select
              required
              value={allocForm.teacher}
              onChange={(e) => setAllocForm({ ...allocForm, teacher: e.target.value })}
              className="custom-select w-full max-w-full rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/30 dark:bg-emerald-950/20 p-2.5 text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 truncate"
            >
              <option value="">-- Choose Faculty Member --</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.full_name || t.username} — Qualification: {t.qualification || "Faculty Specialist"} (Emp ID: {t.employee_id || "No ID"})
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Note: If this teacher has not yet been assigned this subject, saving will automatically certify them!
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsAllocModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isAllocating}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-500 disabled:opacity-50"
            >
              <Check size={14} />
              <span>{isAllocating ? "Allocating..." : "Confirm Allocation"}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* PHONE-ONLY POP-OUT SHEET: ASSIGN SUBJECTS TO SELECTED TEACHER */}
      {mobileSubjectSheetOpen && selectedTeacher && (
        <div className="sm:hidden fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 backdrop-blur-xs">
          <button
            type="button"
            aria-label="Close subject list"
            onClick={() => setMobileSubjectSheetOpen(false)}
            className="absolute inset-0 cursor-default"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Assign subjects to ${selectedTeacher.full_name || selectedTeacher.username}`}
            className="relative z-10 flex w-full max-h-[88dvh] flex-col rounded-t-3xl border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl dropdown-slow-reveal-up"
          >
            {/* Sheet Drag Handle + Header */}
            <div className="px-5 pt-3 pb-3.5 border-b border-slate-100 dark:border-slate-800 shrink-0">
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                    {selectedTeacher.full_name || selectedTeacher.username}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Select subjects to assign ({teacherSubjectIds.length} selected)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileSubjectSheetOpen(false)}
                  aria-label="Close"
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white shrink-0"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Scrollable Subjects (first) + Classes */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-5">
              {/* Subjects List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <BookOpen size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      Curriculum Subjects
                    </h4>
                    <Badge variant="emerald">{teacherSubjectIds.length}</Badge>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleSelectAllSubjects}
                      className="px-2 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={handleClearAllSubjects}
                      className="px-2 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2">
                  {subjects.map((subj) => {
                    const isChecked = teacherSubjectIds.includes(subj.id);
                    return (
                      <button
                        key={subj.id}
                        type="button"
                        onClick={() => handleToggleSubject(subj.id)}
                        className={`touch-manipulation flex items-center justify-between p-3 rounded-xl border text-left transition-all ${
                          isChecked
                            ? "border-emerald-500 bg-emerald-50/70 dark:border-emerald-500/80 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100 shadow-xs"
                            : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <p className="text-xs font-bold truncate">{subj.name}</p>
                          <p className="text-[10px] font-mono text-slate-400">{subj.code}</p>
                        </div>
                        <div
                          className={`flex size-5 shrink-0 items-center justify-center rounded-md text-xs font-bold ${
                            isChecked
                              ? "bg-emerald-600 text-white"
                              : "border border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-800"
                          }`}
                        >
                          {isChecked && <Check size={12} />}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {subjects.length === 0 && (
                  <EmptyState
                    title="No subjects registered"
                    description="Create subjects first before assigning them to faculty."
                  />
                )}
              </div>

              {/* Assigned Class Sections */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <School size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      Class Sections
                    </h4>
                    <Badge variant="emerald">{teacherClassIds.length}</Badge>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleSelectAllClasses}
                      className="px-2 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={handleClearAllClasses}
                      className="px-2 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2">
                  {classSections.map((cs) => {
                    const isChecked = teacherClassIds.includes(cs.id);
                    const isHomeroom = cs.class_teacher === selectedTeacher.id;
                    return (
                      <button
                        key={cs.id}
                        type="button"
                        onClick={() => handleToggleClass(cs.id)}
                        className={`touch-manipulation flex items-center justify-between p-3 rounded-xl border text-left transition-all ${
                          isChecked
                            ? "border-emerald-500 bg-emerald-50/70 dark:border-emerald-500/80 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100 shadow-xs"
                            : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <p className="text-xs font-bold truncate">
                            {cs.standard} - {cs.section}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {isHomeroom ? "Homeroom Class Teacher" : "Teaching Assignment"}
                          </p>
                        </div>
                        <div
                          className={`flex size-5 shrink-0 items-center justify-center rounded-md text-xs font-bold ${
                            isChecked
                              ? "bg-emerald-600 text-white"
                              : "border border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-800"
                          }`}
                        >
                          {isChecked && <Check size={12} />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Sticky Bottom Save Footer */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setMobileSubjectSheetOpen(false)}
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveTeacherAssignments}
                disabled={isSavingTeacherAssignments}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-600/25 hover:bg-emerald-500 disabled:opacity-50"
              >
                <CheckCircle2 size={15} />
                <span>{isSavingTeacherAssignments ? "Saving..." : "Save Assignments"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
