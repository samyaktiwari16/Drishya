import { useState } from "react";
import { UserRound, Eye, EyeOff, ShieldCheck,CheckCircle2 } from "lucide-react";

const inputClass =
  "auth-input-field w-full min-w-0 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500";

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
          className={inputClass}
          {...props}
        />
      </div>
    </div>
  );
}

export default function AccountDetails({
  form,
  handleChange,
  showError,
}) {
  const [showPassword1, setShowPassword1] = useState(false);
  const [showPassword2, setShowPassword2] = useState(false);

  const emailVal = (form.email ?? "").trim();
  const emailValidDomain =
    emailVal.length > 0 && emailVal.toLowerCase().endsWith("@drishya.edu");
  const emailInvalidDomain = emailVal.length > 0 && !emailValidDomain;

  const pwd1 = form.password1 ?? form.password ?? "";
  const pwd2 = form.password2 ?? "";
  const passwordsMatch = pwd1 && pwd2 && pwd1 === pwd2;
  const passwordsMismatch = pwd2 && pwd1 !== pwd2;

  return (
    <section className="auth-glass-card auth-stroke-icons min-w-0 rounded-3xl border border-slate-200/90 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/70 p-6 sm:p-8 backdrop-blur-md">
      <h2 className="mb-6 flex items-center gap-3 text-base font-bold text-slate-900 dark:text-white pb-3 border-b border-slate-200/80 dark:border-slate-700/70">
        <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
          <ShieldCheck size={18} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
        </span>
        1. Authentication & System Credentials
      </h2>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div>
          <Field
            label="Username"
            name="username"
            value={form.username}
            onChange={handleChange}
            required
            autoComplete="username"
            placeholder="Unique login username"
          />
          {showError("username")}
        </div>

        <div className="min-w-0 space-y-1.5">
          <label
            htmlFor="email"
            className="block text-xs font-bold text-slate-700 dark:text-slate-200"
          >
            Email
            <span className="ml-1 text-rose-500 dark:text-rose-400">*</span>
          </label>
          <div className="auth-input-shimmer">
            <input
              id="email"
              name="email"
              type="email"
              value={form.email ?? ""}
              onChange={handleChange}
              required
              autoComplete="email"
              placeholder="name@drishya.edu"
              className={`${inputClass} ${
                emailInvalidDomain
                  ? "auth-input-field-error"
                  : emailValidDomain
                  ? "border-emerald-500"
                  : ""
              }`}
            />
          </div>
          {emailInvalidDomain && (
            <p className="mt-1 text-xs text-rose-400 font-medium">
              Email must end with @drishya.edu (e.g., name@drishya.edu).
            </p>
          )}
          {emailValidDomain && !showError("email") && (
            <p className="mt-1 text-xs text-emerald-400 font-medium flex items-center gap-1">
              <CheckCircle2 size={13} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
              Valid @drishya.edu email format.
            </p>
          )}
          {showError("email")}
        </div>

        {/* Password 1 */}
        <div className="min-w-0 space-y-1.5">
          <label
            htmlFor="password1"
            className="block text-xs font-bold text-slate-700 dark:text-slate-200"
          >
            Password
            <span className="ml-1 text-rose-500 dark:text-rose-400">*</span>
          </label>
          <div className="auth-input-shimmer relative flex items-center">
            <input
              id="password1"
              name="password1"
              type={showPassword1 ? "text" : "password"}
              value={pwd1}
              onChange={handleChange}
              required
              autoComplete="new-password"
              placeholder="Minimum 8 characters"
              className={`${inputClass} pr-10`}
            />
            <button
              type="button"
              onClick={() => setShowPassword1(!showPassword1)}
              className="absolute right-3 z-10 p-1 text-slate-400 hover:text-emerald-300 transition-colors cursor-pointer"
              aria-label={showPassword1 ? "Hide password" : "Show password"}
            >
              {showPassword1 ? (
                <EyeOff size={16} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
              ) : (
                <Eye size={16} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
              )}
            </button>
          </div>
          {showError("password1") || showError("password")}
        </div>

        {/* Password 2 (Matching verification) */}
        <div className="min-w-0 space-y-1.5">
          <label
            htmlFor="password2"
            className="block text-xs font-bold text-slate-700 dark:text-slate-200"
          >
            Confirm Password
            <span className="ml-1 text-rose-500 dark:text-rose-400">*</span>
          </label>
          <div className="auth-input-shimmer relative flex items-center">
            <input
              id="password2"
              name="password2"
              type={showPassword2 ? "text" : "password"}
              value={pwd2}
              onChange={handleChange}
              required
              autoComplete="new-password"
              placeholder="Re-enter password to match"
              className={`${inputClass} pr-10 ${
                passwordsMismatch
                  ? "auth-input-field-error"
                  : passwordsMatch
                  ? "border-emerald-500"
                  : ""
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPassword2(!showPassword2)}
              className="absolute right-3 z-10 p-1 text-slate-400 hover:text-emerald-300 transition-colors cursor-pointer"
              aria-label={showPassword2 ? "Hide confirm password" : "Show confirm password"}
            >
              {showPassword2 ? (
                <EyeOff size={16} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
              ) : (
                <Eye size={16} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
              )}
            </button>
          </div>
          {passwordsMismatch && (
            <p className="mt-1 text-xs text-rose-400 font-medium">
              Passwords do not match.
            </p>
          )}
          {passwordsMatch && (
            <p className="mt-1 text-xs text-emerald-400 font-medium flex items-center gap-1">
              <CheckCircle2 size={13} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
              Passwords match.
            </p>
          )}
          {showError("password2")}
        </div>

        <div>
          <Field
            label="First Name"
            name="first_name"
            value={form.first_name}
            onChange={handleChange}
            required
            autoComplete="given-name"
            placeholder="First name"
          />
          {showError("first_name")}
        </div>

        <div>
          <Field
            label="Last Name"
            name="last_name"
            value={form.last_name}
            onChange={handleChange}
            required
            autoComplete="family-name"
            placeholder="Last name"
          />
          {showError("last_name")}
        </div>
      </div>
    </section>
  );
}
