import { BriefcaseBusiness, ImagePlus } from "lucide-react";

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

export default function ProfessionalDetails({
  form,
  handleChange,
  showError,
}) {
  return (
    <section className="auth-glass-card auth-stroke-icons min-w-0 rounded-3xl border border-slate-200/90 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/70 p-6 sm:p-8 backdrop-blur-md">
      <h2 className="mb-6 flex items-center gap-3 text-base font-bold text-slate-900 dark:text-white pb-3 border-b border-slate-200/80 dark:border-slate-700/70">
        <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
          <BriefcaseBusiness size={18} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
        </span>
        3. Professional & Educational Qualifications
      </h2>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        {/* Employee ID */}
        <div>
          <Field
            label="Employee ID / Faculty Code"
            name="employee_id"
            value={form.employee_id}
            onChange={handleChange}
            required
            placeholder="e.g. TCH-2026-01"
          />
          {showError("employee_id")}
        </div>

        {/* Qualification */}
        <div>
          <Field
            label="Academic Qualification"
            name="qualification"
            value={form.qualification}
            onChange={handleChange}
            required
            placeholder="e.g. M.Sc. Mathematics, B.Ed."
          />
          {showError("qualification")}
        </div>

        {/* Years of Experience */}
        <div>
          <Field
            label="Years of Experience"
            name="year_of_experience"
            type="number"
            min="0"
            max="60"
            value={form.year_of_experience}
            onChange={handleChange}
            required
            placeholder="e.g. 5"
          />
          {showError("year_of_experience")}
        </div>

        {/* Joining Date */}
        <div>
          <Field
            label="Date of Joining"
            name="joining_date"
            type="date"
            value={form.joining_date}
            onChange={handleChange}
            required
          />
          {showError("joining_date")}
        </div>

        {/* Profile Picture */}
        <div className="sm:col-span-2">
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
            Faculty Photograph (Optional)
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
  );
}
