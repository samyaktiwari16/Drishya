import { useState, useMemo, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  BriefcaseBusiness,
  ArrowLeft,
  Users,
  Menu,
  CheckCircle2,
  ShieldCheck,
  BookOpen,
  Library,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import api from "../../services/api";
import AccountDetails from "../../commonform/AccountDetail";
import PersonalDetails from "../../commonform/PersonalDetail";
import ProfessionalDetails from "../../commonform/ProfessionalDetail";
import Sidebar from "../../components/Sidebar";
import ThemeToggle from "../../components/ThemeToggle";
import Dropdown from "../../components/Dropdown";

const initialForm = {
  role: "TEACHER",
  username: "",
  email: "",
  password: "",
  password1: "",
  password2: "",
  first_name: "",
  last_name: "",
  contact_number: "",
  blood_group: "",
  gender: "",
  dob: "",
  father_name: "",
  mother_name: "",
  address: "",
  joining_date: "",
  employee_id: "",
  year_of_experience: "",
  qualification: "",
  profile_picture: null,
};

export default function TeacherRegistration() {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const currentUserRole = (
    localStorage.getItem("role") ||
    sessionStorage.getItem("role") ||
    "MANAGEMENT"
  ).toUpperCase();

  const currentManagementLevel = (
    localStorage.getItem("management_level") ||
    sessionStorage.getItem("management_level") ||
    ""
  ).toUpperCase();

  const isPrincipal = currentUserRole === "PRINCIPAL";
  const isHeadManagement = currentUserRole === "MANAGEMENT" && currentManagementLevel === "HEAD";
  const isManagementStaff = currentUserRole === "MANAGEMENT" && currentManagementLevel !== "HEAD";

  // Determine allowed registration choices based on user role hierarchy:
  // - Principal creates Head Management ONLY
  // - Head Management creates Management Staff, Teacher & Librarian
  // - Management Staff creates Teacher & Librarian
  const roleOptions = useMemo(() => {
    if (isPrincipal) {
      return [
        {
          value: "MANAGEMENT_HEAD",
          label: "Head Management",
          sublabel: "Full school operations & administrative authority",
          badge: "Principal Action Only",
        },
      ];
    }

    if (isHeadManagement) {
      return [
        {
          value: "MANAGEMENT_STAFF",
          label: "Management Staff",
          sublabel: "Office administration & institutional support personnel",
          badge: "Head Management",
        },
        {
          value: "TEACHER",
          label: "Teacher / Faculty",
          sublabel: "Academic educator & classroom instruction",
          badge: "Faculty",
        },
        {
          value: "LIBRARIAN",
          label: "Librarian",
          sublabel: "Library resources, catalog & borrower records",
          badge: "Library Head",
        },
      ];
    }

    // Default: Management Staff creates Teachers and Librarians
    return [
      {
        value: "TEACHER",
        label: "Teacher / Faculty",
        sublabel: "Academic educator & classroom instruction",
        badge: "Faculty",
      },
      {
        value: "LIBRARIAN",
        label: "Librarian",
        sublabel: "Library resources, catalog & borrower records",
        badge: "Library Head",
      },
    ];
  }, [isPrincipal, isHeadManagement]);

  // Set default role according to current authorization
  useEffect(() => {
    const validValues = roleOptions.map((o) => o.value);
    if (!validValues.includes(form.role)) {
      setForm((prev) => ({ ...prev, role: validValues[0] || "TEACHER" }));
    }
  }, [roleOptions]);

  const handleChange = (event) => {
    const { name, value, files } = event.target;

    setForm((previous) => {
      const updated = {
        ...previous,
        [name]: name === "profile_picture" ? files?.[0] ?? null : value,
      };
      if (name === "password1") {
        updated.password = value;
      }
      return updated;
    });

    setErrors((previous) => ({
      ...previous,
      [name]: undefined,
      ...(name === "password1" || name === "password2"
        ? { password: undefined, password1: undefined, password2: undefined }
        : {}),
    }));
  };

  const handleRoleChange = (selectedRole) => {
    setForm((prev) => ({ ...prev, role: selectedRole }));
    setErrors((prev) => ({ ...prev, role: undefined }));
  };

  const showError = (name) => {
    const error = errors[name];
    if (!error) return null;
    return (
      <p className="mt-1 text-xs text-rose-500 font-medium">
        {Array.isArray(error) ? error.join(" ") : String(error)}
      </p>
    );
  };

  const roleMeta = useMemo(() => {
    switch (form.role) {
      case "MANAGEMENT_HEAD":
        return {
          title: "Appoint Head Management",
          subtitle: "Principal Executive Authority: Appoint institutional Head Management",
          btnLabel: "Appoint Head Management",
          icon: ShieldCheck,
          accent: "text-amber-600 bg-amber-50 dark:bg-amber-950/40 border-amber-200",
        };
      case "MANAGEMENT_STAFF":
        return {
          title: "Appoint Management Staff",
          subtitle: "Head Management Authority: Onboard institutional management staff",
          btnLabel: "Appoint Management Staff",
          icon: BriefcaseBusiness,
          accent: "text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300",
        };
      case "LIBRARIAN":
        return {
          title: "Register Institutional Librarian",
          subtitle: "Management Authority: Appoint librarian to oversee library catalogue & lending",
          btnLabel: "Register Librarian",
          icon: Library,
          accent: "text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300",
        };
      default:
        return {
          title: "Register Teacher / Faculty",
          subtitle: "Management Authority: Onboard classroom educator and assign teaching credentials",
          btnLabel: "Register Faculty Member",
          icon: Users,
          accent: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300",
        };
    }
  }, [form.role]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setErrors({});

    const email = (form.email || "").trim().toLowerCase();
    if (!email.endsWith("@drishya.edu")) {
      setErrors((prev) => ({
        ...prev,
        email: "Email must end with @drishya.edu (e.g., name@drishya.edu).",
      }));
      toast.error("Please use a valid @drishya.edu email address.");
      setLoading(false);
      return;
    }

    const pwd1 = form.password1 || form.password;
    const pwd2 = form.password2;

    if (!pwd1) {
      setErrors((prev) => ({ ...prev, password1: "Password is required." }));
      toast.error("Please enter a password.");
      setLoading(false);
      return;
    }

    if (pwd1.length < 8) {
      setErrors((prev) => ({ ...prev, password1: "Password must be at least 8 characters." }));
      toast.error("Password must be at least 8 characters.");
      setLoading(false);
      return;
    }

    if (pwd1 !== pwd2) {
      setErrors((prev) => ({ ...prev, password2: "Passwords do not match." }));
      toast.error("Passwords do not match. Please ensure both passwords match.");
      setLoading(false);
      return;
    }

    const data = new FormData();
    Object.entries(form).forEach(([key, value]) => {
      if (value !== null && value !== "") {
        data.append(key, value);
      }
    });

    data.set("password", pwd1);
    data.set("password1", pwd1);
    data.set("password2", pwd2);

    try {
      const response = await api.post("/management/register-staff/", data);
      const roleDisplayName = roleOptions.find((r) => r.value === form.role)?.label || "Staff member";
      toast.success(response.data?.message || `${roleDisplayName} registered successfully!`);
      setForm({ ...initialForm, role: form.role });
      navigate(isPrincipal ? "/principal/dashboard" : "/management/dashboard");
    } catch (error) {
      const responseData = error.response?.data;
      if (responseData && typeof responseData === "object") {
        setErrors(responseData);
        toast.error(
          responseData.detail ||
          responseData.email?.[0] ||
          responseData.non_field_errors?.[0] ||
          "Registration failed. Please check the fields below."
        );
      } else {
        toast.error("Unable to register staff member. Please check connection.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-ambient-bg auth-stroke-icons flex min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 transition-colors">
      <Sidebar
        role={currentUserRole}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Top Header */}
        <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 py-4 sm:px-8">
          <div className="mx-auto max-w-5xl flex items-center justify-between gap-4">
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
                to={isPrincipal ? "/principal/dashboard" : "/management/dashboard"}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <ArrowLeft size={16} />
                <span className="hidden sm:inline">Dashboard</span>
              </Link>

              <div>
                <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                  <span>{roleMeta.title}</span>
                  <span className="hidden sm:inline-flex items-center rounded-full bg-emerald-100/70 dark:bg-emerald-950/60 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                    Unified Staff Portal
                  </span>
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 hidden sm:block">
                  {roleMeta.subtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <ThemeToggle compact />
              <Link
                to="/management/subjects"
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Subject Assignment
              </Link>
            </div>
          </div>
        </header>

        {/* Registration Form */}
        <main className="flex-1 p-4 sm:p-8 max-w-5xl w-full mx-auto space-y-6">
          {/* Role Selection Section */}
          <section className="auth-glass-card rounded-3xl border border-slate-200/90 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/70 p-6 sm:p-8 backdrop-blur-md">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-slate-700/70">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-lg shadow-emerald-600/25">
                  <roleMeta.icon size={20} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Designation & Staff Role
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {isPrincipal
                      ? "Principal Authority: Appoint Head Management for institution leadership."
                      : isHeadManagement
                      ? "Head Management Authority: Register Management Staff, teachers, and librarians."
                      : "Management Staff Action: Register classroom teachers and librarians."}
                  </p>
                </div>
              </div>

              {isPrincipal && (
                <span className="inline-flex items-center gap-1.5 self-start md:self-auto rounded-xl bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700 px-3 py-1.5 text-xs font-bold text-amber-900 dark:text-amber-200">
                  <Sparkles size={14} className="text-amber-600" />
                  Principal Authority
                </span>
              )}
              {isHeadManagement && (
                <span className="inline-flex items-center gap-1.5 self-start md:self-auto rounded-xl bg-emerald-100 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-700 px-3 py-1.5 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                  <Sparkles size={14} className="text-emerald-600" />
                  Head Management Authority
                </span>
              )}
              {isManagementStaff && (
                <span className="inline-flex items-center gap-1.5 self-start md:self-auto rounded-xl bg-emerald-100 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-700 px-3 py-1.5 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                  <Sparkles size={14} className="text-emerald-600" />
                  Management Staff Authority
                </span>
              )}
            </div>

            <div className="mt-5 max-w-xl">
              <Dropdown
                label="Appointment Role / Designation"
                required
                value={form.role}
                onChange={handleRoleChange}
                options={roleOptions}
                placeholder="Select staff designation..."
                hint="Determines system access permissions and portal assignment"
                error={errors.role}
              />
            </div>
          </section>

          <form
            onSubmit={handleSubmit}
            encType="multipart/form-data"
            className="space-y-6"
          >
            <AccountDetails
              form={form}
              handleChange={handleChange}
              showError={showError}
            />

            <PersonalDetails
              form={form}
              handleChange={handleChange}
              showError={showError}
            />

            <ProfessionalDetails
              form={form}
              handleChange={handleChange}
              showError={showError}
            />

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-3 pt-4">
              <Link
                to={isPrincipal ? "/principal/dashboard" : "/management/dashboard"}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-5 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-600/25 hover:bg-emerald-500 disabled:opacity-50 transition-all hover:scale-[1.02] cursor-pointer"
              >
                <CheckCircle2 size={16} />
                <span>{loading ? "Registering Staff..." : `Confirm ${roleMeta.btnLabel}`}</span>
              </button>
            </div>
          </form>
        </main>
      </div>
    </div>
  );
}
