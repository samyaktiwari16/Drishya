import { UserRound } from "lucide-react";

const inputClass =
  "auth-input-field w-full min-w-0 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500";

const selectClass =
  "custom-select w-full min-w-0 max-w-full rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate";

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

export default function PersonalDetails({
  form,
  handleChange,
  showError,
}) {
  return (
    <section className="auth-glass-card auth-stroke-icons min-w-0 rounded-3xl border border-slate-200/90 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/70 p-6 sm:p-8 backdrop-blur-md">
      <h2 className="mb-6 flex items-center gap-3 text-base font-bold text-slate-900 dark:text-white pb-3 border-b border-slate-200/80 dark:border-slate-700/70">
        <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
          <UserRound size={18} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
        </span>
        2. Personal & Demographic Details
      </h2>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        {/* Contact Number */}
        <div>
          <Field
            label="Primary Contact Number"
            name="contact_number"
            type="tel"
            value={form.contact_number}
            onChange={handleChange}
            maxLength={15}
            autoComplete="tel"
            placeholder="+91 9876543210"
          />
          {showError("contact_number")}
        </div>

        {/* Date of Birth */}
        <div>
          <Field
            label="Date of Birth"
            name="dob"
            type="date"
            value={form.dob}
            onChange={handleChange}
            autoComplete="bday"
          />
          {showError("dob")}
        </div>

        {/* Gender */}
        <div className="min-w-0 space-y-1.5">
          <label
            htmlFor="gender"
            className="block text-xs font-bold text-slate-700 dark:text-slate-200"
          >
            Gender
          </label>

          <div className="auth-input-shimmer">
            <select
              id="gender"
              name="gender"
              value={form.gender || ""}
              onChange={handleChange}
              className={selectClass}
            >
              <option value="">Select gender</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </div>

          {showError("gender")}
        </div>

        {/* Blood Group */}
        <div className="min-w-0 space-y-1.5">
          <label
            htmlFor="blood_group"
            className="block text-xs font-bold text-slate-700 dark:text-slate-200"
          >
            Blood Group
          </label>

          <div className="auth-input-shimmer">
            <select
              id="blood_group"
              name="blood_group"
              value={form.blood_group || ""}
              onChange={handleChange}
              className={selectClass}
            >
              <option value="">Select blood group</option>
              {["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"].map(
                (group) => (
                  <option key={group} value={group}>
                    {group}
                  </option>
                )
              )}
            </select>
          </div>

          {showError("blood_group")}
        </div>

        {/* Father's Name */}
        <div>
          <Field
            label="Father's / Guardian Name"
            name="father_name"
            value={form.father_name}
            onChange={handleChange}
            placeholder="Father's full name"
          />
          {showError("father_name")}
        </div>

        {/* Mother's Name */}
        <div>
          <Field
            label="Mother's Name"
            name="mother_name"
            value={form.mother_name}
            onChange={handleChange}
            placeholder="Mother's full name"
          />
          {showError("mother_name")}
        </div>

        {/* Address */}
        <div className="sm:col-span-2">
          <Field
            label="Residential Address"
            name="address"
            value={form.address}
            onChange={handleChange}
            placeholder="Complete postal address"
          />
          {showError("address")}
        </div>
      </div>
    </section>
  );
}