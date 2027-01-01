import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  User,
  Mail,
  Phone,
  MapPin,
  Calendar,
  Shield,
  Briefcase,
  GraduationCap,
  School,
  Lock,
  Save,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Heart,
  Users,
  Edit2,
  Sparkles,
  UserCheck,
  UserX,
  ArrowLeft,
  KeyRound,
  Eye,
  EyeOff,
} from "lucide-react";
import { toast } from "sonner";
import { confirmWithToast } from "../../services/confirmToast";
import api from "../../services/api";
import Sidebar from "../../components/Sidebar";
import DashboardHeader from "../../components/DashboardHeader";
import { Card, Badge, LoadingSpinner } from "../../components/UIComponents";
import defaultBoyAvatar from "../../assets/default-boy-avatar.jpg";

export default function ProfilePage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const targetUserId = searchParams.get("userId") || searchParams.get("id");
  const isManagingTarget = Boolean(targetUserId);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isTogglingStatus, setIsTogglingStatus] = useState(false);
  const [activeTab, setActiveTab] = useState(isManagingTarget ? "edit" : "overview"); // 'overview' | 'edit' | 'security'

  // Change Password State
  const [pwForm, setPwForm] = useState({
    current_password: "",
    new_password: "",
    confirm_password: "",
  });
  const [savingPassword, setSavingPassword] = useState(false);
  const [showPw, setShowPw] = useState({ current: false, next: false, confirm: false });

  const [profile, setProfile] = useState(null);
  const [failedPhotoUrl, setFailedPhotoUrl] = useState("");
  const [editForm, setEditForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    contact_number: "",
    emergency_contact_number: "",
    address: "",
    father_name: "",
    mother_name: "",
    blood_group: "",
    gender: "",
    dob: "",
    qualification: "",
    year_of_experience: "",
  });

  const currentRole = (localStorage.getItem("role") || sessionStorage.getItem("role") || "MANAGEMENT").toUpperCase();
  const isPrincipalAccount =
    currentRole === "PRINCIPAL" || (profile?.role || "").toUpperCase() === "PRINCIPAL";

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      let data;
      if (isManagingTarget) {
        const res = await api.get(`/users/staff/${targetUserId}/profile/`);
        data = res.data;
      } else {
        // Try universal profile endpoint first, fallback to role-specific
        let res;
        try {
          res = await api.get("/users/profile/");
        } catch (e) {
          if (currentRole === "TEACHER") {
            res = await api.get("/teacher/myprofile/");
          } else if (currentRole === "STUDENT") {
            res = await api.get("/student/myprofile/");
          } else {
            res = await api.get("/management/profile/");
          }
        }
        data = res.data;
      }

      setProfile(data);

      setEditForm({
        first_name: data.first_name || "",
        last_name: data.last_name || "",
        email: data.email || "",
        contact_number: data.contact_number || "",
        emergency_contact_number: data.emergency_contact_number || "",
        address: data.address || "",
        father_name: data.father_name || "",
        mother_name: data.mother_name || "",
        blood_group: data.blood_group || "",
        gender: data.gender || "",
        dob: data.dob || "",
        qualification: data.qualification || "",
        year_of_experience: data.year_of_experience !== undefined ? String(data.year_of_experience) : "",
      });
    } catch (err) {
      toast.error(isManagingTarget ? "Could not load target user profile." : "Could not load user profile.");
    } finally {
      setLoading(false);
    }
  }, [currentRole, isManagingTarget, targetUserId]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleToggleAccountStatus = () => {
    if (!targetUserId) return;

    const performToggle = async () => {
      setIsTogglingStatus(true);
      try {
        const res = await api.post(`/users/staff/${targetUserId}/toggle-active/`);
        const newActive = res.data?.is_active ?? !profile?.is_active;
        setProfile((prev) => ({
          ...prev,
          is_active: newActive,
        }));
        toast.success(res.data?.message || `Account ${newActive ? "activated" : "deactivated"} successfully!`);
      } catch (err) {
        toast.error(err.response?.data?.detail || "Failed to update account status.");
      } finally {
        setIsTogglingStatus(false);
      }
    };

    if (profile?.is_active !== false) {
      confirmWithToast(
        `Are you sure you want to deactivate account "${displayName}"?`,
        performToggle,
        {
          confirmText: "Deactivate",
          description: "This user will lose access to school portals until reactivated.",
        }
      );
    } else {
      performToggle();
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();

    if (!isManagingTarget) {
      toast.info("Self-service profile modification is restricted under institutional governance. Contact your administrative management to request updates.");
      return;
    }

    const trimmedEmail = editForm.email.trim();
    if (trimmedEmail && !trimmedEmail.toLowerCase().endsWith("@drishya.edu")) {
      toast.error("Email must end with @drishya.edu (e.g., name@drishya.edu).");
      return;
    }

    setIsSaving(true);

    try {
      const payload = {
        first_name: editForm.first_name.trim(),
        last_name: editForm.last_name.trim(),
        email: editForm.email.trim(),
        contact_number: editForm.contact_number.trim(),
        address: editForm.address.trim(),
        father_name: editForm.father_name.trim(),
        mother_name: editForm.mother_name.trim(),
        blood_group: editForm.blood_group,
        gender: editForm.gender,
        dob: editForm.dob || null,
      };

      if (profile?.role === "STUDENT") {
        payload.emergency_contact_number = editForm.emergency_contact_number.trim();
      }

      if (profile?.role === "TEACHER" || profile?.role === "MANAGEMENT" || profile?.role === "LIBRARIAN") {
        if (editForm.qualification) payload.qualification = editForm.qualification.trim();
        if (editForm.year_of_experience) payload.year_of_experience = Number(editForm.year_of_experience);
      }

      const res = await api.patch(`/users/staff/${targetUserId}/profile/`, payload);

      toast.success("Profile updated successfully!");
      if (res?.data) {
        setProfile((prev) => ({
          ...prev,
          ...res.data,
          first_name: payload.first_name,
          last_name: payload.last_name,
          email: payload.email,
        }));
      }
      setActiveTab("overview");
    } catch (err) {
      const detail = err.response?.data?.detail || err.response?.data?.email?.[0] || "Failed to update profile details.";
      toast.error(detail);
    } finally {
      setIsSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (pwForm.new_password !== pwForm.confirm_password) {
      toast.error("New passwords do not match.");
      return;
    }
    setSavingPassword(true);
    try {
      const res = await api.post("/users/change-password/", pwForm);
      toast.success(res.data?.message || "Password changed! A security alert has been emailed.");
      setPwForm({ current_password: "", new_password: "", confirm_password: "" });
      setActiveTab("overview");
    } catch (err) {
      const errData = err.response?.data || {};
      const msg =
        errData.current_password?.[0] ||
        errData.new_password?.[0] ||
        errData.confirm_password?.[0] ||
        errData.detail ||
        "Failed to change password.";
      toast.error(msg);
    } finally {
      setSavingPassword(false);
    }
  };

  const role = profile?.role || currentRole;
  const displayName = profile?.full_name || [profile?.first_name, profile?.last_name].filter(Boolean).join(" ") || profile?.username || "User";
  const idNumber = profile?.employee_id || profile?.admission_number || "ID-2026";
  const isActive = profile?.is_active !== false;
  const rawPhoto = typeof profile?.profile_picture === "string" ? profile.profile_picture.trim() : "";
  const resolvedPhotoUrl = rawPhoto
    ? /^https?:\/\/|^data:/i.test(rawPhoto)
      ? rawPhoto
      : `${(api.defaults.baseURL || "").replace(/\/$/, "")}/${rawPhoto.replace(/^\/+/, "")}`
    : defaultBoyAvatar;
  const avatarSrc = failedPhotoUrl === resolvedPhotoUrl ? defaultBoyAvatar : resolvedPhotoUrl;

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      <Sidebar role={role} isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 min-w-0 flex flex-col">
        <DashboardHeader
          title={isManagingTarget ? "Institutional Profile Management" : "Account & Profile Settings"}
          subtitle={
            isManagingTarget
              ? `Authorized governance: Managing credentials and records for ${displayName}.`
              : "View institutional records and update your personal contact details."
          }
          onOpenSidebar={() => setSidebarOpen(true)}
          actions={
            <div className="flex items-center gap-2">
              {isManagingTarget && (
                <Link
                  to={currentRole === "PRINCIPAL" ? "/principal/dashboard" : "/management/dashboard"}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 transition-colors"
                >
                  <ArrowLeft size={13} />
                  <span>Dashboard</span>
                </Link>
              )}
              <button
                type="button"
                onClick={loadProfile}
                className="flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 transition-colors"
                title="Refresh"
              >
                <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
              </button>
            </div>
          }
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-5xl mx-auto w-full">
          {loading ? (
            <LoadingSpinner text="Loading profile records..." />
          ) : (
            <>
              {/* Profile Hero Header Card */}
              <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                {/* Decorative background glow */}
                <div className="absolute -right-16 -top-16 size-64 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />

                <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                  <div className="flex items-center gap-4 sm:gap-5">
                    <div className="size-18 sm:size-20 shrink-0 overflow-hidden rounded-2xl border-2 border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 shadow-lg shadow-emerald-500/20">
                      <img
                        src={avatarSrc}
                        alt={`${displayName} profile photo`}
                        onError={() => {
                          if (avatarSrc !== defaultBoyAvatar) {
                            setFailedPhotoUrl(resolvedPhotoUrl);
                          }
                        }}
                        className="size-full object-cover object-center"
                      />
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                          {displayName}
                        </h2>
                        <Badge variant="emerald">{role}</Badge>
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                          isActive
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-800"
                            : "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-400 dark:border-rose-800"
                        }`}>
                          <span className={`size-1.5 rounded-full ${isActive ? "bg-emerald-500" : "bg-rose-500"}`} />
                          {isActive ? "Active Account" : "Deactivated"}
                        </span>
                      </div>

                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono">
                        @{profile?.username} • {idNumber}
                      </p>

                      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                        {profile?.email && (
                          <span className="flex items-center gap-1.5">
                            <Mail size={13} className="text-slate-400" />
                            {profile.email}
                          </span>
                        )}
                        {profile?.contact_number && (
                          <span className="flex items-center gap-1.5">
                            <Phone size={13} className="text-slate-400" />
                            {profile.contact_number}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Mode switcher tabs & Hierarchy Actions */}
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 self-start sm:self-center">
                    {isManagingTarget && (
                      <button
                        type="button"
                        onClick={handleToggleAccountStatus}
                        disabled={isTogglingStatus}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          isActive
                            ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300"
                            : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
                        }`}
                      >
                        {isActive ? <UserX size={14} /> : <UserCheck size={14} />}
                        <span>{isActive ? "Deactivate User" : "Activate User"}</span>
                      </button>
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab("overview")}
                        className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                          activeTab === "overview"
                            ? "bg-emerald-600 text-white shadow-xs"
                            : "border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        Overview
                      </button>

                      {!isManagingTarget && !isPrincipalAccount && (
                        <button
                          type="button"
                          onClick={() => setActiveTab("security")}
                          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            activeTab === "security"
                              ? "bg-emerald-600 text-white shadow-xs"
                              : "border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 dark:border-slate-800 dark:bg-slate-800 hover:dark:bg-slate-700 dark:text-slate-300"
                          }`}
                        >
                          <KeyRound size={13} />
                          <span>Change Password</span>
                        </button>
                      )}

                      {isManagingTarget && (
                        <button
                          type="button"
                          onClick={() => setActiveTab("edit")}
                          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                            activeTab === "edit"
                              ? "bg-emerald-600 text-white shadow-xs"
                              : "border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          Edit Profile
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* TAB 1: OVERVIEW */}
              {activeTab === "overview" && (
                <div className="grid gap-6 md:grid-cols-2">
                  {/* Institutional Information (Read Only) */}
                  <Card>
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
                      <div className="flex items-center gap-2">
                        <Shield size={16} className="text-emerald-600 dark:text-emerald-400" />
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          Institutional Record
                        </h3>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[10px] text-slate-400 font-semibold">
                        <Lock size={11} />
                        Managed by Admin
                      </span>
                    </div>

                    <div className="space-y-3.5 text-xs">
                      <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                        <span className="text-slate-500 dark:text-slate-400">Institutional Role</span>
                        <span className="font-bold text-slate-900 dark:text-white">{role}</span>
                      </div>

                      <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                        <span className="text-slate-500 dark:text-slate-400">Username</span>
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                          {profile?.username}
                        </span>
                      </div>

                      <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                        <span className="text-slate-500 dark:text-slate-400">
                          {role === "STUDENT" ? "Admission Number" : "Employee ID"}
                        </span>
                        <span className="font-mono font-bold text-slate-900 dark:text-white">
                          {idNumber}
                        </span>
                      </div>

                      {role === "STUDENT" && (
                        <>
                          <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                            <span className="text-slate-500 dark:text-slate-400">Class Section</span>
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">
                              {profile?.class_section_name || "Unassigned"}
                            </span>
                          </div>
                          <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                            <span className="text-slate-500 dark:text-slate-400">Admission Date</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {profile?.admission_date || "2026-04-01"}
                            </span>
                          </div>
                        </>
                      )}

                      {role === "TEACHER" && (
                        <>
                          <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                            <span className="text-slate-500 dark:text-slate-400">Qualification</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {profile?.qualification || "Faculty Specialist"}
                            </span>
                          </div>
                          <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                            <span className="text-slate-500 dark:text-slate-400">Teaching Experience</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {profile?.year_of_experience || 0} Years
                            </span>
                          </div>
                          <div className="py-1">
                            <span className="text-slate-500 dark:text-slate-400 block mb-1.5">
                              Authorized Curriculum Subjects
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {profile?.assigned_subjects?.map((s) => (
                                <Badge key={s.id} variant="emerald">
                                  {s.name}
                                </Badge>
                              ))}
                              {(!profile?.assigned_subjects || profile.assigned_subjects.length === 0) && (
                                <span className="text-slate-400 italic">No assigned subjects</span>
                              )}
                            </div>
                          </div>
                        </>
                      )}

                      {role === "MANAGEMENT" && (
                        <>
                          <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                            <span className="text-slate-500 dark:text-slate-400">Management Level</span>
                            <span className="font-bold text-slate-900 dark:text-white">
                              {profile?.management_level || "STAFF"}
                            </span>
                          </div>
                          <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                            <span className="text-slate-500 dark:text-slate-400">Joining Date</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {profile?.joining_date || "2026-01-01"}
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  </Card>

                  {/* Personal & Contact Information */}
                  <Card>
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
                      <div className="flex items-center gap-2">
                        <User size={16} className="text-emerald-600 dark:text-emerald-400" />
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          Personal Details
                        </h3>
                      </div>
                      
                    </div>

                    <div className="space-y-3.5 text-xs">
                      <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                        <span className="text-slate-500 dark:text-slate-400">Contact Number</span>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {profile?.contact_number || "Not provided"}
                        </span>
                      </div>

                      {role === "STUDENT" && (
                        <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                          <span className="text-slate-500 dark:text-slate-400">Emergency Contact</span>
                          <span className="font-semibold text-rose-600 dark:text-rose-400">
                            {profile?.emergency_contact_number || "Not provided"}
                          </span>
                        </div>
                      )}

                      <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                        <span className="text-slate-500 dark:text-slate-400">Email Address</span>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {profile?.email || "Not provided"}
                        </span>
                      </div>

                      <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                        <span className="text-slate-500 dark:text-slate-400">Blood Group</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {profile?.blood_group || "Not specified"}
                        </span>
                      </div>

                      <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                        <span className="text-slate-500 dark:text-slate-400">Gender</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {profile?.gender || "Not specified"}
                        </span>
                      </div>

                      <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                        <span className="text-slate-500 dark:text-slate-400">Date of Birth</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {profile?.dob || "Not specified"}
                        </span>
                      </div>

                      <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                        <span className="text-slate-500 dark:text-slate-400">Father's Name</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {profile?.father_name || "—"}
                        </span>
                      </div>

                      <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                        <span className="text-slate-500 dark:text-slate-400">Mother's Name</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {profile?.mother_name || "—"}
                        </span>
                      </div>

                      <div className="py-1">
                        <span className="text-slate-500 dark:text-slate-400 block mb-1">
                          Residential Address
                        </span>
                        <p className="text-slate-800 dark:text-slate-200">
                          {profile?.address || "No address on file."}
                        </p>
                      </div>
                    </div>
                  </Card>
                </div>
              )}

              {/* TAB 2: EDIT DETAILS FORM */}
              {activeTab === "edit" && (
                <Card>
                  <form onSubmit={handleSaveProfile} className="space-y-6">
                    <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        {isManagingTarget ? `Edit Profile: ${displayName}` : "Profile Details"}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {isManagingTarget
                          ? "Authorized administrative update of member personal and academic records."
                          : "View your verified personal details and contact numbers."}
                      </p>
                    </div>

                    {!isManagingTarget && (
                      <div className="flex items-start gap-3 p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200">
                        <AlertCircle className="size-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                        <div className="text-xs">
                          <strong className="block font-bold">Institutional Governance Notice</strong>
                          <span>In accordance with school policy, your profile records are managed by your supervisory administration. Direct self-service modifications are restricted to maintain official record integrity.</span>
                        </div>
                      </div>
                    )}

                    {/* Section 1: Name & Contact */}
                    <div>
                      <h4 className="text-xs font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider mb-3">
                        Name & Contact Information
                      </h4>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            First Name
                          </label>
                          <input
                            type="text"
                            value={editForm.first_name}
                            onChange={(e) => setEditForm({ ...editForm, first_name: e.target.value })}
                            placeholder="First Name"
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-800 dark:text-slate-100 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            Last Name
                          </label>
                          <input
                            type="text"
                            value={editForm.last_name}
                            onChange={(e) => setEditForm({ ...editForm, last_name: e.target.value })}
                            placeholder="Last Name"
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-800 dark:text-slate-100 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            Email Address
                          </label>
                          <input
                            type="email"
                            value={editForm.email}
                            onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                            placeholder="name@drishya.edu"
                            className={`w-full rounded-xl border bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-800 dark:text-slate-100 outline-none transition focus:ring-2 ${
                              editForm.email.trim() && !editForm.email.trim().toLowerCase().endsWith("@drishya.edu")
                                ? "border-rose-400 dark:border-rose-600 focus:border-rose-500 focus:ring-rose-500/20"
                                : "border-slate-200 dark:border-slate-700 focus:border-emerald-500 focus:ring-emerald-500/20"
                            }`}
                          />
                          {editForm.email.trim() && !editForm.email.trim().toLowerCase().endsWith("@drishya.edu") && (
                            <p className="mt-1 text-[11px] font-medium text-rose-500">
                              Email must end with @drishya.edu (e.g., name@drishya.edu).
                            </p>
                          )}
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            Phone / Contact Number
                          </label>
                          <input
                            type="tel"
                            value={editForm.contact_number}
                            onChange={(e) => setEditForm({ ...editForm, contact_number: e.target.value })}
                            placeholder="+1 (555) 000-0000"
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-800 dark:text-slate-100 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                          />
                        </div>

                        {role === "STUDENT" && (
                          <div className="sm:col-span-2">
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                              Emergency Contact Number
                            </label>
                            <input
                              type="tel"
                              value={editForm.emergency_contact_number}
                              onChange={(e) =>
                                setEditForm({ ...editForm, emergency_contact_number: e.target.value })
                              }
                              placeholder="Parent / Guardian Emergency Phone"
                              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-800 dark:text-slate-100 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                            />
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Section 2: Bio & Personal */}
                    <div className="border-t border-slate-100 dark:border-slate-800 pt-5">
                      <h4 className="text-xs font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider mb-3">
                        Biographical & Family
                      </h4>
                      <div className="grid gap-4 sm:grid-cols-3">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            Blood Group
                          </label>
                          <select
                            value={editForm.blood_group}
                            onChange={(e) => setEditForm({ ...editForm, blood_group: e.target.value })}
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-800 dark:text-slate-100 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                          >
                            <option value="">-- Select Blood Group --</option>
                            <option value="A+">A+</option>
                            <option value="A-">A-</option>
                            <option value="B+">B+</option>
                            <option value="B-">B-</option>
                            <option value="O+">O+</option>
                            <option value="O-">O-</option>
                            <option value="AB+">AB+</option>
                            <option value="AB-">AB-</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            Gender
                          </label>
                          <select
                            value={editForm.gender}
                            onChange={(e) => setEditForm({ ...editForm, gender: e.target.value })}
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-800 dark:text-slate-100 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                          >
                            <option value="">-- Select Gender --</option>
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                            <option value="Other">Other</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            Date of Birth
                          </label>
                          <input
                            type="date"
                            value={editForm.dob}
                            onChange={(e) => setEditForm({ ...editForm, dob: e.target.value })}
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-800 dark:text-slate-100 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            Father's Name
                          </label>
                          <input
                            type="text"
                            value={editForm.father_name}
                            onChange={(e) => setEditForm({ ...editForm, father_name: e.target.value })}
                            placeholder="Father's full name"
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-800 dark:text-slate-100 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            Mother's Name
                          </label>
                          <input
                            type="text"
                            value={editForm.mother_name}
                            onChange={(e) => setEditForm({ ...editForm, mother_name: e.target.value })}
                            placeholder="Mother's full name"
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-800 dark:text-slate-100 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                          />
                        </div>

                        {(role === "TEACHER" || role === "MANAGEMENT") && (
                          <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                              Qualification
                            </label>
                            <input
                              type="text"
                              value={editForm.qualification}
                              onChange={(e) => setEditForm({ ...editForm, qualification: e.target.value })}
                              placeholder="e.g. M.Sc, B.Ed, Ph.D"
                              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-800 dark:text-slate-100 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                            />
                          </div>
                        )}
                      </div>

                      <div className="mt-4">
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Residential Address
                        </label>
                        <textarea
                          rows={3}
                          value={editForm.address}
                          onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                          placeholder="Street address, apartment, city, state, postal code"
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-800 dark:text-slate-100 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                        />
                      </div>
                    </div>

                    {/* Submit Bar */}
                    <div className="flex items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                      <div>
                        {!isManagingTarget && (
                          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            🔒 Record edits managed by supervisory leadership
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setActiveTab("overview")}
                          className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
                        >
                          {isManagingTarget ? "Cancel" : "Back to Overview"}
                        </button>
                        {!isManagingTarget && !isPrincipalAccount && (
                        <button
                          type="button"
                          onClick={() => setActiveTab("security")}
                          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            activeTab === "security"
                              ? "bg-emerald-600 text-white shadow-xs"
                              : "border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          <KeyRound size={13} />
                          <span>Change Password</span>
                        </button>
                      )}

                      {isManagingTarget && (
                          <button
                            type="submit"
                            disabled={isSaving}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-md shadow-emerald-600/25 hover:bg-emerald-500 disabled:opacity-50 transition-colors cursor-pointer"
                          >
                            <Save size={14} />
                            <span>{isSaving ? "Saving changes..." : "Save Profile Details"}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </form>
                </Card>
              )}

              {activeTab === "security" && !isManagingTarget && isPrincipalAccount && (
                <Card>
                  <div className="flex items-center gap-3 text-amber-700 dark:text-amber-300">
                    <Lock size={18} />
                    <p className="text-xs sm:text-sm font-semibold">
                      Password changes are locked for the public Principal demonstration account.
                    </p>
                  </div>
                </Card>
              )}

              {activeTab === "security" && !isManagingTarget && !isPrincipalAccount && (
                <Card>
                  <div className="mb-5 flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                    <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                      <KeyRound size={18} />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Change Account Password
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Update your login password and receive an automatic confirmation email.
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleChangePassword} className="max-w-md space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Current Password *
                      </label>
                      <div className="relative flex items-center">
                        <input
                          type={showPw.current ? "text" : "password"}
                          required
                          autoComplete="current-password"
                          value={pwForm.current_password}
                          onChange={(e) => setPwForm({ ...pwForm, current_password: e.target.value })}
                          placeholder="Enter current password"
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 pr-10 text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPw((p) => ({ ...p, current: !p.current }))}
                          className="absolute right-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        >
                          {showPw.current ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        New Password *
                      </label>
                      <div className="relative flex items-center">
                        <input
                          type={showPw.next ? "text" : "password"}
                          required
                          autoComplete="new-password"
                          value={pwForm.new_password}
                          onChange={(e) => setPwForm({ ...pwForm, new_password: e.target.value })}
                          placeholder="Minimum 8 characters"
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 pr-10 text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPw((p) => ({ ...p, next: !p.next }))}
                          className="absolute right-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        >
                          {showPw.next ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Confirm New Password *
                      </label>
                      <div className="relative flex items-center">
                        <input
                          type={showPw.confirm ? "text" : "password"}
                          required
                          autoComplete="new-password"
                          value={pwForm.confirm_password}
                          onChange={(e) => setPwForm({ ...pwForm, confirm_password: e.target.value })}
                          placeholder="Re-enter new password"
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 pr-10 text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPw((p) => ({ ...p, confirm: !p.confirm }))}
                          className="absolute right-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        >
                          {showPw.confirm ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 pt-2">
                      <button
                        type="submit"
                        disabled={savingPassword}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-600/25 hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                      >
                        <Lock size={14} />
                        <span>{savingPassword ? "Updating..." : "Update Password"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab("overview")}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                </Card>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
