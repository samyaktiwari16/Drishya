import React from "react";

/**
 * Universal Button Component
 */
export function Button({
  children,
  size = "md",
  color = "primary",
  iconLeading: IconLeading,
  iconTrailing: IconTrailing,
  className = "",
  disabled = false,
  type = "button",
  onClick,
  ...props
}) {
  const sizeClasses = {
    sm: "px-3 py-1.5 text-xs rounded-xl gap-1.5",
    md: "px-4 py-2 text-xs sm:text-sm rounded-xl gap-2",
    lg: "px-5 py-2.5 text-sm sm:text-base rounded-2xl gap-2.5",
  }[size] || "px-4 py-2 text-sm rounded-xl gap-2";

  const colorClasses = {
    primary:
      "bg-emerald-600 text-white hover:bg-emerald-500 shadow-sm shadow-emerald-600/30 border border-emerald-500",
    secondary:
      "bg-[#f0fdf4] dark:bg-emerald-950/40 text-[#064e3b] dark:text-emerald-100 border border-[#6ee7b7] dark:border-emerald-700 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/70 shadow-xs",
    ghost:
      "bg-transparent text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800",
    outline:
      "border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800",
  }[color] || "bg-emerald-600 text-white";

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center justify-center font-semibold transition-all duration-150 outline-none select-none ${sizeClasses} ${colorClasses} ${
        disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer active:scale-[0.98]"
      } ${className}`}
      {...props}
    >
      {IconLeading && (
        <IconLeading className="size-4 shrink-0 transition-transform group-hover:scale-105" />
      )}
      <span>{children}</span>
      {IconTrailing && (
        <IconTrailing className="size-4 shrink-0 transition-transform group-hover:scale-105 text-emerald-600 dark:text-emerald-400" />
      )}
    </button>
  );
}

export default Button;
