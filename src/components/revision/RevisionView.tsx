import React, { useState, useCallback } from "react";
import { useTracker } from "../../context/useTracker";
import { usePreferences } from "../../context/usePreferences";
import { useAuth } from "../../context/useAuth";
import { ProblemRow } from "../problems/ProblemRow";
import { ProblemTableColgroup, ProblemTableHead } from "../problems/ProblemTableStructure";
import { Badge, Button, EmptyState } from "../ui";
import tableStyles from "../problems/ProblemTable.module.css";
import { RotateCcw, LogIn } from "lucide-react";

export const RevisionView: React.FC = () => {
  const {
    revisionProblems,
    setActiveTab,
    getProgress,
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

  return (
    <div className="view-container">
      <div className="view-header">
        <div className="view-title-row">
          <div className="view-title-group">
            <h1 className="view-title">Revision Queue</h1>
            {user ? (
              <Badge variant="pill">
                <RotateCcw size={11} />
                <span>
                  {revisionProblems.length} {revisionProblems.length === 1 ? "problem" : "problems"} marked
                </span>
              </Badge>
            ) : (
              <Badge variant="pill-muted">
                <span>Personal Tracking</span>
              </Badge>
            )}
          </div>
        </div>
      </div>

      {!user ? (
        <EmptyState
          variant="card"
          icon={<RotateCcw size={18} />}
          iconVariant="accent-box"
          title="Sign in to track revision problems"
          description="Flag tricky edge cases or alternate approaches to revisit them anytime. Sign in to start your personal revision queue."
          action={
            <Button variant="primary" className="mt-[8px]" onClick={showAuthPrompt}>
              <LogIn size={13} />
              <span>Sign In with Google</span>
            </Button>
          }
        />
      ) : revisionProblems.length > 0 ? (
        <div className={tableStyles.problemTableContainer}>
          <table
            className={`${tableStyles.problemTable} ${
              tableDensity === "compact" ? tableStyles.densityCompact : ""
            }`}
          >
            <ProblemTableColgroup />
            <ProblemTableHead />
            <tbody>
              {revisionProblems.map((problem) => (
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
          icon={<RotateCcw size={18} />}
          iconVariant="accent-box"
          title="No problems marked for revision"
          description="Check the revision box on any problem to build your custom interview preparation queue."
          action={
            <Button
              variant="secondary"
              className="mt-[8px]"
              onClick={() => setActiveTab("problems")}
            >
              Explore Problems
            </Button>
          }
        />
      )}
    </div>
  );
};
