import React, { useState, useCallback } from "react";
import { useTracker } from "../../context/useTracker";
import { useAuth } from "../../context/useAuth";
import { ProblemRow } from "../problems/ProblemRow";
import { ProblemTableColgroup, ProblemTableHead } from "../problems/ProblemTableStructure";
import { ProgressSelectorCard } from "../common/ProgressSelectorCard";
import { ArrowUpRight } from "lucide-react";

export const LabsView: React.FC = () => {
  const {
    labStats,
    selectLabFilter,
    selectedLab,
    setSelectedLab,
    tableDensity,
    isLoadingCatalog,
    problems,
  } = useTracker();
  const { user } = useAuth();

  const [expandedTopicIds, setExpandedTopicIds] = useState<Set<string>>(() => new Set());

  const handleToggleProblemTopics = useCallback((problemId: string) => {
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

  const selectedDate = selectedLab || labStats[0]?.date || "";
  const activeLab = labStats.find((l) => l.date === selectedDate);

  return (
    <div className="view-container">
      <div className="view-header">
        <div className="view-title-row">
          <div className="view-title-group">
            <h1 className="view-title">Lab Sessions</h1>
            <span className="result-count-badge">{labStats.length} sessions</span>
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => selectLabFilter(selectedDate)}
            disabled={!selectedDate}
            title="Open selected lab in the main problems table"
          >
            <span>Open in Problems Table</span>
            <ArrowUpRight size={13} aria-hidden="true" />
          </button>
        </div>
      </div>

      {isLoadingCatalog && problems.length === 0 ? (
        <div className="progress-selector-grid" aria-busy="true" aria-label="Loading lab sessions">
          {Array.from({ length: 10 }).map((_, idx) => (
            <div key={idx} className="skeleton-card" />
          ))}
        </div>
      ) : (
        <>
          {/* Shared Equal-Height Selector Grid (Chronological Order) */}
          <section className="selector-section" aria-label="Lab session selector">
            <div className="progress-selector-grid">
              {labStats.map((lab) => (
                <ProgressSelectorCard
                  key={lab.date}
                  title={lab.date}
                  completed={lab.completed}
                  total={lab.total}
                  isSelected={lab.date === selectedDate}
                  isAuthenticated={Boolean(user)}
                  onSelect={() => setSelectedLab(lab.date)}
                />
              ))}
            </div>
          </section>

          {/* Selected Lab Open Summary + Problem Table */}
          {activeLab && (
            <section className="selector-detail-section" aria-labelledby="labs-selected-heading">
              <div className="selector-detail-header">
                <div className="selector-detail-heading-group">
                  <h2 className="selector-detail-title" id="labs-selected-heading">
                    {activeLab.date}
                  </h2>
                  <span className="selector-detail-count">
                    {activeLab.total} {activeLab.total === 1 ? "problem" : "problems"}
                  </span>
                </div>

                {user && (
                  <div className="selector-detail-stats">
                    <span className="selector-stat-completed">
                      {activeLab.completed} completed
                    </span>
                    <span className="selector-stat-sep" aria-hidden="true">
                      ·
                    </span>
                    <span className="selector-stat-inprogress">
                      {activeLab.inProgress} in progress
                    </span>
                    <span className="selector-stat-sep" aria-hidden="true">
                      ·
                    </span>
                    <span>{activeLab.notStarted} not started</span>
                  </div>
                )}
              </div>

              {activeLab.problems.length > 0 ? (
                <div className="problem-table-container">
                  <table
                    className={`problem-table ${
                      tableDensity === "compact" ? "density-compact" : ""
                    }`}
                  >
                    <ProblemTableColgroup />
                    <ProblemTableHead />
                    <tbody>
                      {activeLab.problems.map((problem) => (
                        <ProblemRow
                          key={problem.id}
                          problem={problem}
                          isTopicsExpanded={expandedTopicIds.has(problem.id)}
                          onToggleTopics={handleToggleProblemTopics}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="empty-state empty-state-card">
                  <span className="empty-state-title">No problems found for this lab session</span>
                  <p className="empty-state-desc">
                    Select another lab session date above.
                  </p>
                </div>
              )}
            </section>
          )}

          {!isLoadingCatalog && labStats.length === 0 && (
            <div className="empty-state empty-state-card">
              <span className="empty-state-title">No lab sessions found</span>
              <p className="empty-state-desc">
                Lab sessions will appear once problem data is loaded.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
};
