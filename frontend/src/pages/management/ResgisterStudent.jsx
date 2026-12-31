import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  GraduationCap,
  ArrowLeft,
  School,
  ImagePlus,
  Menu,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import api from "../../services/api";
import AccountDetails from "../../commonform/AccountDetail";
import PersonalDetails from "../../commonform/PersonalDetail";
import Sidebar from "../../components/Sidebar";
import ThemeToggle from "../../components/ThemeToggle";

const initialForm = {
  username: "",
  email: "",
  password: "",
  password1: "",
  password2: "",
  first_name: "",
  last_name: "",
  contact_number: "",
  emergency_contact_number: "",
  blood_group: "",
  gender: "",
  dob: "",
  father_name: "",
  mother_name: "",
  address: "",
  admission_number: "",
  class_section: "",
  profile_picture: null,
};

function Field({
  label,
  name,
  type = "text",
  value,
  onChange,
  required = false,
  ...props
}) {
  return (
    <div className="min-w-0 space-y-1.5">
      <label
        htmlFor={name}
        className="block text-xs font-bold text-slate-700 dark:text-slate-200"
      >
        {label}
        {required && <span className="ml-1 text-rose-500 dark:text-rose-400">*</span>}
      </label>

      <div className="auth-input-shimmer">
        <input
          id={name}
          name={name}
          type={type}
          value={value ?? ""}
          onChange={onChange}
          required={required}
          className="auth-input-field w-full rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
          {...props}
        />
      </div>
    </div>
  );
}

export default function StudentRegistration() {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [form, setForm] = useState(initialForm);
  const [classSections, setClassSections] = useState([]);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const role = (
      localStorage.getItem("role") ||
      sessionStorage.getItem("role") ||
      ""
    ).toUpperCase();
    if (role === "TEACHER") {
      toast.error("Teachers are not authorized to register students. Only Management Staff and Management Head can register students.");
      navigate("/teacher/dashboard", { replace: true });
      return;
    }

    async function loadClasses() {
      try {
        const res = await api.get("/management/class-sections/");
        const data = Array.isArray(res.data) ? res.data : res.data?.results || [];
        setClassSections(data);
        if (data.length > 0 && !form.class_section) {
          setForm((prev) => ({ ...prev, class_section: String(data[0].id) }));
        }
      } catch (err) {
        console.error("Failed to load class sections", err);
      }
    }
    loadClasses();
  }, [navigate]);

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
      await api.post("/management/register-student/", data);
      toast.success("Scholar registered successfully!");
      setForm({ ...initialForm, class_section: classSections[0]?.id ? String(classSections[0].id) : "" });
      navigate("/management/dashboard");
    } catch (error) {
      const responseData = error.response?.data;
      if (responseData && typeof responseData === "object") {
        setErrors(responseData);
        toast.error(
          responseData.detail ||
          responseData.email?.[0] ||
          "Please check the form fields and correct errors."
        );
      } else {
        toast.error("Unable to register student. Please check network connection.");
      }
    } finally {
      setLoading(false);
    }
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

  return (
    <div className="auth-ambient-bg auth-stroke-icons flex min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 transition-colors">

      <Sidebar
        role="MANAGEMENT"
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
                to="/management/dashboard"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <ArrowLeft size={16} />
                <span className="hidden sm:inline">Dashboard</span>
              </Link>

              <div>
                <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                  Student Enrollment
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 hidden sm:block">
                  Register new scholar into school curriculum & class section
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <ThemeToggle compact />
              <Link
                to="/management/classes"
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Class Governance
              </Link>
            </div>
          </div>
        </header>

        {/* Enrollment Form */}
        <main className="flex-1 p-4 sm:p-8 max-w-5xl w-full mx-auto">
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

            {/* Admission details */}
            <section className="auth-glass-card auth-stroke-icons min-w-0 rounded-3xl border border-slate-200/90 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/70 p-6 sm:p-8 backdrop-blur-md">
              <h2 className="mb-6 flex items-center gap-3 text-base font-bold text-slate-900 dark:text-white pb-3 border-b border-slate-200/80 dark:border-slate-700/70">
                <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                  <GraduationCap size={18} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
                </span>
                3. Academic Class Section & Admission Record
              </h2>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <Field
                    label="Admission Number"
                    name="admission_number"
                    value={form.admission_number}
                    onChange={handleChange}
                    required
                    placeholder="e.g. ADM-2026-001"
                  />
                  {showError("admission_number")}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    Assigned Class Section <span className="text-rose-500 dark:text-rose-400">*</span>
                  </label>
                  <div className="auth-input-shimmer">
                    <select
                      name="class_section"
                      value={form.class_section}
                      onChange={handleChange}
                      required
                      className="custom-select w-full max-w-full rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 truncate"
                    >
                      <option value="">-- Choose Target Class Section --</option>
                      {classSections.map((cs) => (
                        <option key={cs.id} value={cs.id}>
                          {cs.standard} - {cs.section}
                        </option>
                      ))}
                    </select>
                  </div>
                  {showError("class_section")}
                </div>

                {/* Profile Picture */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    Student ID Photograph (Optional)
                  </label>
                  <div className="flex items-center gap-4 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-950/50 p-4">
                    <div className="flex size-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                      <ImagePlus size={22} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <input
                        id="profile_picture"
                        name="profile_picture"
                        type="file"
                        accept="image/*"
                        onChange={handleChange}
                        className="w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-600 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-emerald-500"
                      />
                      <p className="mt-1 text-[11px] text-slate-400">
                        PNG, JPG or WEBP up to 5MB.
                      </p>
                    </div>
                  </div>
                  {showError("profile_picture")}
                </div>
              </div>
            </section>

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-3 pt-4">
              <Link
                to="/management/dashboard"
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-5 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-600/25 hover:bg-emerald-500 disabled:opacity-50 transition-all hover:scale-[1.02]"
              >
                <CheckCircle2 size={16} />
                <span>{loading ? "Registering Scholar..." : "Confirm Student Registration"}</span>
              </button>
            </div>
          </form>
        </main>
      </div>
    </div>
  );
}
