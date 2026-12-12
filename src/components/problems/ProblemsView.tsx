import React, { useMemo, useState, useCallback } from "react";
import { useTracker } from "../../context/useTracker";
import { FilterBar } from "./FilterBar";
import { ProblemRow } from "./ProblemRow";
import { ProblemTableColgroup, ProblemTableHead } from "./ProblemTableStructure";
import type { Problem } from "../../types/tracker";
import { SearchX } from "lucide-react";
import tableStyles from "./ProblemTable.module.css";

export const ProblemsView: React.FC = () => {
  const {
    problems,
    getProgress,
    filters,
    resetFilters,
    totalProblems,
    completedCount,
    allLabDates,
    tableDensity,
    isLoadingCatalog,
  } = useTracker();
  const [expandedTopicIds, setExpandedTopicIds] = useState<Set<string>>(() => new Set());

  const handleToggleTopics = useCallback((problemId: string) => {
    setExpandedTopicIds((prev) => {
      const next = new Set(prev);
      if (next.has(problemId)) {
        next.delete(problemId);
      } else {
        next.add(problemId);
      }
      return next;
    });
  }, []);

  // Filter and sort problems
  const filteredProblems = useMemo(() => {
    return problems
      .filter((p) => {
        const progress = getProgress(p.id);

        // 1. Search Query filter (matches title, topics, platform, lab dates)
        if (filters.search.trim()) {
          const q = filters.search.toLowerCase().trim();
          const matchTitle = p.title.toLowerCase().includes(q);
          const matchTopic = p.topics.some((t) => t.toLowerCase().includes(q));
          const matchPlatform = p.platform.toLowerCase().includes(q);
          const matchLab = p.labDates.some((d) => d.toLowerCase().includes(q));
          if (!matchTitle && !matchTopic && !matchPlatform && !matchLab) {
            return false;
          }
        }

        // 2. Status filter
        if (filters.status !== "all" && progress.status !== filters.status) {
          return false;
        }

        // 3. Revision filter
        if (filters.revision === "needs-revision" && !progress.revision) {
          return false;
        }
        if (filters.revision === "no-revision" && progress.revision) {
          return false;
        }

        // 4. Topic filter
        if (filters.topic !== "all" && !p.topics.includes(filters.topic)) {
          return false;
        }

        // 5. Lab Date filter
        if (filters.labDate !== "all" && !p.labDates.includes(filters.labDate)) {
          return false;
        }

        // 6. Platform filter
        if (filters.platform !== "all" && p.platform !== filters.platform) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        // Sorting strategy
        switch (filters.sortBy) {
          case "name-asc":
            return a.title.localeCompare(b.title);
          case "name-desc":
            return b.title.localeCompare(a.title);
          case "date-desc": {
            const dateAIdx = allLabDates.indexOf(a.labDates[0] || "");
            const dateBIdx = allLabDates.indexOf(b.labDates[0] || "");
            if (dateAIdx !== dateBIdx) return dateBIdx - dateAIdx;
            return a.title.localeCompare(b.title);
          }
          case "status": {
            const statusOrder = { completed: 0, "in-progress": 1, "not-started": 2 };
            const progA = getProgress(a.id).status;
            const progB = getProgress(b.id).status;
            return statusOrder[progA] - statusOrder[progB];
          }
          case "topic":
            return (a.topics[0] || "").localeCompare(b.topics[0] || "") || a.title.localeCompare(b.title);
          case "platform":
            return a.platform.localeCompare(b.platform);
          case "date-asc":
          default: {
            const rawA = allLabDates.indexOf(a.labDates[0] || "");
            const rawB = allLabDates.indexOf(b.labDates[0] || "");
            const dateAIdx = rawA === -1 ? Number.MAX_SAFE_INTEGER : rawA;
            const dateBIdx = rawB === -1 ? Number.MAX_SAFE_INTEGER : rawB;
            if (dateAIdx !== dateBIdx) return dateAIdx - dateBIdx;
            return a.title.localeCompare(b.title);
          }
        }
      });
  }, [problems, getProgress, filters, allLabDates]);

  const isFiltered = filteredProblems.length !== totalProblems;
  const countLabel = isFiltered
    ? `${filteredProblems.length} of ${totalProblems} problems`
    : `${totalProblems} problems`;

  const hasSearch = Boolean(filters.search.trim());
  const hasActiveFilters =
    filters.status !== "all" ||
    filters.revision !== "all" ||
    filters.topic !== "all" ||
    filters.labDate !== "all" ||
    filters.platform !== "all";

  const emptyTitle =
    hasSearch && !hasActiveFilters
      ? "No problems match your search"
      : !hasSearch && hasActiveFilters
      ? "No problems match these filters"
      : "No problems match your search or filters";

  const emptyDesc =
    hasSearch && !hasActiveFilters
      ? "Check your spelling or try searching for another keyword or topic."
      : !hasSearch && hasActiveFilters
      ? "Try adjusting your filter selection to find what you're looking for."
      : "Try clearing your search query or resetting your active filters.";

  return (
    <div className="view-container">
      {/* View Header */}
      <div className="view-header">
        <div className="view-title-row">
          <h1 className="view-title">Problems</h1>
          <div className="result-count-badge">
            <span>{countLabel}</span>
            {completedCount > 0 && (
              <span className="result-count-completed">
                · {completedCount} completed
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <FilterBar />

      {/* Problem Table / List */}
      {isLoadingCatalog && problems.length === 0 ? (
        <div className={tableStyles.problemTableContainer} aria-busy="true" aria-label="Loading problems">
          <div className="skeleton-table">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="skeleton-row" />
            ))}
          </div>
        </div>
      ) : filteredProblems.length > 0 ? (
        <div className={tableStyles.problemTableContainer}>
          <table
            className={`${tableStyles.problemTable} ${
              tableDensity === "compact" ? tableStyles.densityCompact : ""
            }`}
          >
            <ProblemTableColgroup />
            <ProblemTableHead />
            <tbody>
              {filteredProblems.map((problem: Problem, index: number) => (
                <ProblemRow
                  key={problem.id}
                  problem={problem}
                  isTourTarget={index === 0}
                  isTopicsExpanded={expandedTopicIds.has(problem.id)}
                  onToggleTopics={handleToggleTopics}
                />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-state empty-state-card">
          <div className="empty-state-icon-box">
            <SearchX size={18} />
          </div>
          <h3 className="empty-state-title">{emptyTitle}</h3>
          <p className="empty-state-desc">{emptyDesc}</p>
          <button
            type="button"
            className="btn-secondary"
            style={{ marginTop: 8 }}
            onClick={resetFilters}
          >
            {hasSearch && !hasActiveFilters ? "Clear Search" : "Reset All Filters"}
          </button>
        </div>
      )}
    </div>
  );
};
