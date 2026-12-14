import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Search, X } from "lucide-react";

/**
 * Extracts options (including optgroup labels) from a native HTMLSelectElement.
 */
function extractSelectOptions(selectEl) {
  const items = [];
  Array.from(selectEl.children).forEach((child) => {
    if (child.tagName === "OPTGROUP") {
      const groupLabel = child.label || "";
      Array.from(child.children).forEach((opt) => {
        if (opt.tagName === "OPTION") {
          items.push({
            value: opt.value,
            label: opt.textContent?.trim() || opt.label || opt.value,
            disabled: opt.disabled,
            group: groupLabel,
          });
        }
      });
    } else if (child.tagName === "OPTION") {
      items.push({
        value: child.value,
        label: child.textContent?.trim() || child.label || child.value,
        disabled: child.disabled,
        group: "",
      });
    }
  });
  return items;
}

/**
 * Dispatches a React-compatible change event when an animated option is chosen.
 */
function commitSelectValue(selectEl, nextValue) {
  if (!selectEl) return;
  const prevValue = selectEl.value;
  if (prevValue === nextValue) return;

  const nativeSetter = Object.getOwnPropertyDescriptor(
    HTMLSelectElement.prototype,
    "value"
  )?.set;

  if (nativeSetter) {
    nativeSetter.call(selectEl, nextValue);
  } else {
    selectEl.value = nextValue;
  }

  const tracker = selectEl._valueTracker;
  if (tracker) {
    tracker.setValue(prevValue);
  }

  selectEl.dispatchEvent(new Event("change", { bubbles: true }));
}

/**
 * Global enhancer that replaces abrupt native OS <select> popups with a
 * slow-reveal animated React portal menu across every page & modal.
 */
export default function GlobalAnimatedSelects() {
  const [activeMenu, setActiveMenu] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [highlightedIdx, setHighlightedIdx] = useState(-1);

  const menuRef = useRef(null);
  const searchRef = useRef(null);
  const activeSelectRef = useRef(null);
  const menuIdRef = useRef(0);

  const closeMenu = useCallback(() => {
    activeSelectRef.current = null;
    setActiveMenu(null);
    setSearchQuery("");
    setHighlightedIdx(-1);
  }, []);

  const openMenuForSelect = useCallback((selectEl) => {
    if (!selectEl || selectEl.disabled || selectEl.multiple) return;
    if (selectEl.dataset.nativeSelect === "true") return;

    const options = extractSelectOptions(selectEl);
    if (options.length === 0) return;

    const rect = selectEl.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUp = spaceBelow < 240 && spaceAbove > spaceBelow;

    const maxMenuWidth = Math.min(Math.max(rect.width, 210), window.innerWidth - 24);
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - maxMenuWidth - 12));
    const maxHeight = Math.max(
      140,
      Math.min(280, (openUp ? spaceAbove : spaceBelow) - 18)
    );

    activeSelectRef.current = selectEl;
    const selectedIndex = options.findIndex((o) => o.value === selectEl.value);

    setSearchQuery("");
    setHighlightedIdx(selectedIndex);
    menuIdRef.current += 1;
    setActiveMenu({
      id: menuIdRef.current,
      options,
      selectedValue: selectEl.value,
      left,
      top: openUp ? undefined : rect.bottom + 6,
      bottom: openUp ? window.innerHeight - rect.top + 6 : undefined,
      width: maxMenuWidth,
      maxHeight,
      openUp,
    });
  }, []);

  // Intercept clicks & keyboard open triggers on any <select>
  useEffect(() => {
    const handleMouseDown = (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;

      // Keep clicks inside our open floating menu working normally
      if (menuRef.current && menuRef.current.contains(target)) {
        return;
      }

      const selectEl = target.closest("select");
      if (
        selectEl &&
        !selectEl.disabled &&
        !selectEl.multiple &&
        selectEl.dataset.nativeSelect !== "true"
      ) {
        event.preventDefault();
        selectEl.focus({ preventScroll: true });

        if (activeSelectRef.current === selectEl) {
          closeMenu();
        } else {
          openMenuForSelect(selectEl);
        }
        return;
      }

      if (activeSelectRef.current) {
        closeMenu();
      }
    };

    const handleSelectKeyDown = (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;

      const selectEl = target.closest("select");
      if (
        !selectEl ||
        selectEl.disabled ||
        selectEl.multiple ||
        selectEl.dataset.nativeSelect === "true"
      ) {
        return;
      }

      if (
        !activeSelectRef.current &&
        (event.key === " " || event.key === "Enter" || event.key === "ArrowDown" || event.key === "ArrowUp")
      ) {
        event.preventDefault();
        openMenuForSelect(selectEl);
      }
    };

    document.addEventListener("mousedown", handleMouseDown, true);
    document.addEventListener("keydown", handleSelectKeyDown, true);

    return () => {
      document.removeEventListener("mousedown", handleMouseDown, true);
      document.removeEventListener("keydown", handleSelectKeyDown, true);
    };
  }, [closeMenu, openMenuForSelect]);

  const filteredOptions = useMemo(() => {
    if (!activeMenu) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeMenu.options;
    return activeMenu.options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.group && opt.group.toLowerCase().includes(q))
    );
  }, [activeMenu, searchQuery]);

  // Keyboard navigation while menu is open & close on resize / outside scroll
  useEffect(() => {
    if (!activeMenu) return;

    if (activeMenu.options.length > 7 && searchRef.current) {
      const timer = setTimeout(() => {
        searchRef.current?.focus({ preventScroll: true });
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [activeMenu]);

  useEffect(() => {
    if (!activeMenu) return;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        const prevSelect = activeSelectRef.current;
        closeMenu();
        prevSelect?.focus({ preventScroll: true });
        return;
      }

      if (event.key === "ArrowDown") {
        event.preventDefault();
        setHighlightedIdx((prev) => {
          const next = prev + 1 >= filteredOptions.length ? 0 : prev + 1;
          return next;
        });
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setHighlightedIdx((prev) => {
          const next = prev - 1 < 0 ? Math.max(filteredOptions.length - 1, 0) : prev - 1;
          return next;
        });
      } else if (event.key === "Enter" && highlightedIdx >= 0 && filteredOptions[highlightedIdx]) {
        const chosen = filteredOptions[highlightedIdx];
        if (!chosen.disabled) {
          event.preventDefault();
          const sel = activeSelectRef.current;
          commitSelectValue(sel, chosen.value);
          closeMenu();
          sel?.focus({ preventScroll: true });
        }
      }
    };

    const handleScroll = (event) => {
      if (menuRef.current && event.target instanceof Node && menuRef.current.contains(event.target)) {
        return;
      }
      closeMenu();
    };

    const handleResize = () => closeMenu();

    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", handleResize);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleResize);
    };
  }, [activeMenu, filteredOptions, highlightedIdx, closeMenu]);

  if (!activeMenu) return null;

  const showSearch = activeMenu.options.length > 7;
  let lastGroup = "";

  return createPortal(
    <div
      key={activeMenu.id}
      ref={menuRef}
      role="listbox"
      style={{
        position: "fixed",
        left: `${activeMenu.left}px`,
        top: activeMenu.top !== undefined ? `${activeMenu.top}px` : undefined,
        bottom: activeMenu.bottom !== undefined ? `${activeMenu.bottom}px` : undefined,
        width: `${activeMenu.width}px`,
        zIndex: 9999,
      }}
      className={`rounded-2xl border border-emerald-300/90 dark:border-emerald-700/80 bg-white/95 dark:bg-slate-900/95 p-1.5 shadow-2xl shadow-emerald-950/20 backdrop-blur-xl overflow-hidden ${
        activeMenu.openUp ? "dropdown-slow-reveal-up" : "dropdown-slow-reveal"
      }`}
    >
      {showSearch && (
        <div className="p-1.5 border-b border-slate-100 dark:border-slate-800">
          <div className="relative flex items-center">
            <Search
              size={14}
              className="absolute left-2.5 text-emerald-600 dark:text-emerald-400 pointer-events-none"
            />
            <input
              ref={searchRef}
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setHighlightedIdx(0);
              }}
              placeholder="Search option..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-7 py-1.5 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>
      )}

      <div
        style={{ maxHeight: `${activeMenu.maxHeight}px` }}
        className="overflow-y-auto overflow-x-hidden p-1 space-y-0.5"
      >
        {filteredOptions.length === 0 ? (
          <div className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
            No matching options found.
          </div>
        ) : (
          filteredOptions.map((opt, idx) => {
            const isSelected = String(opt.value) === String(activeMenu.selectedValue);
            const isHighlighted = idx === highlightedIdx;
            const showGroupHeader = opt.group && opt.group !== lastGroup;
            if (opt.group) lastGroup = opt.group;

            return (
              <div key={`${opt.value}-${idx}`}>
                {showGroupHeader && (
                  <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700/80 dark:text-emerald-400/80">
                    {opt.group}
                  </div>
                )}
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  onMouseEnter={() => setHighlightedIdx(idx)}
                  onClick={() => {
                    if (opt.disabled) return;
                    const sel = activeSelectRef.current;
                    commitSelectValue(sel, opt.value);
                    closeMenu();
                    sel?.focus({ preventScroll: true });
                  }}
                  style={{ "--dropdown-item-delay": `${Math.min(idx * 22, 220)}ms` }}
                  className={`dropdown-item-reveal flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs sm:text-sm font-medium transition-colors ${
                    opt.disabled
                      ? "cursor-not-allowed opacity-40 text-slate-400"
                      : isSelected
                      ? "bg-emerald-600 text-white font-semibold shadow-xs"
                      : isHighlighted
                      ? "bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200"
                      : "text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/60"
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <Check size={14} className="shrink-0 text-white" />}
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>,
    document.body
  );
}
