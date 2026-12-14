import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { ChevronDown, ChevronRight, Check, Search, X } from "lucide-react";

/**
 * Context for Compound Dropdown (Root, Popover, Menu, Item, etc.)
 */
const DropdownContext = createContext(null);
const SubmenuContext = createContext(null);

export function useDropdownContext() {
  const context = useContext(DropdownContext);
  if (!context) {
    throw new Error("Dropdown compound components must be rendered within Dropdown.Root");
  }
  return context;
}

/**
 * Dropdown.Root
 */
export function DropdownRoot({ children, className = "" }) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const value = {
    isOpen,
    setIsOpen,
    toggleOpen: () => setIsOpen((prev) => !prev),
    close: () => setIsOpen(false),
  };

  return (
    <DropdownContext.Provider value={value}>
      <div
        ref={containerRef}
        className={`relative inline-block text-left ${className}`}
      >
        {React.Children.map(children, (child) => {
          if (!child) return null;
          // If child is not Popover, assume it acts as or contains the trigger
          if (child.type === DropdownPopover) {
            return child;
          }
          return React.cloneElement(child, {
            onClick: (e) => {
              child.props.onClick?.(e);
              value.toggleOpen();
            },
            "aria-haspopup": "menu",
            "aria-expanded": isOpen,
          });
        })}
      </div>
    </DropdownContext.Provider>
  );
}

/**
 * Dropdown.Popover
 */
export function DropdownPopover({
  children,
  className = "",
  placement = "bottom left",
  offset = 6,
}) {
  const { isOpen } = useDropdownContext();

  if (!isOpen) return null;

  let placementClasses = "left-0 mt-1.5 origin-top-left";
  if (placement.includes("right top")) {
    placementClasses = "left-full top-0 ml-1.5 origin-top-left";
  } else if (placement.includes("right")) {
    placementClasses = "right-0 mt-1.5 origin-top-right";
  }

  return (
    <div
      style={{ marginTop: placement.includes("top") ? undefined : offset }}
      className={`absolute z-50 min-w-[13rem] rounded-2xl border border-[#6ee7b7] dark:border-emerald-800 bg-[#f0fdf4] dark:bg-slate-900 p-1.5 shadow-xl shadow-emerald-950/15 backdrop-blur-md overflow-hidden dropdown-slow-reveal ${placementClasses} ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * Dropdown.Menu
 */
export function DropdownMenu({ children, className = "" }) {
  return (
    <div
      role="menu"
      className={`min-w-0 w-full space-y-0.5 focus:outline-none ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * Dropdown.Section
 */
export function DropdownSection({ children, title, className = "" }) {
  return (
    <div role="group" className={`py-0.5 ${className}`}>
      {title && (
        <div className="px-3 py-1 text-[10px] font-bold tracking-wider text-emerald-800/70 dark:text-emerald-400/70 uppercase">
          {title}
        </div>
      )}
      {children}
    </div>
  );
}

/**
 * Dropdown.Item
 */
export function DropdownItem({
  children,
  addon,
  icon: Icon,
  disabled = false,
  onAction,
  onClick,
  className = "",
  destructive = false,
}) {
  const { close } = useDropdownContext();

  const handleClick = (e) => {
    if (disabled) return;
    onClick?.(e);
    onAction?.();
    close();
  };

  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={handleClick}
      className={`dropdown-item-reveal group flex w-full min-w-0 items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium transition-all text-left ${
        disabled
          ? "cursor-not-allowed opacity-40 text-slate-400"
          : destructive
          ? "text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700"
          : "text-emerald-950 dark:text-emerald-100 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/80 hover:text-emerald-900 dark:hover:text-emerald-200"
      } ${className}`}
    >
      <div className="flex items-center gap-2 truncate min-w-0">
        {Icon && (
          <Icon
            size={16}
            className="shrink-0 text-emerald-600 dark:text-emerald-400 group-hover:scale-105 transition-transform"
          />
        )}
        <span className="truncate">{children}</span>
      </div>

      {addon && (
        <span className="shrink-0 rounded-md bg-emerald-200/50 dark:bg-emerald-900/40 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
          {addon}
        </span>
      )}
    </button>
  );
}

/**
 * Dropdown.Separator
 */
export function DropdownSeparator({ className = "" }) {
  return (
    <div
      role="separator"
      className={`my-1 border-t border-emerald-200/70 dark:border-emerald-800/60 ${className}`}
    />
  );
}

/**
 * SubmenuTrigger for nested dropdown menus
 */
export function SubmenuTrigger({ children }) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef(null);

  const value = {
    isOpen,
    setIsOpen,
    toggleOpen: () => setIsOpen((prev) => !prev),
    close: () => setIsOpen(false),
  };

  return (
    <SubmenuContext.Provider value={value}>
      <div
        ref={triggerRef}
        className="relative"
        onMouseEnter={() => setIsOpen(true)}
        onMouseLeave={() => setIsOpen(false)}
      >
        {React.Children.map(children, (child) => {
          if (!child) return null;
          if (child.type === DropdownPopover) {
            return isOpen ? child : null;
          }
          return (
            <div className="flex items-center justify-between w-full">
              {React.cloneElement(child, {
                className: `${child.props.className || ""} flex-1`,
              })}
              <ChevronRight size={14} className="text-emerald-600 mr-2 pointer-events-none" />
            </div>
          );
        })}
      </div>
    </SubmenuContext.Provider>
  );
}

/**
 * Universal Elegant Form Dropdown Component
 * Features light green theme (#f0fdf4) matching the forms and teacher dashboard.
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
      }
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setIsOpen(false);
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
    if (!isOpen) {
      setSearchQuery("");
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

  const handleSelect = (val) => {
    onChange?.(val);
    setIsOpen(false);
  };

  return (
    <div className={`relative w-full min-w-0 max-w-full ${className}`} ref={dropdownRef}>
      {/* Label */}
      {label && (
        <label className="mb-1.5 flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
          <span className="truncate">
            {label} {required && <span className="text-rose-500">*</span>}
          </span>
          {hint && (
            <span className="text-[11px] font-normal text-slate-400 truncate">
              {hint}
            </span>
          )}
        </label>
      )}

      {/* Trigger Button with light green background (#f0fdf4) */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen((prev) => !prev)}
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
        <div className="flex-1 min-w-0 overflow-hidden truncate">
          {selectedOption ? (
            <div className="flex items-center gap-2 truncate">
              <span className="font-semibold text-[#064e3b] dark:text-emerald-100 truncate">
                {selectedOption.label}
              </span>
              {selectedOption.sublabel && (
                <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 truncate">
                  • {selectedOption.sublabel}
                </span>
              )}
            </div>
          ) : (
            <span className="text-emerald-700/70 dark:text-emerald-400/60 truncate">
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
            className="max-h-56 min-w-0 w-full overflow-y-auto overflow-x-hidden p-1 space-y-1"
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
                    className={`dropdown-item-reveal group flex w-full min-w-0 max-w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs sm:text-sm transition-all overflow-hidden ${
                      isSelected
                        ? "bg-emerald-600 text-white font-semibold shadow-xs"
                        : opt.disabled
                        ? "cursor-not-allowed opacity-40 text-slate-400"
                        : "text-emerald-950 dark:text-emerald-100 hover:bg-emerald-100/90 dark:hover:bg-emerald-950/70 hover:text-emerald-900 dark:hover:text-emerald-300"
                    }`}
                  >
                    <div className="flex-1 min-w-0 overflow-hidden truncate">
                      <div className="truncate font-medium">{opt.label}</div>
                      {opt.sublabel && (
                        <div
                          className={`text-[11px] truncate mt-0.5 ${
                            isSelected
                              ? "text-emerald-100"
                              : "text-emerald-700/80 dark:text-emerald-400/80"
                          }`}
                        >
                          {opt.sublabel}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {opt.badge && (
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold truncate ${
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

// Attach compound subcomponents to Dropdown
Dropdown.Root = DropdownRoot;
Dropdown.Popover = DropdownPopover;
Dropdown.Menu = DropdownMenu;
Dropdown.Section = DropdownSection;
Dropdown.Item = DropdownItem;
Dropdown.Separator = DropdownSeparator;
