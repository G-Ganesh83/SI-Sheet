import React, { useState, useCallback } from "react";
import { useTracker } from "../../context/useTracker";
import { usePreferences } from "../../context/usePreferences";
import { useAuth } from "../../context/useAuth";
import { ProblemRow } from "../problems/ProblemRow";
import { ProblemTableColgroup, ProblemTableHead } from "../problems/ProblemTableStructure";
import { ProgressSelectorCard } from "../common/ProgressSelectorCard";
import { Badge, Button, EmptyState, Skeleton } from "../ui";
import selectorStyles from "../common/ProgressSelector.module.css";
import tableStyles from "../problems/ProblemTable.module.css";
import { ArrowUpRight } from "lucide-react";

export const LabsView: React.FC = () => {
  const {
    labStats,
    selectLabFilter,
    selectTopicFilter,
    selectedLab,
    setSelectedLab,
    isLoadingCatalog,
    problems,
    getProgress,
    updateStatus,
    toggleRevision,
    saveNotes,
    setSelectedProblemId,
  } = useTracker();
  const { tableDensity } = usePreferences();
  const { user, profile, showAuthPrompt } = useAuth();
  const isAuthenticated = Boolean(user);
  const isAdmin = profile?.role === "admin";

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
            <Badge variant="count">{labStats.length} sessions</Badge>
          </div>
          <Button
            variant="secondary"
            onClick={() => selectLabFilter(selectedDate)}
            disabled={!selectedDate}
            title="Open selected lab in the main problems table"
          >
            <span>Open in Problems Table</span>
            <ArrowUpRight size={13} aria-hidden="true" />
          </Button>
        </div>
      </div>

      {isLoadingCatalog && problems.length === 0 ? (
        <div className={selectorStyles.progressSelectorGrid} aria-busy="true" aria-label="Loading lab sessions">
          {Array.from({ length: 10 }).map((_, idx) => (
            <Skeleton key={idx} variant="card" />
          ))}
        </div>
      ) : (
        <>
          {/* Shared Equal-Height Selector Grid (Chronological Order) */}
          <section className={selectorStyles.selectorSection} aria-label="Lab session selector">
            <div className={selectorStyles.progressSelectorGrid}>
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
            <section className={selectorStyles.selectorDetailSection} aria-labelledby="labs-selected-heading">
              <div className={selectorStyles.selectorDetailHeader}>
                <div className={selectorStyles.selectorDetailHeadingGroup}>
                  <h2 className={selectorStyles.selectorDetailTitle} id="labs-selected-heading">
                    {activeLab.date}
                  </h2>
                  <span className={selectorStyles.selectorDetailCount}>
                    {activeLab.total} {activeLab.total === 1 ? "problem" : "problems"}
                  </span>
                </div>

                {user && (
                  <div className={selectorStyles.selectorDetailStats}>
                    <span className={selectorStyles.selectorStatCompleted}>
                      {activeLab.completed} completed
                    </span>
                    <span className={selectorStyles.selectorStatSep} aria-hidden="true">
                      ·
                    </span>
                    <span className={selectorStyles.selectorStatInprogress}>
                      {activeLab.inProgress} in progress
                    </span>
                    <span className={selectorStyles.selectorStatSep} aria-hidden="true">
                      ·
                    </span>
                    <span>{activeLab.notStarted} not started</span>
                  </div>
                )}
              </div>

              {activeLab.problems.length > 0 ? (
                <div className={tableStyles.problemTableContainer}>
                  <table
                    className={`${tableStyles.problemTable} ${
                      tableDensity === "compact" ? tableStyles.densityCompact : ""
                    }`}
                  >
                    <ProblemTableColgroup />
                    <ProblemTableHead />
                    <tbody>
                      {activeLab.problems.map((problem) => (
                        <ProblemRow
                          key={problem.id}
                          problem={problem}
                          progress={getProgress(problem.id)}
                          isAuthenticated={isAuthenticated}
                          isAdmin={isAdmin}
                          isTopicsExpanded={expandedTopicIds.has(problem.id)}
                          onToggleTopics={handleToggleProblemTopics}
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
                  titleAs="span"
                  title="No problems found for this lab session"
                  description="Select another lab session date above."
                />
              )}
            </section>
          )}

          {!isLoadingCatalog && labStats.length === 0 && (
            <EmptyState
              variant="card"
              titleAs="span"
              title="No lab sessions found"
              description="Lab sessions will appear once problem data is loaded."
            />
          )}
        </>
      )}
    </div>
  );
};
