import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useLenisGsap } from "../../effect/useLenisGsap";
import {
  Users,
  GraduationCap,
  BookOpen,
  CalendarDays,
  ClipboardList,
  Bell,
  RefreshCw,
  LogOut,
  LayoutDashboard,
  Menu,
  X,
  School,
  UserCheck,
  CalendarCheck2,
  Clock,
  ArrowUpRight,
  ShieldCheck,
  ChevronRight,
  Layers,
  Sparkles,
  AlertCircle,
  Megaphone,
  Award,
  Check,
  Plus,
  Trash2,
  BookMarked,
  Briefcase,
  SlidersHorizontal,
  Library,
  UserX,
  Search,
  Filter,
  Edit3,
  ExternalLink,
  Mail,
  ShieldAlert,
  CheckCircle2,
  ArrowRight,
  FileCheck2,
  BarChart3,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { confirmWithToast } from "../../services/confirmToast";
import { motion, AnimatePresence } from "framer-motion";

import api from "../../services/api";
import {
  fetchNotices,
  getUnreadNoticeCount,
  subscribeNoticesRead,
} from "../../services/noticesApi";
import Sidebar from "../../components/Sidebar";
import DashboardHeader from "../../components/DashboardHeader";
import ThemeToggle from "../../components/ThemeToggle";
import DashboardFooter from "../../components/DashboardFooter";
import Background3D from "../../components/BannerBg";
import { SectionDivider } from "../../components/UIComponents";

const ENDPOINTS = {
  classes: "/management/class-sections/",
  subjects: "/management/subjects/",
  allocations: "/management/teacher-class-subjects/",
  timetable: "/management/timetable/",
  notices: "/users/notices/",
  students: "/management/students/",
  teachers: "/management/teachers/",
  stats: "/management/stats/",
  staff: "/management/staff/",
  librarians: "/management/librarians/",
};

function getItems(response) {
  const data = response?.data;
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.data)) return data.data;
  return [];
}

const DAYS_META = [
  { key: "MON", label: "Monday", short: "Mon" },
  { key: "TUE", label: "Tuesday", short: "Tue" },
  { key: "WED", label: "Wednesday", short: "Wed" },
  { key: "THU", label: "Thursday", short: "Thu" },
  { key: "FRI", label: "Friday", short: "Fri" },
  { key: "SAT", label: "Saturday", short: "Sat" },
];

export default function ManagementDashboard() {
  const navigate = useNavigate();

  const userRole = (
    localStorage.getItem("role") ||
    sessionStorage.getItem("role") ||
    "MANAGEMENT"
  ).toUpperCase();
  const managementLevel = (
    localStorage.getItem("management_level") ||
    sessionStorage.getItem("management_level") ||
    ""
  ).toUpperCase();
  const isPrincipal = userRole === "PRINCIPAL";
  const isHeadManagement = userRole === "MANAGEMENT" && managementLevel === "HEAD";
  const isManagementStaff = userRole === "MANAGEMENT" && managementLevel !== "HEAD";

  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [allocations, setAllocations] = useState([]);
  const [timetable, setTimetable] = useState([]);
  const [notices, setNotices] = useState([]);
  const [, setNoticeReadTick] = useState(0);

  useEffect(() => subscribeNoticesRead(() => setNoticeReadTick((t) => t + 1)), []);
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [librarians, setLibrarians] = useState([]);
  const [staffMembers, setStaffMembers] = useState([]);
  const [stats, setStats] = useState(null);

  // Hierarchy Directory state
  const defaultDirTab = isPrincipal ? "head-management" : isHeadManagement ? "staff" : "teachers";
  const [dirTab, setDirTab] = useState(defaultDirTab);
  const [dirSearch, setDirSearch] = useState("");
  const [dirStatusFilter, setDirStatusFilter] = useState("all"); // 'all' | 'active' | 'inactive'
  const [togglingUserId, setTogglingUserId] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const pageRef = useRef(null);

  // Interactive Hub state for Teacher-Subject & Class Section Allocation
  const [hubTab, setHubTab] = useState("class-allocation"); // 'class-allocation' | 'teacher-subjects'
  const [selectedClassId, setSelectedClassId] = useState("");
  const [selectedTeacherId, setSelectedTeacherId] = useState("");
  const [teacherSubjectIds, setTeacherSubjectIds] = useState([]);
  const [isSavingTeacherSubjects, setIsSavingTeacherSubjects] = useState(false);
  const [mobileSubjectSheetOpen, setMobileSubjectSheetOpen] = useState(false);

  // Prevent background scrolling while the phone-only subject sheet is open
  useEffect(() => {
    if (!mobileSubjectSheetOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileSubjectSheetOpen]);

  // Quick allocation modal
  const [isAllocModalOpen, setIsAllocModalOpen] = useState(false);
  const [allocForm, setAllocForm] = useState({
    class_section: "",
    subject: "",
    teacher: "",
  });
  const [isAllocating, setIsAllocating] = useState(false);

  const storedUsername =
    localStorage.getItem("username") ||
    sessionStorage.getItem("username") ||
    "Administrator";

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const results = await Promise.allSettled([
        api.get(ENDPOINTS.classes),
        api.get(ENDPOINTS.subjects),
        api.get(ENDPOINTS.allocations),
        api.get(ENDPOINTS.timetable),
        fetchNotices(ENDPOINTS.notices),
        api.get(ENDPOINTS.students),
        api.get(ENDPOINTS.teachers),
        api.get(ENDPOINTS.stats),
        api.get(ENDPOINTS.staff),
        api.get(ENDPOINTS.librarians),
      ]);

      const [
        classesRes,
        subjectsRes,
        allocRes,
        timetableRes,
        noticesRes,
        studentsRes,
        teachersRes,
        statsRes,
        staffRes,
        libRes,
      ] = results;

      let loadedClasses = [];
      if (classesRes.status === "fulfilled") {
        loadedClasses = getItems(classesRes.value);
        setClasses(loadedClasses);
        if (loadedClasses.length > 0 && !selectedClassId) {
          setSelectedClassId(String(loadedClasses[0].id));
        }
      }
      if (subjectsRes.status === "fulfilled") {
        setSubjects(getItems(subjectsRes.value));
      }
      if (allocRes.status === "fulfilled") {
        setAllocations(getItems(allocRes.value));
      }
      if (timetableRes.status === "fulfilled") {
        setTimetable(getItems(timetableRes.value));
      }
      if (noticesRes.status === "fulfilled") {
        setNotices(getItems(noticesRes.value));
      }
      if (studentsRes.status === "fulfilled") {
        setStudents(getItems(studentsRes.value));
      }
      if (teachersRes.status === "fulfilled") {
        const loadedTeachers = getItems(teachersRes.value);
        setTeachers(loadedTeachers);
        if (loadedTeachers.length > 0 && !selectedTeacherId) {
          setSelectedTeacherId(String(loadedTeachers[0].id));
          setTeacherSubjectIds(loadedTeachers[0].assigned_subject_ids || []);
        }
      }
      if (statsRes.status === "fulfilled") {
        setStats(statsRes.value.data);
      }
      if (staffRes.status === "fulfilled") {
        setStaffMembers(getItems(staffRes.value));
      }
      if (libRes && libRes.status === "fulfilled") {
        setLibrarians(getItems(libRes.value));
      }

      const rejections = results.filter((r) => r.status === "rejected");
      if (rejections.length > 0 && rejections.length === results.length) {
        setError("Unable to connect to school server. Please verify backend service.");
      }
    } catch (err) {
      setError("An unexpected error occurred while loading dashboard metrics.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const handleLogout = () => {
    sessionStorage.clear();
    localStorage.clear();
    navigate("/", { replace: true });
  };

  // Computations
  const totalStudentsCount = stats?.total_students ?? students.length;
  const totalTeachersCount = stats?.total_teachers ?? teachers.length;

  const assignedClassTeachersCount = useMemo(() => {
    return classes.filter((c) => c.class_teacher != null).length;
  }, [classes]);

  const timetableByDay = useMemo(() => {
    const map = { MON: 0, TUE: 0, WED: 0, THU: 0, FRI: 0, SAT: 0 };
    timetable.forEach((item) => {
      const d = String(item.day || "").toUpperCase();
      if (map[d] !== undefined) {
        map[d] += 1;
      }
    });
    return map;
  }, [timetable]);

  // Hierarchy Management & Directory Handlers
  const handleToggleUserActive = async (targetUser) => {
    const targetUserId = targetUser.user_id || targetUser.id;
    if (!targetUserId) {
      toast.error("User identifier missing.");
      return;
    }

    const performToggle = async () => {
      setTogglingUserId(targetUserId);
      try {
        const res = await api.post(`/users/staff/${targetUserId}/toggle-active/`);
        const newStatus = res.data?.is_active;
        const statusText = newStatus ? "activated" : "deactivated";
        toast.success(
          res.data?.message || `User account ${targetUser.username || ""} has been ${statusText}.`
        );

        // Update state across collections
        setStaffMembers((prev) =>
          prev.map((item) =>
            item.user_id === targetUserId || item.id === targetUserId
              ? { ...item, is_active: newStatus }
              : item
          )
        );
        setTeachers((prev) =>
          prev.map((item) =>
            item.user_id === targetUserId || item.id === targetUserId
              ? { ...item, is_active: newStatus }
              : item
          )
        );
        setStudents((prev) =>
          prev.map((item) =>
            item.user_id === targetUserId || item.id === targetUserId
              ? { ...item, is_active: newStatus }
              : item
          )
        );
        setLibrarians((prev) =>
          prev.map((item) =>
            item.user_id === targetUserId || item.id === targetUserId
              ? { ...item, is_active: newStatus }
              : item
          )
        );
      } catch (err) {
        const errMsg =
          err.response?.data?.detail ||
          err.response?.data?.message ||
          "Failed to update user active status.";
        toast.error(errMsg);
      } finally {
        setTogglingUserId(null);
      }
    };

    if (targetUser.is_active !== false) {
      confirmWithToast(
        `Are you sure you want to deactivate user account "${targetUser.username || ""}"?`,
        performToggle,
        {
          confirmText: "Deactivate",
          description: "The user will lose administrative and campus system access until reactivated.",
        }
      );
    } else {
      performToggle();
    }
  };

  const directoryTabs = useMemo(() => {
    if (isPrincipal) {
      return [
        {
          id: "head-management",
          label: "Head Management",
          badge: staffMembers.filter((s) => s.management_level === "HEAD").length,
          icon: ShieldCheck,
          role: "MANAGEMENT",
          level: "HEAD",
        },
        {
          id: "teachers",
          label: "Teaching Faculty",
          badge: teachers.length,
          icon: Users,
          role: "TEACHER",
          delegated: true,
        },
        {
          id: "students",
          label: "Enrolled Students",
          badge: students.length,
          icon: GraduationCap,
          role: "STUDENT",
          delegated: true,
        },
        {
          id: "librarians",
          label: "Librarians",
          badge: librarians.length,
          icon: Library,
          role: "LIBRARIAN",
          delegated: true,
        },
      ];
    }
    if (isHeadManagement) {
      return [
        {
          id: "staff",
          label: "Management Staff",
          badge: staffMembers.filter((s) => s.management_level === "STAFF").length,
          icon: Briefcase,
          role: "MANAGEMENT",
          level: "STAFF",
        },
        {
          id: "teachers",
          label: "Teaching Faculty",
          badge: teachers.length,
          icon: Users,
          role: "TEACHER",
        },
        {
          id: "students",
          label: "Enrolled Students",
          badge: students.length,
          icon: GraduationCap,
          role: "STUDENT",
        },
        {
          id: "librarians",
          label: "Librarians",
          badge: librarians.length,
          icon: Library,
          role: "LIBRARIAN",
        },
      ];
    }
    // Management Staff
    return [
      {
        id: "teachers",
        label: "Teaching Faculty",
        badge: teachers.length,
        icon: Users,
        role: "TEACHER",
      },
      {
        id: "students",
        label: "Enrolled Students",
        badge: students.length,
        icon: GraduationCap,
        role: "STUDENT",
      },
      {
        id: "librarians",
        label: "Librarians",
        badge: librarians.length,
        icon: Library,
        role: "LIBRARIAN",
      },
    ];
  }, [isPrincipal, isHeadManagement, staffMembers, students, teachers, librarians]);

  const activeTabItems = useMemo(() => {
    if (dirTab === "head-management") {
      return staffMembers.filter((s) => s.management_level === "HEAD");
    }
    if (dirTab === "staff") {
      return staffMembers.filter((s) => s.management_level === "STAFF");
    }
    if (dirTab === "teachers") {
      return teachers;
    }
    if (dirTab === "students") {
      return students;
    }
    if (dirTab === "librarians") {
      return librarians;
    }
    return [];
  }, [dirTab, staffMembers, teachers, students, librarians]);

  const filteredPersonnel = useMemo(() => {
    const q = dirSearch.trim().toLowerCase();
    return activeTabItems.filter((item) => {
      // Status filter
      if (dirStatusFilter === "active" && item.is_active === false) return false;
      if (dirStatusFilter === "inactive" && item.is_active !== false) return false;

      // Text search
      if (!q) return true;
      const fullName = (item.full_name || `${item.first_name || ""} ${item.last_name || ""}`).toLowerCase();
      const username = (item.username || "").toLowerCase();
      const email = (item.email || "").toLowerCase();
      const empOrAdm = (item.employee_id || item.admission_number || item.roll_number || "").toLowerCase();
      const deptOrClass = (item.department || item.designation || item.class_name || "").toLowerCase();

      return (
        fullName.includes(q) ||
        username.includes(q) ||
        email.includes(q) ||
        empOrAdm.includes(q) ||
        deptOrClass.includes(q)
      );
    });
  }, [activeTabItems, dirSearch, dirStatusFilter]);

  const canManagePersonnel = useCallback(
    (item) => {
      const itemRole = (
        item.role ||
        (dirTab === "students"
          ? "STUDENT"
          : dirTab === "teachers"
          ? "TEACHER"
          : dirTab === "librarians"
          ? "LIBRARIAN"
          : "MANAGEMENT")
      ).toUpperCase();
      const itemMgmtLevel =
        item.management_level ||
        (dirTab === "head-management"
          ? "HEAD"
          : dirTab === "staff"
          ? "STAFF"
          : "");

      if (isPrincipal) {
        // Principal only deactivate management head
        return itemRole === "MANAGEMENT" && itemMgmtLevel === "HEAD";
      }
      if (isHeadManagement) {
        // Management head can activate and deactivate staff, and librarian, teacher, student as well
        if (itemRole === "MANAGEMENT" && itemMgmtLevel === "STAFF") return true;
        if (["TEACHER", "LIBRARIAN", "STUDENT"].includes(itemRole)) return true;
        return false;
      }
      if (isManagementStaff) {
        // Management staff can activate and deactivate librarian, teacher, student
        if (["TEACHER", "LIBRARIAN", "STUDENT"].includes(itemRole)) return true;
        return false;
      }
      return false;
    },
    [isPrincipal, isHeadManagement, isManagementStaff, dirTab]
  );

  // Selected Teacher for Assignment Tab
  const selectedTeacher = useMemo(() => {
    return teachers.find((t) => String(t.id) === String(selectedTeacherId)) || null;
  }, [teachers, selectedTeacherId]);

  const handleTeacherSelect = (teacherId) => {
    setSelectedTeacherId(teacherId);
    const tObj = teachers.find((t) => String(t.id) === String(teacherId));
    const subIds = tObj?.assigned_subjects?.map((s) => s.id) || tObj?.assigned_subject_ids || [];
    setTeacherSubjectIds(subIds);
    // On phone only (< 640px), pop out the subject list immediately after selecting a teacher
    if (teacherId && typeof window !== "undefined" && window.matchMedia("(max-width: 639px)").matches) {
      setMobileSubjectSheetOpen(true);
    }
  };

  const handleToggleSubjectForTeacher = (subjectId) => {
    setTeacherSubjectIds((prev) =>
      prev.includes(subjectId)
        ? prev.filter((id) => id !== subjectId)
        : [...prev, subjectId]
    );
  };

  const handleSaveTeacherSubjects = async () => {
    if (!selectedTeacherId) return;
    setIsSavingTeacherSubjects(true);
    try {
      const res = await api.post(`/management/teachers/${selectedTeacherId}/assign-subjects/`, {
        subject_ids: teacherSubjectIds,
      });
      toast.success(res.data?.message || "Assigned subjects to teacher successfully!");
      // Reload teachers
      const tRes = await api.get(ENDPOINTS.teachers);
      setTeachers(getItems(tRes));
      setMobileSubjectSheetOpen(false);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to update assigned subjects for teacher.");
    } finally {
      setIsSavingTeacherSubjects(false);
    }
  };

  // Selected Class for Class Section Subject Allocation Tab
  const selectedClass = useMemo(() => {
    return classes.find((c) => String(c.id) === String(selectedClassId)) || classes[0] || null;
  }, [classes, selectedClassId]);

  const allocationsForSelectedClass = useMemo(() => {
    if (!selectedClass) return [];
    return allocations.filter((a) => a.class_section === selectedClass.id);
  }, [allocations, selectedClass]);

  // Open modal to assign teacher to class subject
  const handleOpenAllocModal = () => {
    setAllocForm({
      class_section: selectedClassId || (classes[0] ? String(classes[0].id) : ""),
      subject: "",
      teacher: "",
    });
    setIsAllocModalOpen(true);
  };

  const eligibleTeachersForModalSubject = useMemo(() => {
    if (!allocForm.subject) return teachers;
    const sId = Number(allocForm.subject);
    return teachers.filter((t) => t.assigned_subject_ids?.includes(sId));
  }, [teachers, allocForm.subject]);

  const handleModalSubjectChange = (subjectId) => {
    setAllocForm((prev) => {
      const teacherObj = teachers.find((t) => t.id === Number(prev.teacher));
      const isValid = teacherObj?.assigned_subject_ids?.includes(Number(subjectId));
      return {
        ...prev,
        subject: subjectId,
        teacher: isValid ? prev.teacher : "",
      };
    });
  };

  const handleCreateAllocation = async (e) => {
    e.preventDefault();
    if (!allocForm.class_section || !allocForm.subject || !allocForm.teacher) {
      toast.error("Please select Class Section, Subject, and Teacher.");
      return;
    }

    setIsAllocating(true);
    try {
      await api.post("/management/teacher-class-subjects/", {
        class_section: Number(allocForm.class_section),
        subject: Number(allocForm.subject),
        teacher: Number(allocForm.teacher),
      });
      toast.success("Teacher assigned to class subject successfully!");
      setIsAllocModalOpen(false);
      // Reload allocations
      const aRes = await api.get(ENDPOINTS.allocations);
      setAllocations(getItems(aRes));
    } catch (err) {
      const msg =
        err.response?.data?.subject?.[0] ||
        err.response?.data?.non_field_errors?.[0] ||
        err.response?.data?.detail ||
        "Failed to assign teacher to class subject.";
      toast.error(msg);
    } finally {
      setIsAllocating(false);
    }
  };

  const handleDeleteAllocation = (allocId) => {
    confirmWithToast(
      "Are you sure you want to remove this subject allocation?",
      async () => {
        try {
          await api.delete(`/management/teacher-class-subjects/${allocId}/`);
          toast.success("Subject allocation removed from class section.");
          setAllocations((prev) => prev.filter((a) => a.id !== allocId));
        } catch (err) {
          toast.error("Failed to delete subject allocation.");
        }
      },
      {
        confirmText: "Remove Allocation",
        description: "This faculty assignment will be removed from the class section.",
      }
    );
  };

  const navigation = [
    { label: "Dashboard", to: "/management/dashboard", icon: LayoutDashboard },
    { label: "Academic Analytics", to: isPrincipal ? "/principal/examinations" : "/management/examinations", icon: BarChart3 },
    { label: "Timetable Hub", to: "/management/timetable", icon: CalendarDays },
    { label: "Library Overview", to: "/management/library", icon: Library },
    { label: "Class Sections", to: "/management/classes", icon: School },
    { label: "Subjects Catalog", to: "/management/create-subject", icon: BookOpen },
    { label: "Student Admissions", to: "/management/register-student", icon: GraduationCap },
    { label: "Teacher Registration", to: "/management/register-teacher", icon: Users },
    { label: "Notice Board", to: "/notices", icon: Bell },
  ];

  useLenisGsap(pageRef, [
    loading,
    dirTab,
    hubTab,
    filteredPersonnel.length,
    allocationsForSelectedClass.length,
    notices.length,
  ]);

  const unreadNoticeCount = getUnreadNoticeCount(notices);

  return (
    <div ref={pageRef} className="flex min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
      <Sidebar role={userRole} isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header - Reusable DashboardHeader Component */}
        <DashboardHeader
          title={isPrincipal ? "Executive Leadership Council" : "Management Council"}
          subtitle={
            isPrincipal
              ? "Principal Academic & Operations Governance"
              : "Administrative Governance & Institutional Operations"
          }
          onOpenSidebar={() => setSidebarOpen(true)}
          unreadNoticeCount={unreadNoticeCount}
          actions={
            <div className="flex items-center gap-2">
              {/* Real-time Summary Pills */}


              <Link
                to={isPrincipal ? "/principal/attendance" : "/management/attendance"}
                className="hidden md:inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 transition-colors"
              >
                <UserCheck size={14} className="text-indigo-600 dark:text-indigo-400" />
                <span>Attendance</span>
              </Link>


              <Link
                to={isPrincipal ? "/principal/meetings" : "/management/meetings"}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 px-3 py-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300 border border-sky-200/60 dark:border-sky-800/60 hover:bg-sky-100 dark:hover:bg-sky-900/40 transition-colors"
              >
                <Video size={14} className="text-sky-600 dark:text-sky-400" />
                <span>{isPrincipal ? "Conduct Meeting" : "Meetings"}</span>
              </Link>

              <Link
                to={isPrincipal ? "/principal/library" : "/management/library"}
                className="hidden md:inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-colors"
              >
                <Library size={14} className="text-emerald-600 dark:text-emerald-400" />
                <span>Library Stock</span>
              </Link>

              <button
                type="button"
                onClick={loadDashboardData}
                disabled={loading}
                className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-xs hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
                title="Refresh Data"
              >
                <RefreshCw
                  size={14}
                  className={loading ? "animate-spin text-emerald-600" : "text-slate-500"}
                />
                <span className="hidden sm:inline">Refresh Data</span>
              </button>
            </div>
          }
        />

        {/* Dashboard Body */}
        <main className="flex-1 space-y-6 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {/* Executive Welcome Hero Banner with GSAP Scroll-Triggered Fade Out & Parallax */}
          <div className="gsap-fade-out relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-950 via-slate-900 to-emerald-950 p-6 sm:p-8 text-white shadow-xl shadow-slate-950/10 border border-slate-800">
            <div data-speed="-30" className="gsap-parallax absolute right-0 top-0 -mt-10 -mr-10 size-72 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />
            <div data-speed="25" className="gsap-parallax absolute left-1/2 bottom-0 -mb-10 size-60 rounded-full bg-teal-500/15 blur-3xl pointer-events-none" />
            <Background3D
              color="#5b8cff"
              accent="#a855f7"
              intensity={10}
              className="z-0"
            />
            <div
              className="
                absolute inset-0 z-[1]
                pointer-events-none
                bg-[radial-gradient(ellipse_at_center,transparent_30%,rgba(2,6,23,0.65)_100%)]
              "
              aria-hidden="true"
            />
            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex items-start sm:items-center gap-5">
                <div className="space-y-1.5 max-w-xl">
                  <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 px-3 py-0.5 text-xs font-semibold text-emerald-300 border border-emerald-400/20">
                    <ShieldCheck size={13} />
                    Institutional Governance & Leadership
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white flex flex-wrap items-center gap-2">
                    <span>Welcome Back, {storedUsername}</span>
                    <span className="inline-flex items-center text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                      {isPrincipal ? "Principal" : isHeadManagement ? "Management (Head)" : "Management (Staff)"}
                    </span>
                  </h1>
                  <p className="text-xs sm:text-sm font-normal leading-relaxed text-slate-300">
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 shrink-0">
                <Link
                  to={isPrincipal ? "/principal/meetings" : "/management/meetings"}
                  className="flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-sky-600/30 hover:bg-sky-500 transition-all hover:scale-[1.02]"
                >
                  <Video size={16} />
                  {isPrincipal ? "Conduct Meeting" : "Meetings"}
                </Link>
                <Link
                  to={isPrincipal ? "/principal/attendance" : "/management/attendance"}
                  className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-indigo-600/30 hover:bg-indigo-500 transition-all hover:scale-[1.02]"
                >
                  <UserCheck size={16} />
                  Attendance
                </Link>
                <Link
                  to={isPrincipal ? "/principal/examinations" : "/management/examinations"}
                  className="flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-teal-600/30 hover:bg-teal-500 transition-all hover:scale-[1.02]"
                >
                  <BarChart3 size={16} />
                  Academic Analytics
                </Link>
                <Link
                  to="/management/classes"
                  className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-emerald-600/30 hover:bg-emerald-500 transition-all hover:scale-[1.02]"
                >
                  <School size={16} />
                  Classes & Allocations
                </Link>
                <Link
                  to="/management/register-student"
                  className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-white/20 transition-all"
                >
                  <GraduationCap size={16} />
                  Admit Student
                </Link>
              </div>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 dark:border-rose-900/60 dark:bg-rose-950/30 p-4 text-sm text-rose-800 dark:text-rose-200"
            >
              <AlertCircle size={20} className="mt-0.5 shrink-0 text-rose-600 dark:text-rose-400" />
              <div>
                <p className="font-semibold text-rose-900 dark:text-rose-100">Communication Notice</p>
                <p className="mt-0.5 text-rose-700 dark:text-rose-300">{error}</p>
              </div>
            </div>
          )}

          <SectionDivider />

          {/* Real-time Executive KPI Metric Strip - Staggered Reveal */}
          <section aria-label="Executive Metrics" className="gsap-stagger-group grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {/* KPI 1: TOTAL STUDENTS */}
            <div className="gsap-stagger-item rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs hover:border-emerald-300 dark:hover:border-emerald-700/60 hover:shadow-md transition-all group">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Total Students
                </span>
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/60 p-2.5 text-emerald-600 dark:text-emerald-400 group-hover:scale-105 transition-transform">
                  <GraduationCap size={20} />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                {loading ? "—" : totalStudentsCount}
              </p>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="text-emerald-600 dark:text-emerald-400 font-medium">Enrolled Scholars</span>
                <Link
                  to="/management/register-student"
                  className="font-semibold text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 inline-flex items-center gap-0.5"
                >
                  Admit <ChevronRight size={12} />
                </Link>
              </div>
            </div>

            {/* KPI 2: TOTAL TEACHERS */}
            <div className="gsap-stagger-item rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs hover:border-emerald-300 dark:hover:border-emerald-700/60 hover:shadow-md transition-all group">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Total Teachers
                </span>
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/60 p-2.5 text-emerald-600 dark:text-emerald-400 group-hover:scale-105 transition-transform">
                  <Users size={20} />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                {loading ? "—" : totalTeachersCount}
              </p>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">Faculty Members</span>
                <Link
                  to="/management/register-teacher"
                  className="font-semibold text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 inline-flex items-center gap-0.5"
                >
                  Register <ChevronRight size={12} />
                </Link>
              </div>
            </div>

            {/* KPI 3: CLASS SECTIONS */}
            <div className="gsap-stagger-item rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs hover:border-emerald-300 dark:hover:border-emerald-700/60 hover:shadow-md transition-all group">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Class Sections
                </span>
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/60 p-2.5 text-emerald-600 dark:text-emerald-400 group-hover:scale-105 transition-transform">
                  <School size={20} />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                {loading ? "—" : classes.length}
              </p>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{assignedClassTeachersCount} Class Mentors</span>
                <Link
                  to="/management/classes"
                  className="font-semibold text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 inline-flex items-center gap-0.5"
                >
                  Manage <ChevronRight size={12} />
                </Link>
              </div>
            </div>

            {/* KPI 4: CURRICULUM SUBJECTS */}
            <div className="gsap-stagger-item rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs hover:border-emerald-300 dark:hover:border-emerald-700/60 hover:shadow-md transition-all group">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Curriculum Subjects
                </span>
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/60 p-2.5 text-emerald-600 dark:text-emerald-400 group-hover:scale-105 transition-transform">
                  <BookOpen size={20} />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                {loading ? "—" : subjects.length}
              </p>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Active subject codes</span>
                <Link
                  to="/management/create-subject"
                  className="font-semibold text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 inline-flex items-center gap-0.5"
                >
                  Catalog <ChevronRight size={12} />
                </Link>
              </div>
            </div>

            {/* KPI 5: COURSE ALLOCATIONS */}
            <div className="gsap-stagger-item rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs hover:border-emerald-300 dark:hover:border-emerald-700/60 hover:shadow-md transition-all group">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Class Subject Allocations
                </span>
                <div className="rounded-xl bg-teal-50 dark:bg-teal-950/60 p-2.5 text-teal-600 dark:text-teal-400 group-hover:scale-105 transition-transform">
                  <UserCheck size={20} />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                {loading ? "—" : allocations.length}
              </p>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">Teacher-Subject-Class</span>
                <Link
                  to="/management/classes?tab=allocations"
                  className="font-semibold text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 inline-flex items-center gap-0.5"
                >
                  View <ChevronRight size={12} />
                </Link>
              </div>
            </div>
          </section>

          <SectionDivider />

          {/* INSTITUTIONAL HIERARCHY DIRECTORY & ACCOUNT LIFECYCLE MANAGEMENT */}
          <section aria-label="Hierarchy Directory" data-offset="34" className="gsap-parallax-reveal rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs shadow-emerald-600/30">
                    <ShieldCheck size={18} />
                  </span>
                  <div>
                    <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                      Institutional Hierarchy & Personnel Governance
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {isPrincipal
                        ? "Executive jurisdictional control over Department Heads and Enrolled Students. Direct faculty supervision is delegated to Management Staff."
                        : isHeadManagement
                        ? "Operational administrative authority over Management Staff and Enrolled Students."
                        : "Direct administrative supervision over Teaching Faculty, Librarians, and Enrolled Students."}
                    </p>
                  </div>
                </div>
              </div>

              {/* Action shortcuts */}
              <div className="flex flex-wrap items-center gap-2">
                {dirTab === "students" && (
                  <Link
                    to={isPrincipal ? "/principal/students-directory" : "/management/students-directory"}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 text-xs font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-colors"
                  >
                    <span>Full Student Directory (by Class)</span>
                    <ArrowRight size={13} />
                  </Link>
                )}
                {dirTab === "teachers" && (
                  <Link
                    to={isPrincipal ? "/principal/teachers-directory" : "/management/teachers-directory"}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 text-xs font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-colors"
                  >
                    <span>Full Teachers Directory</span>
                    <ArrowRight size={13} />
                  </Link>
                )}
                {dirTab === "librarians" && (
                  <Link
                    to={isPrincipal ? "/principal/librarians-directory" : "/management/librarians-directory"}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 px-3 py-1.5 text-xs font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-colors"
                  >
                    <span>Full Librarians Directory</span>
                    <ArrowRight size={13} />
                  </Link>
                )}

                <Link
                  to={
                    isPrincipal
                      ? "/management/register-teacher"
                      : dirTab === "students"
                      ? "/management/register-student"
                      : "/management/register-teacher"
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-500 transition-colors"
                >
                  <Plus size={14} />
                  <span>
                    {isPrincipal
                      ? "Appoint Head Management"
                      : dirTab === "students"
                      ? "Admit Student"
                      : isHeadManagement
                      ? "Register Staff / Faculty"
                      : "Register Faculty / Librarian"}
                  </span>
                </Link>
              </div>
            </div>

            {/* Navigation Tabs & Filters Bar */}
            <div className="mt-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              {/* Directory Tabs */}
              <div className="flex flex-wrap items-center gap-2">
                {directoryTabs.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = dirTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDirTab(tab.id)}
                      className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
                        isActive
                          ? "bg-emerald-600 text-white shadow-xs"
                          : "border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      <Icon size={14} />
                      <span>{tab.label}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isActive
                            ? "bg-white/20 text-white"
                            : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        {tab.badge}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Search & Status Filters */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                {/* Search Box */}
                <div className="relative min-w-[220px]">
                  <Search
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="text"
                    placeholder="Search name, ID, username..."
                    value={dirSearch}
                    onChange={(e) => setDirSearch(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 pl-9 pr-7 py-1.5 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                  {dirSearch && (
                    <button
                      type="button"
                      onClick={() => setDirSearch("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
                    >
                      ×
                    </button>
                  )}
                </div>

                {/* Status Filter Pills */}
                <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800/80 p-1 border border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setDirStatusFilter("all")}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                      dirStatusFilter === "all"
                        ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                        : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setDirStatusFilter("active")}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                      dirStatusFilter === "active"
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    Active
                  </button>
                  <button
                    type="button"
                    onClick={() => setDirStatusFilter("inactive")}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                      dirStatusFilter === "inactive"
                        ? "bg-rose-600 text-white shadow-xs"
                        : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    Deactivated
                  </button>
                </div>
              </div>
            </div>

            {/* Personnel Grid */}
            <div className="mt-6">
              {loading ? (
                <div className="flex flex-col items-center justify-center py-12">
                  <RefreshCw size={24} className="animate-spin text-emerald-600 mb-2" />
                  <p className="text-xs text-slate-500">Loading institutional directory...</p>
                </div>
              ) : filteredPersonnel.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-8 text-center">
                  <Users size={32} className="mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    No members match your criteria
                  </p>
                  <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                    {dirSearch || dirStatusFilter !== "all"
                      ? "Try clearing filters or search keywords to view enrolled personnel."
                      : "No records found in this category. Register new members using the onboarding portal."}
                  </p>
                  {(dirSearch || dirStatusFilter !== "all") && (
                    <button
                      type="button"
                      onClick={() => {
                        setDirSearch("");
                        setDirStatusFilter("all");
                      }}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 transition-colors"
                    >
                      Reset Filters
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between mb-3 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium">
                      Showing first {Math.min(filteredPersonnel.length, 9)} of {filteredPersonnel.length} members
                    </span>
                    {(dirTab === "students" || dirTab === "teachers" || dirTab === "librarians") && (
                      <Link
                        to={
                          dirTab === "students"
                            ? isPrincipal
                              ? "/principal/students-directory"
                              : "/management/students-directory"
                            : dirTab === "teachers"
                            ? isPrincipal
                              ? "/principal/teachers-directory"
                              : "/management/teachers-directory"
                            : isPrincipal
                            ? "/principal/librarians-directory"
                            : "/management/librarians-directory"
                        }
                        className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
                      >
                        <span>
                          {dirTab === "students"
                            ? "Open Class Section Directory →"
                            : "Open Full Directory →"}
                        </span>
                      </Link>
                    )}
                  </div>
                  <div className="gsap-stagger-group grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredPersonnel.slice(0, 9).map((person) => {
                    const personUserId = person.user_id || person.id;
                    const isManageable = canManagePersonnel(person);
                    const isActive = person.is_active !== false;
                    const isTogglingThis = togglingUserId === personUserId;
                    const displayName =
                      person.full_name ||
                      `${person.first_name || ""} ${person.last_name || ""}`.trim() ||
                      person.username;

                    const idLabel =
                      person.employee_id
                        ? `ID: ${person.employee_id}`
                        : person.admission_number
                        ? `Adm: ${person.admission_number}`
                        : `User #${personUserId}`;

                    const subInfo =
                      person.designation ||
                      person.department ||
                      person.class_name ||
                      (dirTab === "head-management"
                        ? "Operations Head"
                        : dirTab === "staff"
                        ? "Management Staff"
                        : dirTab === "teachers"
                        ? "Faculty Member"
                        : "Student Scholar");

                    return (
                      <div
                        key={personUserId || person.id}
                        className={`gsap-stagger-item rounded-2xl border p-4 shadow-xs transition-all flex flex-col justify-between ${
                          isActive
                            ? "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-300 dark:hover:border-emerald-700/60"
                            : "border-rose-200/80 dark:border-rose-900/40 bg-rose-50/20 dark:bg-rose-950/10 opacity-90"
                        }`}
                      >
                        <div>
                          {/* Card Top: Avatar, Names, Status Badge */}
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={`size-10 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                                  dirTab === "head-management"
                                    ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                                    : dirTab === "staff"
                                    ? "bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300"
                                    : dirTab === "teachers"
                                    ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                                    : "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                                }`}
                              >
                                {displayName.charAt(0).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  {displayName}
                                </h4>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  @{person.username}
                                </p>
                              </div>
                            </div>

                            {/* Status Badge */}
                            <span
                              className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                isActive
                                  ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                                  : "bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
                              }`}
                            >
                              <span
                                className={`size-1.5 rounded-full ${
                                  isActive ? "bg-emerald-500 animate-pulse" : "bg-rose-500"
                                }`}
                              />
                              {isActive ? "Active" : "Deactivated"}
                            </span>
                          </div>

                          {/* Meta Information Details */}
                          <div className="mt-3.5 space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800/80 pt-2.5">
                            <div className="flex items-center justify-between">
                              <span className="text-slate-400 font-medium">Identifier:</span>
                              <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                                {idLabel}
                              </span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-slate-400 font-medium">Role Scope:</span>
                              <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                                {subInfo}
                              </span>
                            </div>
                            {person.email && (
                              <div className="flex items-center justify-between">
                                <span className="text-slate-400 font-medium">Email:</span>
                                <span className="text-slate-500 dark:text-slate-400 truncate max-w-[170px]" title={person.email}>
                                  {person.email}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Action Buttons: Toggle active & Edit Profile */}
                        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                          {isManageable ? (
                            <div className="flex items-center gap-2">
                              {/* Active/Deactivate Button */}
                              <button
                                type="button"
                                onClick={() => handleToggleUserActive(person)}
                                disabled={isTogglingThis}
                                className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
                                  isActive
                                    ? "border border-rose-200 dark:border-rose-800/80 bg-rose-50/60 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50"
                                    : "border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
                                }`}
                              >
                                {isTogglingThis ? (
                                  <RefreshCw size={13} className="animate-spin" />
                                ) : isActive ? (
                                  <UserX size={13} />
                                ) : (
                                  <UserCheck size={13} />
                                )}
                                <span>{isActive ? "Deactivate" : "Activate"}</span>
                              </button>

                              {/* Edit Profile Button */}
                              <Link
                                to={`/profile?userId=${personUserId}`}
                                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-500 transition-colors"
                              >
                                <Edit3 size={13} />
                                <span>Edit Profile</span>
                              </Link>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] text-slate-400 italic">
                                Delegated jurisdiction
                              </span>
                              <Link
                                to={`/profile?userId=${personUserId}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                              >
                                <span>View</span>
                                <ExternalLink size={11} />
                              </Link>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  </div>

                  {/* Separate Full Directory Page Callout Banner */}
                  {(dirTab === "students" || dirTab === "teachers" || dirTab === "librarians") && (
                    <div className="mt-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-linear-to-r from-slate-50 via-white to-slate-50 dark:from-slate-900/80 dark:via-slate-900 dark:to-slate-900/80 p-4 sm:p-5 shadow-xs">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {filteredPersonnel.length > 9
                              ? `Showing first 9 of ${filteredPersonnel.length} ${
                                  dirTab === "students"
                                    ? "Students"
                                    : dirTab === "teachers"
                                    ? "Teachers"
                                    : "Librarians"
                                } on dashboard`
                              : `Full Institutional Directory Available`}
                          </span>
                          {filteredPersonnel.length > 9 && (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800">
                              +{filteredPersonnel.length - 9} More Records
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {dirTab === "students"
                            ? "Access the complete student directory grouped by Class Section with expandable rosters and parent contacts."
                            : dirTab === "teachers"
                            ? "Inspect all educators with assigned subjects, qualifications, and class teacher allocations."
                            : "View complete library staff registry with borrowing loan administrators."}
                        </p>
                      </div>

                      <Link
                        to={
                          dirTab === "students"
                            ? isPrincipal
                              ? "/principal/students-directory"
                              : "/management/students-directory"
                            : dirTab === "teachers"
                            ? isPrincipal
                              ? "/principal/teachers-directory"
                              : "/management/teachers-directory"
                            : isPrincipal
                            ? "/principal/librarians-directory"
                            : "/management/librarians-directory"
                        }
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/20 px-4 py-2 text-xs font-bold text-white shadow-xs transition-all shrink-0"
                      >
                        <span>
                          {dirTab === "students"
                            ? `Open Student Directory by Class Section (${students.length})`
                            : dirTab === "teachers"
                            ? `Open Full Teachers Directory (${teachers.length})`
                            : `Open Full Librarians Directory (${librarians.length})`}
                        </span>
                        <ArrowRight size={14} />
                      </Link>
                    </div>
                  )}
                </>
              )}
            </div>
          </section>

          <SectionDivider />

          {/* CENTRAL FACULTY SUBJECT ASSIGNMENT & CLASS SECTION ALLOCATION CONTROL CENTER */}
          <section data-offset="34" className="gsap-parallax-reveal rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
              <div>
                <div className="flex items-center gap-2">
                  <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs shadow-emerald-600/30">
                    <UserCheck size={18} />
                  </span>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                    Faculty Subject Assignment & Class Section Allocation Hub
                  </h2>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Assign subjects to teachers and configure which teacher teaches which subject in each class section.
                </p>
              </div>

              {/* Tab Selector */}
              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200/60 dark:border-slate-700/60">
                <button
                  type="button"
                  onClick={() => setHubTab("class-allocation")}
                  className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
                    hubTab === "class-allocation"
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <School size={14} />
                  In Class Sections: Who Teaches What
                </button>
                <button
                  type="button"
                  onClick={() => setHubTab("teacher-subjects")}
                  className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
                    hubTab === "teacher-subjects"
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <BookOpen size={14} />
                  Assign Subjects to Teacher
                </button>
              </div>
            </div>

            {/* TAB 1: In Class Sections: Who Teaches What Subject */}
            {hubTab === "class-allocation" && (
              <div className="mt-6 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-100 dark:border-slate-700/60">
                  <div className="flex items-center gap-3">
                    <label htmlFor="hub-class-select" className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      Select Class Section
                    </label>
                    <select
                      id="hub-class-select"
                      value={selectedClassId}
                      onChange={(e) => setSelectedClassId(e.target.value)}
                      className="w-full min-w-0 max-w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    >
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.standard} - {c.section} {c.class_teacher_name ? `(Mentor: ${c.class_teacher_name})` : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleOpenAllocModal}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-500 shadow-emerald-600/25 transition-colors"
                    >
                      <Plus size={14} />
                      Assign Teacher to Subject
                    </button>
                    <Link
                      to="/management/classes?tab=allocations"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                    >
                      <span>Full Matrix</span>
                      <ArrowUpRight size={13} />
                    </Link>
                  </div>
                </div>

                {/* Grid of Subject Teachers for Selected Class */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <span>Assigned Subject Teachers for</span>
                      <span className="rounded-lg bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-100 dark:border-emerald-800">
                        {selectedClass ? `${selectedClass.standard} - ${selectedClass.section}` : "Class"}
                      </span>
                    </h3>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {allocationsForSelectedClass.length} Subjects Assigned
                    </span>
                  </div>

                  {allocationsForSelectedClass.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-8 text-center">
                      <School className="mx-auto text-slate-300 dark:text-slate-600 mb-2" size={32} />
                      <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">No subject teachers assigned yet</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
                        In this class section, no teachers have been assigned to subjects yet. Click below to assign certified teachers.
                      </p>
                      <button
                        type="button"
                        onClick={handleOpenAllocModal}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 shadow-xs shadow-emerald-600/25 transition-colors"
                      >
                        <Plus size={14} /> Assign First Subject Teacher
                      </button>
                    </div>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {allocationsForSelectedClass.map((alloc) => (
                        <div
                          key={alloc.id}
                          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 shadow-xs hover:border-emerald-300 dark:hover:border-emerald-700 transition-all flex flex-col justify-between"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-100 dark:border-emerald-800">
                                <BookOpen size={13} />
                                {alloc.subject_name || "Subject"}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleDeleteAllocation(alloc.id)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 transition-colors"
                                title="Remove Subject Allocation"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>

                            <div className="mt-3 flex items-center gap-3">
                              <div className="size-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-bold text-xs border border-emerald-100 dark:border-emerald-800">
                                {(alloc.teacher_name || "T").charAt(0).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  {alloc.teacher_name || "Assigned Faculty"}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  Subject Instructor
                                </p>
                              </div>
                            </div>
                          </div>

                          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                            <span>Status: <strong className="text-emerald-600 dark:text-emerald-400">Active</strong></span>
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Taught in {selectedClass?.section}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: Assign Subjects to Teachers */}
            {hubTab === "teacher-subjects" && (
              <div className="mt-6 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-100 dark:border-slate-700/60">
                  <div className="flex items-center gap-3">
                    <label htmlFor="hub-teacher-select" className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      Select Faculty Member:
                    </label>
                    <select
                      id="hub-teacher-select"
                      value={selectedTeacherId}
                      onChange={(e) => handleTeacherSelect(e.target.value)}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    >
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.full_name || t.username} ({t.employee_id || "No ID"})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMobileSubjectSheetOpen(true)}
                      disabled={!selectedTeacherId}
                      className="sm:hidden inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-500 shadow-emerald-600/25 transition-colors disabled:opacity-50"
                    >
                      <BookOpen size={14} />
                      <span>Subjects ({teacherSubjectIds.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveTeacherSubjects}
                      disabled={isSavingTeacherSubjects || !selectedTeacherId}
                      className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-500 shadow-emerald-600/25 transition-colors disabled:opacity-50"
                    >
                      <Check size={14} />
                      {isSavingTeacherSubjects ? "Saving…" : "Save Assigned Subjects"}
                    </button>
                    <Link
                      to="/management/classes?tab=faculty-subjects"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                    >
                      <span>All Teachers</span>
                      <ArrowUpRight size={13} />
                    </Link>
                  </div>
                </div>

                {selectedTeacher && (
                  <div className="hidden sm:block rounded-2xl border border-slate-200 dark:border-slate-800 p-5 bg-white dark:bg-slate-900">
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          Subjects Authorized for {selectedTeacher.full_name || selectedTeacher.username}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Select the curriculum subjects this educator is certified to teach in any class section.
                        </p>
                      </div>
                      <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-100 dark:border-emerald-800">
                        {teacherSubjectIds.length} Selected
                      </span>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                      {subjects.map((sub) => {
                        const isChecked = teacherSubjectIds.includes(sub.id);
                        return (
                          <button
                            type="button"
                            key={sub.id}
                            onClick={() => handleToggleSubjectForTeacher(sub.id)}
                            className={`flex items-center justify-between p-3 rounded-xl border text-left transition-all ${
                              isChecked
                                ? "border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 font-semibold shadow-xs"
                                : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600"
                            }`}
                          >
                            <div className="min-w-0 pr-2">
                              <p className="text-xs truncate">{sub.name}</p>
                              {sub.code && <p className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">{sub.code}</p>}
                            </div>
                            <span
                              className={`size-5 rounded-md flex items-center justify-center text-xs shrink-0 ${
                                isChecked
                                  ? "bg-emerald-600 text-white"
                                  : "border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-700"
                              }`}
                            >
                              {isChecked && <Check size={13} />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Quick Action Modal: Assign Teacher to Class Subject */}
          {isAllocModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
              <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-100 dark:border-slate-800 text-slate-900 dark:text-white">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="flex size-8 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-emerald-600/30">
                      <UserCheck size={18} />
                    </span>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      Assign Subject Teacher
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsAllocModalOpen(false)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                  >
                    <X size={18} />
                  </button>
                </div>

                <form onSubmit={handleCreateAllocation} className="mt-4 space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Class Section
                    </label>
                    <select
                      value={allocForm.class_section}
                      onChange={(e) => setAllocForm((prev) => ({ ...prev, class_section: e.target.value }))}
                      required
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    >
                      <option value="">Select Class Section</option>
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.standard} - {c.section}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Subject
                    </label>
                    <select
                      value={allocForm.subject}
                      onChange={(e) => handleModalSubjectChange(e.target.value)}
                      required
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    >
                      <option value="">Select Curriculum Subject</option>
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.code || "Code"})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Assigned Faculty (Only Certified Teachers)
                    </label>
                    <select
                      value={allocForm.teacher}
                      onChange={(e) => setAllocForm((prev) => ({ ...prev, teacher: e.target.value }))}
                      required
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    >
                      <option value="">
                        {allocForm.subject
                          ? eligibleTeachersForModalSubject.length === 0
                            ? "No teachers certified for this subject"
                            : "Select Certified Teacher"
                          : "First Select Subject"}
                      </option>
                      {eligibleTeachersForModalSubject.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.full_name || t.username}
                        </option>
                      ))}
                    </select>
                    {allocForm.subject && eligibleTeachersForModalSubject.length === 0 && (
                      <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                        Notice: No faculty is currently assigned to teach this subject. Please assign this subject to a teacher first.
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setIsAllocModalOpen(false)}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isAllocating || !allocForm.subject || !allocForm.teacher}
                      className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-500 shadow-emerald-600/25 disabled:opacity-50 transition-colors"
                    >
                      {isAllocating ? "Assigning…" : "Confirm Allocation"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          <SectionDivider />

          {/* Notice Board */}
          <div className="gsap-reveal rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 p-3 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-800">
                  <Megaphone size={24} />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    Campus Circulars & Official Notices
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Broadcasted notices to faculty, students, and institutional bodies.
                  </p>
                </div>
              </div>
              <Link
                to="/notices"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
              >
                <span>View All Notices</span>
                <ChevronRight size={14} />
              </Link>
            </div>

            <div className="mt-4">
              {notices.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400 dark:text-slate-500">
                  No active circulars at this moment.
                </p>
              ) : (
                <div className="gsap-stagger-group grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {notices.slice(0, 3).map((notice) => (
                    <div
                      key={notice.id}
                      className="gsap-stagger-item rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-4 hover:bg-slate-100/60 dark:hover:bg-slate-800 transition-colors"
                    >
                      <span className="rounded-md bg-emerald-100 dark:bg-emerald-950/80 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300 border border-emerald-200/50 dark:border-emerald-800/50">
                        Notice #{notice.id}
                      </span>
                      <h4 className="mt-2 text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                        {notice.title}
                      </h4>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                        {notice.description}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </main>
        <DashboardFooter role={userRole} />
      </div>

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

            <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-2">
              {subjects.map((sub) => {
                const isChecked = teacherSubjectIds.includes(sub.id);
                return (
                  <button
                    type="button"
                    key={sub.id}
                    onClick={() => handleToggleSubjectForTeacher(sub.id)}
                    className={`touch-manipulation w-full flex items-center justify-between p-3 rounded-xl border text-left transition-all ${
                      isChecked
                        ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 font-semibold shadow-xs"
                        : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-200"
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <p className="text-xs font-bold truncate">{sub.name}</p>
                      {sub.code && (
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">
                          {sub.code}
                        </p>
                      )}
                    </div>
                    <span
                      className={`size-5 rounded-md flex items-center justify-center text-xs shrink-0 ${
                        isChecked
                          ? "bg-emerald-600 text-white"
                          : "border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-700"
                      }`}
                    >
                      {isChecked && <Check size={13} />}
                    </span>
                  </button>
                );
              })}
            </div>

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
                onClick={handleSaveTeacherSubjects}
                disabled={isSavingTeacherSubjects || !selectedTeacherId}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-600/25 hover:bg-emerald-500 disabled:opacity-50"
              >
                <Check size={15} />
                <span>{isSavingTeacherSubjects ? "Saving…" : "Save Subjects"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
