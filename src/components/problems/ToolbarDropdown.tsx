import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search } from "lucide-react";

export interface DropdownOption {
  value: string;
  label: string;
}

interface ToolbarDropdownProps {
  label: string;
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
  isActive?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  leadingIcon?: React.ReactNode;
  align?: "left" | "right";
}

export const ToolbarDropdown: React.FC<ToolbarDropdownProps> = ({
  label,
  value,
  options,
  onChange,
  ariaLabel,
  isActive = false,
  searchable = false,
  searchPlaceholder = "Filter...",
  leadingIcon,
  align = "left",
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const menuId = useId();

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!searchable || !q) return options;
    return options.filter((opt) => opt.label.toLowerCase().includes(q));
  }, [options, query, searchable]);

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    setQuery("");
    setHighlightedIndex(-1);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  const positionMenu = useCallback(() => {
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (!trigger || !menu) return;

    const rect = trigger.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const pad = 8;

    let left = align === "right" ? rect.right - menuRect.width : rect.left;
    if (left + menuRect.width > window.innerWidth - pad) {
      left = window.innerWidth - pad - menuRect.width;
    }
    if (left < pad) left = pad;

    let top = rect.bottom + 6;
    if (top + menuRect.height > window.innerHeight - pad && rect.top - 6 - menuRect.height >= pad) {
      top = rect.top - 6 - menuRect.height;
    }

    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
  }, [align]);

  useLayoutEffect(() => {
    if (!open) return;
    positionMenu();
    if (searchable) {
      searchRef.current?.focus();
    }
  }, [open, positionMenu, searchable, filteredOptions.length]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      closeMenu(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeMenu(true);
      }
    };
    const handleResizeOrScroll = (e: Event) => {
      if (e.type === "scroll" && menuRef.current?.contains(e.target as Node)) return;
      positionMenu();
    };
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResizeOrScroll);
    window.addEventListener("scroll", handleResizeOrScroll, true);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResizeOrScroll);
      window.removeEventListener("scroll", handleResizeOrScroll, true);
    };
  }, [open, closeMenu, positionMenu]);

  const handleMenuKeyDown = (e: React.KeyboardEvent) => {
    if (filteredOptions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % filteredOptions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev <= 0 ? filteredOptions.length - 1 : prev - 1));
    } else if (e.key === "Home") {
      e.preventDefault();
      setHighlightedIndex(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setHighlightedIndex(filteredOptions.length - 1);
    } else if (e.key === "Enter" && highlightedIndex >= 0 && filteredOptions[highlightedIndex]) {
      e.preventDefault();
      onChange(filteredOptions[highlightedIndex].value);
      closeMenu(true);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`toolbar-filter-btn ${isActive ? "is-active" : ""} ${open ? "is-open" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={ariaLabel}
        onClick={() => {
          if (open) {
            closeMenu(false);
          } else {
            const selectedIdx = options.findIndex((o) => o.value === value);
            setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
            setOpen(true);
          }
        }}
      >
        {leadingIcon && <span className="toolbar-filter-leading">{leadingIcon}</span>}
        <span className="toolbar-filter-label">{label}</span>
        {isActive && <span className="toolbar-filter-dot" aria-hidden="true" />}
        <ChevronDown size={13} strokeWidth={1.8} className="toolbar-filter-chevron" aria-hidden="true" />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            className="toolbar-popover-menu"
            role="listbox"
            aria-label={ariaLabel}
            tabIndex={-1}
            onKeyDown={handleMenuKeyDown}
          >
            {searchable && (
              <div className="toolbar-popover-search">
                <Search size={13} className="toolbar-popover-search-icon" aria-hidden="true" />
                <input
                  ref={searchRef}
                  type="text"
                  className="toolbar-popover-search-input"
                  placeholder={searchPlaceholder}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setHighlightedIndex(0);
                  }}
                  aria-label={searchPlaceholder}
                />
              </div>
            )}

            <div className="toolbar-popover-list">
              {filteredOptions.length === 0 ? (
                <div className="toolbar-popover-empty">No matches</div>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const selected = opt.value === value;
                  const highlighted = idx === highlightedIndex;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={`toolbar-popover-option ${selected ? "is-selected" : ""} ${
                        highlighted ? "is-highlighted" : ""
                      }`}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onClick={() => {
                        onChange(opt.value);
                        closeMenu(true);
                      }}
                    >
                      <span className="toolbar-popover-option-label">{opt.label}</span>
                      {selected && (
                        <Check size={13} strokeWidth={2.2} className="toolbar-popover-check" aria-hidden="true" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
