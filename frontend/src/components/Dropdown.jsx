import { useEffect, useRef, useState } from "react";
import { ChevronDown, Check, Search, X } from "lucide-react";

/**
 * Universal Elegant Form Dropdown Component
 * Features light green theme (#f0fdf4) and slow-reveal animation.
 */
export default function Dropdown({
  label,
  value,
  onChange,
  options = [],
  placeholder = "-- Select an option --",
  disabled = false,
  required = false,
  error,
  hint,
  searchable,
  className = "",
  dropdownClassName = "",
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const dropdownRef = useRef(null);
  const searchInputRef = useRef(null);

  // Normalize options to object shape: { value, label, sublabel, badge }
  const normalizedOptions = options.map((opt) => {
    if (typeof opt === "object" && opt !== null) {
      return {
        value: opt.value ?? opt.id ?? opt,
        label: opt.label ?? opt.name ?? opt.title ?? String(opt.value ?? opt),
        sublabel: opt.sublabel ?? opt.qualification ?? opt.code ?? "",
        badge: opt.badge ?? (opt.employee_id ? `ID: ${opt.employee_id}` : null),
        disabled: Boolean(opt.disabled),
      };
    }
    return {
      value: opt,
      label: String(opt),
      sublabel: "",
      badge: null,
      disabled: false,
    };
  });

  // Find currently selected option
  const selectedOption = normalizedOptions.find(
    (opt) => String(opt.value) === String(value)
  );

  // Close on outside click or Escape
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
        setSearchQuery("");
      }
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setIsOpen(false);
        setSearchQuery("");
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  // Focus search input on open
  useEffect(() => {
    if (isOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isOpen]);

  // Filtered options based on search query
  const filteredOptions = normalizedOptions.filter((opt) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      opt.label.toLowerCase().includes(q) ||
      (opt.sublabel && opt.sublabel.toLowerCase().includes(q)) ||
      (opt.badge && opt.badge.toLowerCase().includes(q))
    );
  });

  const shouldShowSearch =
    searchable !== undefined ? searchable : normalizedOptions.length > 5;

  const handleToggle = () => {
    setIsOpen((prev) => {
      const next = !prev;
      if (!next) setSearchQuery("");
      return next;
    });
  };

  const handleSelect = (val) => {
    onChange?.(val);
    setSearchQuery("");
    setIsOpen(false);
  };

  return (
    <div className={`relative w-full min-w-0 max-w-full ${className}`} ref={dropdownRef}>
      {/* Label */}
      {label && (
        <label className="mb-1.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
          <span className="leading-snug">
            {label} {required && <span className="text-rose-500">*</span>}
          </span>
          {hint && (
            <span className="text-[11px] font-normal text-slate-400 leading-snug sm:text-right sm:truncate">
              {hint}
            </span>
          )}
        </label>
      )}

      {/* Trigger Button with light green background (#f0fdf4) */}
      <button
        type="button"
        disabled={disabled}
        onClick={handleToggle}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        className={`group flex w-full min-w-0 max-w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs sm:text-sm font-medium transition-all outline-none overflow-hidden ${
          disabled
            ? "cursor-not-allowed border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-slate-400"
            : error
            ? "border-rose-400 bg-rose-50/40 text-slate-800 dark:bg-rose-950/20 dark:text-rose-200 focus:ring-2 focus:ring-rose-200"
            : isOpen
            ? "border-emerald-500 bg-[#f0fdf4] dark:bg-emerald-950/40 text-[#064e3b] dark:text-emerald-100 ring-2 ring-emerald-500/25"
            : "border-[#6ee7b7] dark:border-emerald-700/60 bg-[#f0fdf4] dark:bg-emerald-950/30 text-[#064e3b] dark:text-emerald-100 hover:border-emerald-500 hover:bg-emerald-50/80 dark:hover:bg-emerald-950/50"
        }`}
      >
        <div className="flex-1 min-w-0">
          {selectedOption ? (
            <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2 min-w-0">
              <span className="font-semibold text-[#064e3b] dark:text-emerald-100 whitespace-normal sm:truncate leading-snug">
                {selectedOption.label}
              </span>
              {selectedOption.sublabel && (
                <span className="text-[11px] font-medium text-emerald-700/90 dark:text-emerald-400 whitespace-normal line-clamp-2 sm:truncate leading-snug mt-0.5 sm:mt-0">
                  <span className="hidden sm:inline">• </span>
                  {selectedOption.sublabel}
                </span>
              )}
            </div>
          ) : (
            <span className="text-emerald-700/70 dark:text-emerald-400/60 block truncate">
              {placeholder}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0 text-emerald-600 dark:text-emerald-400">
          {selectedOption && (
            <span className="flex size-2 rounded-full bg-emerald-500 animate-pulse" />
          )}
          <ChevronDown
            size={16}
            className={`transition-transform duration-300 ease-out ${
              isOpen ? "rotate-180 text-emerald-600" : "text-emerald-600/70 group-hover:text-emerald-700"
            }`}
          />
        </div>
      </button>

      {/* Floating Dropdown Menu in light green theme with slow reveal */}
      {isOpen && (
        <div
          className={`absolute left-0 right-0 z-50 mt-1.5 w-full min-w-0 max-w-full rounded-2xl border border-[#6ee7b7] dark:border-emerald-800 bg-[#f0fdf4]/95 dark:bg-slate-900/95 p-1.5 shadow-2xl shadow-emerald-950/15 backdrop-blur-md overflow-hidden dropdown-slow-reveal ${dropdownClassName}`}
        >
          {/* Optional Search Filter */}
          {shouldShowSearch && (
            <div className="p-1.5 border-b border-emerald-200/70 dark:border-slate-800">
              <div className="relative flex items-center">
                <Search
                  size={14}
                  className="absolute left-2.5 text-emerald-600 dark:text-emerald-400"
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search in list..."
                  className="w-full min-w-0 rounded-lg border border-emerald-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-7 py-1.5 text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 truncate"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2 text-slate-400 hover:text-slate-600"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Options List */}
          <div
            role="listbox"
            className="max-h-64 sm:max-h-56 min-w-0 w-full overflow-y-auto overflow-x-hidden overscroll-contain p-1 space-y-1"
          >
            {filteredOptions.length === 0 ? (
              <div className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No matching options found.
              </div>
            ) : (
              filteredOptions.map((opt, idx) => {
                const isSelected = String(opt.value) === String(value);
                return (
                  <button
                    key={String(opt.value)}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    disabled={opt.disabled}
                    onClick={() => handleSelect(opt.value)}
                    style={{ "--dropdown-item-delay": `${Math.min(idx * 24, 240)}ms` }}
                    className={`dropdown-item-reveal touch-manipulation group flex w-full min-w-0 max-w-full items-start sm:items-center justify-between gap-2 rounded-xl px-3 py-2.5 sm:py-2 text-left text-xs sm:text-sm transition-all ${
                      isSelected
                        ? "bg-emerald-600 text-white font-semibold shadow-xs"
                        : opt.disabled
                        ? "cursor-not-allowed opacity-40 text-slate-400"
                        : "text-emerald-950 dark:text-emerald-100 hover:bg-emerald-100/90 dark:hover:bg-emerald-950/70 hover:text-emerald-900 dark:hover:text-emerald-300"
                    }`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium leading-snug break-words">{opt.label}</span>
                        {opt.badge && (
                          <span
                            className={`sm:hidden rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                              isSelected
                                ? "bg-emerald-700 text-white"
                                : "bg-emerald-200/70 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-800"
                            }`}
                          >
                            {opt.badge}
                          </span>
                        )}
                      </div>
                      {opt.sublabel && (
                        <div
                          className={`text-[11px] leading-snug break-words mt-0.5 ${
                            isSelected
                              ? "text-emerald-100"
                              : "text-emerald-700/80 dark:text-emerald-400/80"
                          }`}
                        >
                          {opt.sublabel}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 pt-0.5 sm:pt-0">
                      {opt.badge && (
                        <span
                          className={`hidden sm:inline-block rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                            isSelected
                              ? "bg-emerald-700 text-white"
                              : "bg-emerald-200/70 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-800"
                          }`}
                        >
                          {opt.badge}
                        </span>
                      )}
                      {isSelected && <Check size={15} className="text-white" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Error / Hint display */}
      {error && <p className="mt-1 text-xs text-rose-500 font-medium">{error}</p>}
    </div>
  );
}
