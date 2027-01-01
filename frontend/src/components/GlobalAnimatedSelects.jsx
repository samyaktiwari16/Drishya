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

function isTouchDevice() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(pointer: coarse)")?.matches ||
    window.matchMedia?.("(hover: none)")?.matches ||
    navigator.maxTouchPoints > 0
  );
}

function computeMenuPosition(selectEl) {
  const rect = selectEl.getBoundingClientRect();
  const vv = window.visualViewport;
  const vh = vv ? vv.height : window.innerHeight;
  const vw = vv ? vv.width : window.innerWidth;
  const vOffsetTop = vv ? vv.offsetTop : 0;

  const isVisible = rect.bottom > vOffsetTop && rect.top < vOffsetTop + vh;
  const spaceBelow = vOffsetTop + vh - rect.bottom;
  const spaceAbove = rect.top - vOffsetTop;
  const openUp = spaceBelow < 220 && spaceAbove > spaceBelow;

  const maxMenuWidth = Math.min(Math.max(rect.width, 210), vw - 24);
  const left = Math.max(12, Math.min(rect.left, vw - maxMenuWidth - 12));
  const maxHeight = Math.max(
    120,
    Math.min(280, (openUp ? spaceAbove : spaceBelow) - 18)
  );

  return {
    isVisible,
    left,
    top: openUp ? undefined : rect.bottom + 6,
    bottom: openUp ? Math.max(8, window.innerHeight - rect.top + 6) : undefined,
    width: maxMenuWidth,
    maxHeight,
    openUp,
  };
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
  const openedWidthRef = useRef(0);
  const repositionRafRef = useRef(null);

  const closeMenu = useCallback(() => {
    if (repositionRafRef.current) {
      cancelAnimationFrame(repositionRafRef.current);
      repositionRafRef.current = null;
    }
    activeSelectRef.current = null;
    setActiveMenu(null);
    setSearchQuery("");
    setHighlightedIdx(-1);
  }, []);

  const repositionMenu = useCallback(() => {
    const sel = activeSelectRef.current;
    if (!sel || !sel.isConnected) {
      closeMenu();
      return;
    }
    const pos = computeMenuPosition(sel);
    if (!pos.isVisible && document.activeElement !== searchRef.current) {
      closeMenu();
      return;
    }
    setActiveMenu((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        left: pos.left,
        top: pos.top,
        bottom: pos.bottom,
        width: pos.width,
        maxHeight: pos.maxHeight,
        openUp: pos.openUp,
      };
    });
  }, [closeMenu]);

  const openMenuForSelect = useCallback((selectEl) => {
    if (!selectEl || selectEl.disabled || selectEl.multiple) return;
    if (selectEl.dataset.nativeSelect === "true") return;

    const options = extractSelectOptions(selectEl);
    if (options.length === 0) return;

    const pos = computeMenuPosition(selectEl);

    activeSelectRef.current = selectEl;
    openedWidthRef.current = window.innerWidth;
    const selectedIndex = options.findIndex((o) => o.value === selectEl.value);

    setSearchQuery("");
    setHighlightedIdx(selectedIndex);
    menuIdRef.current += 1;
    setActiveMenu({
      id: menuIdRef.current,
      options,
      selectedValue: selectEl.value,
      left: pos.left,
      top: pos.top,
      bottom: pos.bottom,
      width: pos.width,
      maxHeight: pos.maxHeight,
      openUp: pos.openUp,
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

  // Auto-focus search input only on non-touch/desktop devices so mobile soft keyboards
  // don't immediately pop up, resize the viewport, and dismiss the dropdown.
  useEffect(() => {
    if (!activeMenu || isTouchDevice()) return;

    if (activeMenu.options.length > 7 && searchRef.current) {
      const timer = setTimeout(() => {
        searchRef.current?.focus({ preventScroll: true });
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [activeMenu]);

  useEffect(() => {
    if (!activeMenu) return;

    const scheduleReposition = () => {
      if (repositionRafRef.current) return;
      repositionRafRef.current = requestAnimationFrame(() => {
        repositionRafRef.current = null;
        repositionMenu();
      });
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        const prevSelect = activeSelectRef.current;
        closeMenu();
        if (!isTouchDevice()) {
          prevSelect?.focus({ preventScroll: true });
        }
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
          if (!isTouchDevice()) {
            sel?.focus({ preventScroll: true });
          }
        }
      }
    };

    const handleScroll = (event) => {
      if (menuRef.current && event.target instanceof Node && menuRef.current.contains(event.target)) {
        return;
      }
      // Reposition with the select instead of dismissing on mobile keyboard/address-bar scrolls;
      // repositionMenu closes the menu automatically if the select scrolls off-screen.
      scheduleReposition();
    };

    const handleResize = () => {
      // On mobile, soft keyboard open/close changes height while width stays the same.
      // Reposition instead of closing so users can search and tap options reliably.
      const widthChanged = Math.abs(window.innerWidth - openedWidthRef.current) > 8;
      if (!widthChanged || document.activeElement === searchRef.current) {
        scheduleReposition();
        return;
      }
      closeMenu();
    };

    const vv = window.visualViewport;
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", handleResize);
    vv?.addEventListener("resize", scheduleReposition);
    vv?.addEventListener("scroll", scheduleReposition);

    return () => {
      if (repositionRafRef.current) {
        cancelAnimationFrame(repositionRafRef.current);
        repositionRafRef.current = null;
      }
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleResize);
      vv?.removeEventListener("resize", scheduleReposition);
      vv?.removeEventListener("scroll", scheduleReposition);
    };
  }, [activeMenu, filteredOptions, highlightedIdx, closeMenu, repositionMenu]);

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
        className="overflow-y-auto overflow-x-hidden overscroll-contain p-1 space-y-0.5"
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
                  onMouseDown={(e) => {
                    // Prevent search input blur / keyboard dismiss from racing before onClick on mobile
                    if (!opt.disabled) e.preventDefault();
                  }}
                  onClick={() => {
                    if (opt.disabled) return;
                    const sel = activeSelectRef.current;
                    commitSelectValue(sel, opt.value);
                    closeMenu();
                    if (!isTouchDevice()) {
                      sel?.focus({ preventScroll: true });
                    }
                  }}
                  style={{ "--dropdown-item-delay": `${Math.min(idx * 22, 220)}ms` }}
                  className={`dropdown-item-reveal touch-manipulation flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 sm:py-2 text-left text-xs sm:text-sm font-medium transition-colors ${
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
