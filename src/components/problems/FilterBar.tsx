import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUpDown, Rows3, Rows4, SlidersHorizontal, X } from "lucide-react";
import { useTracker } from "../../context/useTracker";
import { usePreferences } from "../../context/usePreferences";
import { SearchInput } from "../common/SearchInput";
import { IconButton } from "../ui";
import { ToolbarDropdown, type DropdownOption } from "./ToolbarDropdown";
import type { FilterState, ProblemStatus } from "../../types/tracker";

const STATUS_OPTIONS: DropdownOption[] = [
  { value: "all", label: "All statuses" },
  { value: "not-started", label: "Not Started" },
  { value: "in-progress", label: "In Progress" },
  { value: "completed", label: "Completed" },
];

const REVISION_OPTIONS: DropdownOption[] = [
  { value: "all", label: "All problems" },
  { value: "needs-revision", label: "Needs Revision" },
  { value: "no-revision", label: "No Revision" },
];

const SORT_OPTIONS: DropdownOption[] = [
  { value: "date-asc", label: "Lab Date (Asc)" },
  { value: "date-desc", label: "Lab Date (Desc)" },
  { value: "name-asc", label: "Name (A → Z)" },
  { value: "name-desc", label: "Name (Z → A)" },
  { value: "status", label: "Status" },
  { value: "topic", label: "Topic" },
  { value: "platform", label: "Platform" },
];

function getOptionLabel(options: DropdownOption[], value: string): string {
  return options.find((o) => o.value === value)?.label ?? value;
}

export const FilterBar: React.FC = () => {
  const {
    filters,
    setFilters,
    resetFilters,
    allTopics,
    allLabDates,
    allPlatforms,
  } = useTracker();
  const { tableDensity, setTableDensity } = usePreferences();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const mobileFilterTriggerRef = useRef<HTMLButtonElement | null>(null);
  const mobileFilterMenuRef = useRef<HTMLDivElement | null>(null);
  const mobilePopoverId = useId();

  // Global hotkey '/' to focus search input
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "/" && document.activeElement !== searchInputRef.current) {
        const activeEl = document.activeElement as HTMLElement | null;
        if (
          ["input", "textarea", "select"].includes(activeEl?.tagName.toLowerCase() || "") ||
          activeEl?.isContentEditable
        ) {
          return;
        }
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useLayoutEffect(() => {
    if (!mobileFiltersOpen || !mobileFilterTriggerRef.current || !mobileFilterMenuRef.current) return;
    const rect = mobileFilterTriggerRef.current.getBoundingClientRect();
    const menu = mobileFilterMenuRef.current;
    const menuRect = menu.getBoundingClientRect();
    const pad = 10;
    const left = Math.min(Math.max(pad, rect.left), window.innerWidth - menuRect.width - pad);
    const top = Math.min(rect.bottom + 6, window.innerHeight - menuRect.height - pad);
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
  }, [mobileFiltersOpen]);

  useEffect(() => {
    if (!mobileFiltersOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        mobileFilterTriggerRef.current?.contains(target) ||
        mobileFilterMenuRef.current?.contains(target)
      ) {
        return;
      }
      setMobileFiltersOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileFiltersOpen(false);
        mobileFilterTriggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileFiltersOpen]);

  const topicOptions = useMemo<DropdownOption[]>(
    () => [{ value: "all", label: "All topics" }, ...allTopics.map((t) => ({ value: t, label: t }))],
    [allTopics]
  );

  const labOptions = useMemo<DropdownOption[]>(
    () => [{ value: "all", label: "All labs" }, ...allLabDates.map((d) => ({ value: d, label: d }))],
    [allLabDates]
  );

  const platformOptions = useMemo<DropdownOption[]>(
    () => [{ value: "all", label: "All platforms" }, ...allPlatforms.map((p) => ({ value: p, label: p }))],
    [allPlatforms]
  );

  const activeChips: { key: string; label: string; onClear: () => void }[] = [];
  if (filters.search.trim() !== "") {
    activeChips.push({
      key: "search",
      label: `Search: ${filters.search.trim()}`,
      onClear: () => setFilters((prev) => ({ ...prev, search: "" })),
    });
  }
  if (filters.status !== "all") {
    activeChips.push({
      key: "status",
      label: `Status: ${getOptionLabel(STATUS_OPTIONS, filters.status)}`,
      onClear: () => setFilters((prev) => ({ ...prev, status: "all" })),
    });
  }
  if (filters.revision !== "all") {
    activeChips.push({
      key: "revision",
      label: `Revision: ${getOptionLabel(REVISION_OPTIONS, filters.revision)}`,
      onClear: () => setFilters((prev) => ({ ...prev, revision: "all" })),
    });
  }
  if (filters.topic !== "all") {
    activeChips.push({
      key: "topic",
      label: `Topic: ${filters.topic}`,
      onClear: () => setFilters((prev) => ({ ...prev, topic: "all" })),
    });
  }
  if (filters.labDate !== "all") {
    activeChips.push({
      key: "labDate",
      label: `Lab: ${filters.labDate}`,
      onClear: () => setFilters((prev) => ({ ...prev, labDate: "all" })),
    });
  }
  if (filters.platform !== "all") {
    activeChips.push({
      key: "platform",
      label: `Platform: ${filters.platform}`,
      onClear: () => setFilters((prev) => ({ ...prev, platform: "all" })),
    });
  }

  const activeDropdownCount =
    (filters.status !== "all" ? 1 : 0) +
    (filters.revision !== "all" ? 1 : 0) +
    (filters.topic !== "all" ? 1 : 0) +
    (filters.labDate !== "all" ? 1 : 0) +
    (filters.platform !== "all" ? 1 : 0);

  const currentSortLabel = getOptionLabel(SORT_OPTIONS, filters.sortBy);
  const nextDensity = tableDensity === "comfortable" ? "compact" : "comfortable";
  const densityTooltip =
    tableDensity === "comfortable"
      ? "Density: Comfortable (switch to Compact)"
      : "Density: Compact (switch to Comfortable)";

  return (
    <div className="flex flex-col gap-2 mb-[14px]">
      <div className="flex items-center justify-between gap-[10px] flex-wrap max-md:gap-2">
        <div className="flex items-center gap-2 flex-wrap min-w-0 flex-1 max-md:w-full">
          {/* Compact Search Input */}
          <SearchInput
            inputRef={searchInputRef}
            value={filters.search}
            onChange={(val) => setFilters((prev) => ({ ...prev, search: val }))}
            placeholder="Search problems..."
            ariaLabel="Search problems"
            clearAriaLabel="Clear search input"
            shortcutKey="/"
          />

          <span className="w-px h-4 bg-border-subtle shrink-0 max-md:hidden" aria-hidden="true" />

          {/* Desktop Borderless Filter Controls */}
          <div className="problems-filters-desktop">
            <ToolbarDropdown
              label="Status"
              value={filters.status}
              options={STATUS_OPTIONS}
              isActive={filters.status !== "all"}
              ariaLabel="Filter by status"
              onChange={(val) =>
                setFilters((prev) => ({ ...prev, status: val as "all" | ProblemStatus }))
              }
            />
            <ToolbarDropdown
              label="Revision"
              value={filters.revision}
              options={REVISION_OPTIONS}
              isActive={filters.revision !== "all"}
              ariaLabel="Filter by revision"
              onChange={(val) =>
                setFilters((prev) => ({
                  ...prev,
                  revision: val as FilterState["revision"],
                }))
              }
            />
            <ToolbarDropdown
              label="Topic"
              value={filters.topic}
              options={topicOptions}
              isActive={filters.topic !== "all"}
              searchable
              searchPlaceholder="Search topics..."
              ariaLabel="Filter by topic"
              onChange={(val) => setFilters((prev) => ({ ...prev, topic: val }))}
            />
            <ToolbarDropdown
              label="Lab"
              value={filters.labDate}
              options={labOptions}
              isActive={filters.labDate !== "all"}
              ariaLabel="Filter by lab date"
              onChange={(val) => setFilters((prev) => ({ ...prev, labDate: val }))}
            />
            <ToolbarDropdown
              label="Platform"
              value={filters.platform}
              options={platformOptions}
              isActive={filters.platform !== "all"}
              ariaLabel="Filter by platform"
              onChange={(val) => setFilters((prev) => ({ ...prev, platform: val }))}
            />
          </div>

          {/* Mobile Consolidated Filter Trigger */}
          <div className="problems-filters-mobile">
            <button
              ref={mobileFilterTriggerRef}
              type="button"
              className={`toolbar-filter-btn ${activeDropdownCount > 0 ? "is-active" : ""}`}
              aria-haspopup="dialog"
              aria-expanded={mobileFiltersOpen}
              aria-controls={mobileFiltersOpen ? mobilePopoverId : undefined}
              onClick={() => setMobileFiltersOpen((prev) => !prev)}
            >
              <SlidersHorizontal size={13} strokeWidth={1.8} aria-hidden="true" />
              <span>Filters{activeDropdownCount > 0 ? ` (${activeDropdownCount})` : ""}</span>
            </button>

            {mobileFiltersOpen &&
              createPortal(
                <div
                  ref={mobileFilterMenuRef}
                  id={mobilePopoverId}
                  className="problems-mobile-filter-popover"
                  role="dialog"
                  aria-label="Filter problems"
                >
                  <label className="problems-mobile-filter-field">
                    <span>Status</span>
                    <select
                      className="filter-select"
                      value={filters.status}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          status: e.target.value as "all" | ProblemStatus,
                        }))
                      }
                    >
                      {STATUS_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="problems-mobile-filter-field">
                    <span>Revision</span>
                    <select
                      className="filter-select"
                      value={filters.revision}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          revision: e.target.value as FilterState["revision"],
                        }))
                      }
                    >
                      {REVISION_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="problems-mobile-filter-field">
                    <span>Topic</span>
                    <select
                      className="filter-select"
                      value={filters.topic}
                      onChange={(e) => setFilters((prev) => ({ ...prev, topic: e.target.value }))}
                    >
                      {topicOptions.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="problems-mobile-filter-field">
                    <span>Lab</span>
                    <select
                      className="filter-select"
                      value={filters.labDate}
                      onChange={(e) => setFilters((prev) => ({ ...prev, labDate: e.target.value }))}
                    >
                      {labOptions.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="problems-mobile-filter-field">
                    <span>Platform</span>
                    <select
                      className="filter-select"
                      value={filters.platform}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, platform: e.target.value }))
                      }
                    >
                      {platformOptions.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>,
                document.body
              )}
          </div>
        </div>

        {/* Right Controls: Sort + Table Density */}
        <div className="inline-flex items-center gap-2 shrink-0 ml-auto">
          <ToolbarDropdown
            label={currentSortLabel}
            value={filters.sortBy}
            options={SORT_OPTIONS}
            leadingIcon={<ArrowUpDown size={13} strokeWidth={1.8} aria-hidden="true" />}
            align="right"
            ariaLabel={`Sort problems: ${currentSortLabel}`}
            onChange={(val) =>
              setFilters((prev) => ({
                ...prev,
                sortBy: val as FilterState["sortBy"],
              }))
            }
          />

          <span className="w-px h-4 bg-border-subtle shrink-0" aria-hidden="true" />

          <IconButton
            tooltip={densityTooltip}
            className="w-[28px] h-[28px] p-0 rounded-[6px]"
            onClick={() => setTableDensity(nextDensity)}
            aria-label={densityTooltip}
            aria-pressed={tableDensity === "compact"}
          >
            {tableDensity === "comfortable" ? (
              <Rows3 size={16} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Rows4 size={16} strokeWidth={1.75} aria-hidden="true" />
            )}
          </IconButton>
        </div>
      </div>

      {/* Removable Active Filter Chips + Clear All */}
      {activeChips.length > 0 && (
        <div className="flex items-center flex-wrap gap-[6px]" role="region" aria-label="Active filters">
          {activeChips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-[5px] h-6 pl-[9px] pr-[5px] rounded-[6px] border border-border-subtle bg-card font-sans text-sm text-secondary"
            >
              <span className="whitespace-nowrap">{chip.label}</span>
              <button
                type="button"
                className="inline-flex items-center justify-center w-4 h-4 p-0 border-0 rounded-xs bg-transparent text-muted cursor-pointer transition-[color,background-color] duration-[120ms] hover:text-primary hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-border-emphasis focus-visible:outline-offset-1 motion-reduce:transition-none"
                onClick={chip.onClear}
                aria-label={`Remove ${chip.label}`}
              >
                <X size={11} strokeWidth={2} aria-hidden="true" />
              </button>
            </span>
          ))}
          <button
            type="button"
            className="border-0 bg-transparent px-[6px] py-[2px] font-sans text-sm font-medium text-muted cursor-pointer rounded-sm transition-colors duration-[120ms] hover:text-primary focus-visible:outline-2 focus-visible:outline-border-emphasis focus-visible:outline-offset-1 motion-reduce:transition-none"
            onClick={resetFilters}
          >
            Clear all
          </button>
        </div>
      )}
    </div>
  );
};
