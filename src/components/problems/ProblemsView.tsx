import React, { useMemo, useState, useCallback } from "react";
import { useTracker } from "../../context/useTracker";
import { usePreferences } from "../../context/usePreferences";
import { useAuth } from "../../context/useAuth";
import { FilterBar } from "./FilterBar";
import { ProblemRow } from "./ProblemRow";
import { ProblemTableColgroup, ProblemTableHead } from "./ProblemTableStructure";
import type { Problem } from "../../types/tracker";
import { SearchX } from "lucide-react";
import { Badge, Button, EmptyState, Skeleton } from "../ui";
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
    isLoadingCatalog,
    updateStatus,
    toggleRevision,
    saveNotes,
    setSelectedProblemId,
    selectTopicFilter,
    selectLabFilter,
  } = useTracker();
  const { tableDensity } = usePreferences();
  const { user, profile, showAuthPrompt } = useAuth();
  const isAuthenticated = Boolean(user);
  const isAdmin = profile?.role === "admin";
  const activeTopicFilter = filters.topic !== "all" ? filters.topic : null;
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

  const searchIndex = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of problems) {
      map.set(
        p.id,
        `${p.title}\0${p.topics.join("\0")}\0${p.platform}\0${p.labDates.join("\0")}`.toLowerCase()
      );
    }
    return map;
  }, [problems]);

  const labDateRankMap = useMemo(() => {
    const map = new Map<string, number>();
    for (let i = 0; i < allLabDates.length; i++) {
      map.set(allLabDates[i], i);
    }
    return map;
  }, [allLabDates]);

  // Filter and sort problems
  const filteredProblems = useMemo(() => {
    const q = filters.search.toLowerCase().trim();
    return problems
      .filter((p) => {
        const progress = getProgress(p.id);

        // 1. Search Query filter (matches title, topics, platform, lab dates)
        if (q) {
          const haystack = searchIndex.get(p.id) ?? "";
          if (!haystack.includes(q)) {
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
            const dateAIdx = labDateRankMap.get(a.labDates[0] || "") ?? -1;
            const dateBIdx = labDateRankMap.get(b.labDates[0] || "") ?? -1;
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
            const dateAIdx = labDateRankMap.get(a.labDates[0] || "") ?? Number.MAX_SAFE_INTEGER;
            const dateBIdx = labDateRankMap.get(b.labDates[0] || "") ?? Number.MAX_SAFE_INTEGER;
            if (dateAIdx !== dateBIdx) return dateAIdx - dateBIdx;
            return a.title.localeCompare(b.title);
          }
        }
      });
  }, [problems, getProgress, filters, searchIndex, labDateRankMap]);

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
          <Badge variant="count">
            <span>{countLabel}</span>
            {completedCount > 0 && (
              <span className="text-status-completed font-medium">
                · {completedCount} completed
              </span>
            )}
          </Badge>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <FilterBar />

      {/* Problem Table / List */}
      {isLoadingCatalog && problems.length === 0 ? (
        <div className={tableStyles.problemTableContainer} aria-busy="true" aria-label="Loading problems">
          <div className="flex flex-col gap-2 p-3">
            {Array.from({ length: 8 }).map((_, idx) => (
              <Skeleton key={idx} variant="row" />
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
                  progress={getProgress(problem.id)}
                  isAuthenticated={isAuthenticated}
                  isAdmin={isAdmin}
                  prioritizedTopic={activeTopicFilter}
                  isTourTarget={index === 0}
                  isTopicsExpanded={expandedTopicIds.has(problem.id)}
                  onToggleTopics={handleToggleTopics}
                  onStatusChange={updateStatus}
                  onToggleRevision={toggleRevision}
                  onSaveNotes={saveNotes}
                  onSelectProblem={setSelectedProblemId}
                  onSelectTopicFilter={selectTopicFilter}
                  onSelectLabFilter={selectLabFilter}
                  onShowAuthPrompt={showAuthPrompt}
                />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          variant="card"
          icon={<SearchX size={18} />}
          iconVariant="box"
          title={emptyTitle}
          description={emptyDesc}
          action={
            <Button variant="secondary" className="mt-[8px]" onClick={resetFilters}>
              {hasSearch && !hasActiveFilters ? "Clear Search" : "Reset All Filters"}
            </Button>
          }
        />
      )}
    </div>
  );
};
