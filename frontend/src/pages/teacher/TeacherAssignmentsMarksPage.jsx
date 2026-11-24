import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ClipboardList,
  Award,
  Plus,
  Trash2,
  Check,
  Calendar,
  Users,
  BookOpen,
  School,
  Clock,
  FileText,
  Download,
  AlertCircle,
  RefreshCw,
  Search,
  CheckCircle2,
  Edit3,
} from "lucide-react";
import { toast } from "sonner";
import { confirmWithToast } from "../../services/confirmToast";
import api from "../../services/api";
import Sidebar from "../../components/Sidebar";
import DashboardHeader from "../../components/DashboardHeader";
import StatCard from "../../components/StatCard";
import Modal from "../../components/Modal";
import ResponsiveTabs from "../../components/ResponsiveTabs";
import { Card, Badge, EmptyState, LoadingSpinner, SearchInput } from "../../components/UIComponents";

export default function TeacherAssignmentsMarksPage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("assignments"); // 'assignments' | 'marks'

  // Data states
  const [assignments, setAssignments] = useState([]);
  const [mySubjects, setMySubjects] = useState([]);
  const [myClasses, setMyClasses] = useState([]);
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(true);

  // Assignment Modal
  const [isCreateAssignModalOpen, setIsCreateAssignModalOpen] = useState(false);
  const [assignForm, setAssignForm] = useState({
    title: "",
    description: "",
    subject: "",
    class_section: "",
    due_date: "",
  });
  const [isSubmittingAssign, setIsSubmittingAssign] = useState(false);

  // Submissions Viewer Modal
  const [viewingSubmissionsAssign, setViewingSubmissionsAssign] = useState(null);
  const [submissionsList, setSubmissionsList] = useState([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);

  // Marks / Test states
  const [isCreateTestModalOpen, setIsCreateTestModalOpen] = useState(false);
  const [testForm, setTestForm] = useState({
    name: "",
    class_section: "",
    subject: "",
    total_marks: 100,
    test_date: new Date().toISOString().split("T")[0],
  });
  const [isCreatingTest, setIsCreatingTest] = useState(false);

  // Grading Grid State
  const [selectedTestId, setSelectedTestId] = useState("");
  const [studentsForGrading, setStudentsForGrading] = useState([]);
  const [marksEntries, setMarksEntries] = useState({}); // { studentId: { marks_obtained: "", remarks: "" } }
  const [isSavingMarks, setIsSavingMarks] = useState(false);
  const [marksFilterSearch, setMarksFilterSearch] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [assignRes, subjRes, classRes, testsRes] = await Promise.allSettled([
        api.get("/teacher/assignments/"),
        api.get("/teacher/my-subjects/"),
        api.get("/teacher/classes/"),
        api.get("/teacher/tests/"),
      ]);

      if (assignRes.status === "fulfilled") {
        const loaded = assignRes.value.data?.assignments || (Array.isArray(assignRes.value.data) ? assignRes.value.data : []);
        setAssignments(loaded);
      }

      let loadedSubjects = [];
      if (subjRes.status === "fulfilled") {
        loadedSubjects = Array.isArray(subjRes.value.data) ? subjRes.value.data : [];
        setMySubjects(loadedSubjects);
      }

      let loadedClasses = [];
      if (classRes.status === "fulfilled") {
        loadedClasses = Array.isArray(classRes.value.data) ? classRes.value.data : [];
        setMyClasses(loadedClasses);
      }

      if (testsRes.status === "fulfilled") {
        const loadedTests = Array.isArray(testsRes.value.data) ? testsRes.value.data : [];
        setTests(loadedTests);
        if (loadedTests.length > 0 && !selectedTestId) {
          setSelectedTestId(String(loadedTests[0].id));
        }
      }

      // Pre-fill forms if available
      if (loadedSubjects.length > 0) {
        setAssignForm((prev) => ({ ...prev, subject: prev.subject || String(loadedSubjects[0].id) }));
        setTestForm((prev) => ({ ...prev, subject: prev.subject || String(loadedSubjects[0].id) }));
      }
      if (loadedClasses.length > 0) {
        setAssignForm((prev) => ({ ...prev, class_section: prev.class_section || String(loadedClasses[0].id) }));
        setTestForm((prev) => ({ ...prev, class_section: prev.class_section || String(loadedClasses[0].id) }));
      }
    } catch (err) {
      toast.error("Failed to load teacher workspace data.");
    } finally {
      setLoading(false);
    }
  }, [selectedTestId]);

  useEffect(() => {
    loadData();
  }, []);

  // When selected test changes, fetch students and marks for this test
  const loadGradingStudents = useCallback(async () => {
    if (!selectedTestId) return;
    const testObj = tests.find((t) => String(t.id) === String(selectedTestId));
    if (!testObj) return;

    try {
      const res = await api.get(`/teacher/marks/?test_id=${selectedTestId}&class_section=${testObj.class_section_id}`);
      const results = res.data?.results || [];
      setStudentsForGrading(results);

      // Pre-populate marks entries
      const initialMap = {};
      results.forEach((s) => {
        const existingMark = s.marks?.find((m) => String(m.test_id) === String(selectedTestId));
        initialMap[s.student_id] = {
          marks_obtained: existingMark?.marks_obtained ?? "",
          remarks: existingMark?.remarks ?? "",
        };
      });
      setMarksEntries(initialMap);
    } catch (err) {
      toast.error("Could not load student list for test.");
    }
  }, [selectedTestId, tests]);

  useEffect(() => {
    if (selectedTestId) {
      loadGradingStudents();
    }
  }, [selectedTestId, loadGradingStudents]);

  // Create Assignment
  const handleCreateAssignment = async (e) => {
    e.preventDefault();
    if (!assignForm.title.trim() || !assignForm.due_date || !assignForm.subject) {
      toast.error("Please fill in title, subject, and due date.");
      return;
    }

    setIsSubmittingAssign(true);
    try {
      const payload = {
        title: assignForm.title.trim(),
        description: assignForm.description.trim(),
        subject: Number(assignForm.subject),
        due_date: assignForm.due_date,
      };
      if (assignForm.class_section) {
        payload.class_section = Number(assignForm.class_section);
      }

      const res = await api.post("/teacher/assignments/create/", payload);
      toast.success(res.data?.message || "Assignment published successfully!");
      setIsCreateAssignModalOpen(false);
      setAssignForm((prev) => ({
        ...prev,
        title: "",
        description: "",
        due_date: "",
      }));

      // Reload assignments
      const refreshRes = await api.get("/teacher/assignments/");
      setAssignments(refreshRes.data?.assignments || []);
    } catch (err) {
      const msg = err.response?.data?.detail || err.response?.data?.non_field_errors?.[0] || "Failed to publish assignment.";
      toast.error(msg);
    } finally {
      setIsSubmittingAssign(false);
    }
  };

  // Delete Assignment
  const handleDeleteAssignment = (id, title) => {
    confirmWithToast(
      `Are you sure you want to delete assignment "${title}"?`,
      async () => {
        try {
          await api.delete(`/teacher/assignments/${id}/`);
          toast.success("Assignment deleted.");
          setAssignments((prev) => prev.filter((a) => a.id !== id));
        } catch (err) {
          toast.error("Could not delete assignment.");
        }
      },
      {
        confirmText: "Delete Assignment",
        description: "This assignment and all its student submissions will be permanently deleted.",
      }
    );
  };

  // View Submissions for an Assignment
  const handleViewSubmissions = async (assignment) => {
    setViewingSubmissionsAssign(assignment);
    setLoadingSubmissions(true);
    try {
      const res = await api.get(`/teacher/assignments/${assignment.id}/submissions/`);
      setSubmissionsList(res.data?.submissions || []);
    } catch (err) {
      toast.error("Could not load submissions.");
      setSubmissionsList([]);
    } finally {
      setLoadingSubmissions(false);
    }
  };

  // Grade an Assignment Submission
  const handleGradeSubmission = async (subId, marksVal, remarksVal) => {
    if (!viewingSubmissionsAssign) return;
    if (marksVal === "" || marksVal === null || marksVal === undefined) {
      toast.error("Please enter marks.");
      return;
    }
    try {
      await api.post(`/teacher/assignments/${viewingSubmissionsAssign.id}/submissions/`, {
        submission_id: subId,
        marks_obtained: Number(marksVal),
        remarks: remarksVal || "",
      });
      toast.success("Assignment marks saved successfully!");
      setSubmissionsList((prev) =>
        prev.map((s) =>
          s.id === subId ? { ...s, marks_obtained: String(marksVal), remarks: remarksVal } : s
        )
      );
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to save assignment marks.");
    }
  };

  // Create Test
  const handleCreateTest = async (e) => {
    e.preventDefault();
    if (!testForm.name.trim() || !testForm.class_section || !testForm.subject) {
      toast.error("Please provide test name, class section, and subject.");
      return;
    }

    setIsCreatingTest(true);
    try {
      const res = await api.post("/teacher/tests/", {
        name: testForm.name.trim(),
        class_section: Number(testForm.class_section),
        subject: Number(testForm.subject),
        total_marks: Number(testForm.total_marks),
        test_date: testForm.test_date,
      });

      toast.success(`Test "${res.data.name}" created successfully!`);
      setIsCreateTestModalOpen(false);

      // Reload tests
      const testsRes = await api.get("/teacher/tests/");
      const loaded = Array.isArray(testsRes.data) ? testsRes.data : [];
      setTests(loaded);
      if (res.data?.test_id) {
        setSelectedTestId(String(res.data.test_id));
      }
    } catch (err) {
      toast.error(err.response?.data?.detail || "Could not create test.");
    } finally {
      setIsCreatingTest(false);
    }
  };

  // Handle Mark input change
  const handleMarkChange = (studentId, field, val) => {
    setMarksEntries((prev) => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        [field]: val,
      },
    }));
  };

  // Save All Marks for Test
  const handleSaveAllMarks = async () => {
    if (!selectedTestId) return;
    const testObj = tests.find((t) => String(t.id) === String(selectedTestId));
    if (!testObj) return;

    setIsSavingMarks(true);
    try {
      const marksPayload = Object.entries(marksEntries)
        .filter(([, data]) => data.marks_obtained !== "" && data.marks_obtained !== null)
        .map(([studentId, data]) => ({
          student_id: Number(studentId),
          marks_obtained: Number(data.marks_obtained),
          remarks: data.remarks || "",
        }));

      if (marksPayload.length === 0) {
        toast.error("No marks entered yet to save.");
        setIsSavingMarks(false);
        return;
      }

      const res = await api.post("/teacher/testmarks/create/", {
        test: Number(selectedTestId),
        marks: marksPayload,
      });

      toast.success(res.data?.message || `Saved marks for ${marksPayload.length} students!`);
      loadGradingStudents();
    } catch (err) {
      toast.error("Failed to save student marks.");
    } finally {
      setIsSavingMarks(false);
    }
  };

  const selectedTestObj = useMemo(() => {
    return tests.find((t) => String(t.id) === String(selectedTestId)) || null;
  }, [tests, selectedTestId]);

  const filteredGradingStudents = useMemo(() => {
    if (!marksFilterSearch) return studentsForGrading;
    const q = marksFilterSearch.toLowerCase();
    return studentsForGrading.filter(
      (s) =>
        s.student_name?.toLowerCase().includes(q) ||
        s.admission_number?.toLowerCase().includes(q)
    );
  }, [studentsForGrading, marksFilterSearch]);

  // Overall test grading statistics
  const testStats = useMemo(() => {
    if (!selectedTestObj) return { gradedCount: 0, avgMarks: 0, passCount: 0 };
    const graded = Object.values(marksEntries).filter(
      (m) => m.marks_obtained !== "" && !isNaN(Number(m.marks_obtained))
    );
    const sum = graded.reduce((acc, curr) => acc + Number(curr.marks_obtained), 0);
    const avg = graded.length > 0 ? (sum / graded.length).toFixed(1) : 0;
    const passing = graded.filter((m) => Number(m.marks_obtained) >= selectedTestObj.total_marks * 0.4).length;

    return {
      gradedCount: graded.length,
      avgMarks: avg,
      passCount: passing,
    };
  }, [marksEntries, selectedTestObj]);

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      <Sidebar role="TEACHER" isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 min-w-0 flex flex-col">
        <DashboardHeader
          title="Assignments & Student Grading"
          subtitle="Publish assignments, inspect student file submissions, conduct classroom tests, and record marks."
          onOpenSidebar={() => setSidebarOpen(true)}
          actions={
            <div className="flex items-center gap-2">
              {activeTab === "assignments" ? (
                <button
                  type="button"
                  onClick={() => setIsCreateAssignModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 sm:px-3.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-500 shadow-emerald-600/25 transition-colors cursor-pointer"
                >
                  <Plus size={15} />
                  <span className="hidden xs:inline">Give Assignment</span>
                  <span className="xs:hidden">New</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsCreateTestModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 sm:px-3.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-500 shadow-emerald-600/25 transition-colors cursor-pointer"
                >
                  <Plus size={15} />
                  <span className="hidden xs:inline">Create Test</span>
                  <span className="xs:hidden">New</span>
                </button>
              )}
              <button
                type="button"
                onClick={loadData}
                className="flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 transition-colors shrink-0 cursor-pointer"
                title="Refresh"
              >
                <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
              </button>
            </div>
          }
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto w-full">
          {/* Summary Stat Cards */}
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              title="Assignments Given"
              value={assignments.length}
              subtitle="Active homework & projects"
              icon={ClipboardList}
              colorScheme="emerald"
            />
            <StatCard
              title="Classroom Tests"
              value={tests.length}
              subtitle="Conducted assessments"
              icon={Award}
              colorScheme="violet"
            />
            <StatCard
              title="My Assigned Subjects"
              value={mySubjects.length}
              subtitle="Curriculum subjects authorized"
              icon={BookOpen}
              colorScheme="emerald"
            />
          </div>

          {/* Navigation Tabs */}
          <ResponsiveTabs
            tabs={[
              { id: "assignments", label: "1. Assignments & Submissions", icon: ClipboardList, count: assignments.length },
              { id: "marks", label: "2. Give Marks & Evaluation", icon: Award, count: tests.length },
            ]}
            activeTab={activeTab}
            onChangeTab={setActiveTab}
            variant="emerald"
            className="border-b border-slate-200 dark:border-slate-800"
          />

          {loading ? (
            <LoadingSpinner text="Loading assignments and tests..." />
          ) : (
            <>
              {/* TAB 1: ASSIGNMENTS GIVEN & SUBMISSIONS */}
              {activeTab === "assignments" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Assignments Given to Classes
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Students in designated class sections can view and upload their work.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsCreateAssignModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-500 shadow-emerald-600/25"
                    >
                      <Plus size={14} />
                      <span>Give Assignment</span>
                    </button>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {assignments.map((item) => {
                      const due = new Date(item.due_date);
                      const isPast = due < new Date();

                      return (
                        <Card key={item.id} className="flex flex-col justify-between">
                          <div>
                            <div className="flex items-start justify-between gap-2 mb-2">
                              <Badge variant="emerald">
                                {item.subject_name || "Subject"}
                              </Badge>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                  isPast
                                    ? "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                                    : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                                }`}
                              >
                                {isPast ? "Closed" : "Active"}
                              </span>
                            </div>

                            <h4 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-1">
                              {item.title}
                            </h4>

                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                              {item.description || "No description provided."}
                            </p>

                            <div className="mt-3 space-y-1.5 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-3">
                              <div className="flex items-center justify-between">
                                <span className="flex items-center gap-1">
                                  <School size={13} className="text-slate-400" />
                                  Class:
                                </span>
                                <span className="font-bold text-slate-800 dark:text-slate-200">
                                  {item.class_section_name || "General"}
                                </span>
                              </div>

                              <div className="flex items-center justify-between">
                                <span className="flex items-center gap-1">
                                  <Clock size={13} className="text-slate-400" />
                                  Due Date:
                                </span>
                                <span className="font-semibold text-slate-800 dark:text-slate-200">
                                  {due.toLocaleDateString(undefined, {
                                    month: "short",
                                    day: "numeric",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                            <button
                              type="button"
                              onClick={() => handleViewSubmissions(item)}
                              className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
                            >
                              <FileText size={14} />
                              <span>{item.submission_count || 0} Submissions</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteAssignment(item.id, item.title)}
                              className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                              title="Delete Assignment"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </Card>
                      );
                    })}
                  </div>

                  {assignments.length === 0 && (
                    <EmptyState
                      icon={ClipboardList}
                      title="No assignments created yet"
                      description="Click 'Give Assignment' to create your first class assignment."
                      action={
                        <button
                          type="button"
                          onClick={() => setIsCreateAssignModalOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500 shadow-emerald-600/25"
                        >
                          <Plus size={14} />
                          <span>Give Assignment</span>
                        </button>
                      }
                    />
                  )}
                </div>
              )}

              {/* TAB 2: GIVE MARKS & EVALUATION */}
              {activeTab === "marks" && (
                <div className="space-y-6">
                  {/* Select or Create Test Toolbar */}
                  <Card>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 w-full sm:w-auto">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          Select Test to Grade:
                        </label>
                        <select
                          value={selectedTestId}
                          onChange={(e) => setSelectedTestId(e.target.value)}
                          className="w-full sm:w-auto rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 min-w-0 sm:min-w-[220px]"
                        >
                          {tests.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name} • {t.class_section_name} ({t.subject_name} - Max: {t.total_marks})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-start sm:justify-end">
                        <button
                          type="button"
                          onClick={() => setIsCreateTestModalOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-emerald-800 dark:text-white cursor-pointer"
                        >
                          <Plus size={14} />
                          <span>New Test</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleSaveAllMarks}
                          disabled={isSavingMarks || studentsForGrading.length === 0}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-500 transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          <Check size={14} />
                          <span>{isSavingMarks ? "Saving..." : "Save All Marks"}</span>
                        </button>
                      </div>
                    </div>

                    {/* Test Info Pill */}
                    {selectedTestObj && (
                      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-bold">Class Section</span>
                          <span className="font-bold text-slate-800 dark:text-slate-200">{selectedTestObj.class_section_name}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-bold">Subject</span>
                          <span className="font-bold text-slate-800 dark:text-slate-200">{selectedTestObj.subject_name}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-bold">Total Marks</span>
                          <span className="font-bold text-slate-800 dark:text-slate-200">{selectedTestObj.total_marks} Marks</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-bold">Graded / Enrolled</span>
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            {testStats.gradedCount} / {studentsForGrading.length} Students (Avg: {testStats.avgMarks})
                          </span>
                        </div>
                      </div>
                    )}
                  </Card>

                  {/* Student Grading Grid Table */}
                  <div className="space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                        Students in {selectedTestObj?.class_section_name || "Class"} ({filteredGradingStudents.length})
                      </h4>
                      <SearchInput
                        value={marksFilterSearch}
                        onChange={(e) => setMarksFilterSearch(e.target.value)}
                        placeholder="Search student by name or admission no..."
                        className="w-full sm:max-w-xs"
                      />
                    </div>

                    <Card noPadding>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs min-w-[680px]">
                          <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-bold uppercase tracking-wider">
                            <tr>
                              <th className="px-5 py-3.5">Admission No</th>
                              <th className="px-5 py-3.5">Student Name</th>
                              <th className="px-5 py-3.5 w-40">
                                Marks Obtained / {selectedTestObj?.total_marks || 100}
                              </th>
                              <th className="px-5 py-3.5">Percentage</th>
                              <th className="px-5 py-3.5">Remarks / Feedback</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                            {filteredGradingStudents.map((student) => {
                              const entry = marksEntries[student.student_id] || { marks_obtained: "", remarks: "" };
                              const valNum = Number(entry.marks_obtained);
                              const maxMarks = selectedTestObj?.total_marks || 100;
                              const pct = !isNaN(valNum) && entry.marks_obtained !== "" ? ((valNum / maxMarks) * 100).toFixed(0) : null;
                              const isPassing = pct !== null && pct >= 40;

                              return (
                                <tr key={student.student_id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                                  <td className="px-5 py-3 font-mono font-bold text-slate-700 dark:text-slate-300">
                                    {student.admission_number}
                                  </td>
                                  <td className="px-5 py-3 font-bold text-slate-900 dark:text-white">
                                    {student.student_name}
                                  </td>
                                  <td className="px-5 py-3">
                                    <input
                                      type="number"
                                      min="0"
                                      max={maxMarks}
                                      step="0.5"
                                      value={entry.marks_obtained}
                                      onChange={(e) => handleMarkChange(student.student_id, "marks_obtained", e.target.value)}
                                      placeholder="0 - 100"
                                      className="w-28 rounded-lg border border-slate-200 bg-white p-2 text-xs font-bold text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
                                    />
                                  </td>
                                  <td className="px-5 py-3">
                                    {pct !== null ? (
                                      <span
                                        className={`inline-block font-bold text-xs ${
                                          isPassing
                                            ? "text-emerald-600 dark:text-emerald-400"
                                            : "text-rose-600 dark:text-rose-400"
                                        }`}
                                      >
                                        {pct}% ({isPassing ? "Pass" : "Fail"})
                                      </span>
                                    ) : (
                                      <span className="text-slate-400 text-xs">Unmarked</span>
                                    )}
                                  </td>
                                  <td className="px-5 py-3">
                                    <input
                                      type="text"
                                      value={entry.remarks}
                                      onChange={(e) => handleMarkChange(student.student_id, "remarks", e.target.value)}
                                      placeholder="e.g. Excellent work, Needs improvement in calculus"
                                      className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-2 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                                    />
                                  </td>
                                </tr>
                              );
                            })}

                            {filteredGradingStudents.length === 0 && (
                              <tr>
                                <td colSpan={5} className="p-8 text-center text-slate-500 dark:text-slate-400">
                                  {tests.length === 0
                                    ? "No tests available. Click 'New Test' to create your first test."
                                    : "No students found for this test and class."}
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </Card>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* MODAL 1: CREATE ASSIGNMENT */}
      <Modal
        isOpen={isCreateAssignModalOpen}
        onClose={() => setIsCreateAssignModalOpen(false)}
        title="Give Assignment to Class"
        subtitle="Create an assignment for students in your allotted classes"
      >
        <form onSubmit={handleCreateAssignment} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Assignment Title *
            </label>
            <input
              type="text"
              required
              value={assignForm.title}
              onChange={(e) => setAssignForm({ ...assignForm, title: e.target.value })}
              placeholder="e.g. Chapter 4 Practice Problems, Chemistry Lab Report"
              className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Subject *
              </label>
              <select
                required
                value={assignForm.subject}
                onChange={(e) => setAssignForm({ ...assignForm, subject: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="">-- Choose Subject --</option>
                {mySubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Target Class Section
              </label>
              <select
                value={assignForm.class_section}
                onChange={(e) => setAssignForm({ ...assignForm, class_section: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="">All Enrolled Classes</option>
                {myClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.standard} - {c.section}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Due Date & Time *
            </label>
            <input
              type="datetime-local"
              required
              value={assignForm.due_date}
              onChange={(e) => setAssignForm({ ...assignForm, due_date: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Instructions & Description
            </label>
            <textarea
              rows={4}
              value={assignForm.description}
              onChange={(e) => setAssignForm({ ...assignForm, description: e.target.value })}
              placeholder="Explain the assignment expectations, submission format, and guidelines..."
              className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsCreateAssignModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmittingAssign}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-500 shadow-emerald-600/25 disabled:opacity-50"
            >
              <Check size={14} />
              <span>{isSubmittingAssign ? "Publishing..." : "Publish Assignment"}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL 2: SUBMISSIONS VIEWER */}
      <Modal
        isOpen={Boolean(viewingSubmissionsAssign)}
        onClose={() => setViewingSubmissionsAssign(null)}
        title={`Submissions: ${viewingSubmissionsAssign?.title || "Assignment"}`}
        subtitle={`Class: ${viewingSubmissionsAssign?.class_section_name || "General"} • Total Submissions: ${submissionsList.length}`}
        maxWidth="max-w-2xl"
      >
        {loadingSubmissions ? (
          <LoadingSpinner text="Loading student submissions..." />
        ) : (
          <div className="space-y-3 max-h-[450px] overflow-y-auto pr-1">
            {submissionsList.map((sub) => {
              const currentMarks = sub.marks_obtained ?? "";
              const currentRemarks = sub.remarks ?? "";

              return (
                <div
                  key={sub.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          {sub.student_name}
                        </p>
                        <span className="font-mono text-[10px] bg-slate-200 dark:bg-slate-800 px-1.5 py-0.2 rounded text-slate-600 dark:text-slate-400">
                          {sub.admission_number}
                        </span>
                      </div>
                      {sub.notes && (
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 italic">
                          "{sub.notes}"
                        </p>
                      )}
                      <p className="text-[10px] text-slate-400 mt-1">
                        Submitted: {new Date(sub.submitted_at).toLocaleString()}
                      </p>
                    </div>

                    <div className="shrink-0 flex items-center gap-2">
                      {sub.file ? (
                        <a
                          href={sub.file}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 transition-colors"
                        >
                          <Download size={13} />
                          <span>Download File</span>
                        </a>
                      ) : (
                        <span className="text-xs font-semibold text-slate-400">Text Submission</span>
                      )}
                    </div>
                  </div>

                  {/* Inline Grading Row for Teachers */}
                  <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs">
                    <div className="flex items-center gap-1.5">
                      <label className="text-slate-500 font-semibold text-[11px]">Marks:</label>
                      <input
                        type="number"
                        min="0"
                        max={sub.max_marks || 100}
                        id={`marks-input-${sub.id}`}
                        defaultValue={currentMarks}
                        placeholder={`Max ${sub.max_marks || 100}`}
                        className="w-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                      />
                    </div>

                    <div className="flex-1 min-w-[150px]">
                      <input
                        type="text"
                        id={`remarks-input-${sub.id}`}
                        defaultValue={currentRemarks}
                        placeholder="Teacher evaluation remarks..."
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const marksInput = document.getElementById(`marks-input-${sub.id}`);
                        const remarksInput = document.getElementById(`remarks-input-${sub.id}`);
                        handleGradeSubmission(sub.id, marksInput?.value, remarksInput?.value);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-500 transition-colors shrink-0"
                    >
                      <Check size={13} />
                      <span>Save Grade</span>
                    </button>
                  </div>
                </div>
              );
            })}

            {submissionsList.length === 0 && (
              <EmptyState
                icon={FileText}
                title="No submissions yet"
                description="Students have not uploaded submissions for this assignment yet."
              />
            )}
          </div>
        )}
      </Modal>

      {/* MODAL 3: CREATE TEST */}
      <Modal
        isOpen={isCreateTestModalOpen}
        onClose={() => setIsCreateTestModalOpen(false)}
        title="Create New Classroom Test"
        subtitle="Set up an assessment for a specific class section and subject"
      >
        <form onSubmit={handleCreateTest} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Test Name *
            </label>
            <input
              type="text"
              required
              value={testForm.name}
              onChange={(e) => setTestForm({ ...testForm, name: e.target.value })}
              placeholder="e.g. Unit Test 1, Midterm Exam, Surprise Quiz"
              className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Class Section *
              </label>
              <select
                required
                value={testForm.class_section}
                onChange={(e) => setTestForm({ ...testForm, class_section: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="">-- Choose Class --</option>
                {myClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.standard} - {c.section}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Subject *
              </label>
              <select
                required
                value={testForm.subject}
                onChange={(e) => setTestForm({ ...testForm, subject: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="">-- Choose Subject --</option>
                {mySubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Total Marks *
              </label>
              <input
                type="number"
                required
                min="1"
                max="500"
                value={testForm.total_marks}
                onChange={(e) => setTestForm({ ...testForm, total_marks: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Test Date *
              </label>
              <input
                type="date"
                required
                value={testForm.test_date}
                onChange={(e) => setTestForm({ ...testForm, test_date: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsCreateTestModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isCreatingTest}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-500 shadow-emerald-600/25 disabled:opacity-50"
            >
              <Check size={14} />
              <span>{isCreatingTest ? "Creating..." : "Create Test"}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
