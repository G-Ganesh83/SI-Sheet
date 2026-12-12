import React, { useState, useCallback } from "react";
import { useTracker } from "../../context/useTracker";
import { useAuth } from "../../context/useAuth";
import { ProblemRow } from "../problems/ProblemRow";
import { ProblemTableColgroup, ProblemTableHead } from "../problems/ProblemTableStructure";
import tableStyles from "../problems/ProblemTable.module.css";
import { RotateCcw, LogIn } from "lucide-react";

export const RevisionView: React.FC = () => {
  const { revisionProblems, setActiveTab, tableDensity } = useTracker();
  const { user, showAuthPrompt } = useAuth();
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
              <div className="revision-pill-badge">
                <RotateCcw size={11} />
                <span>
                  {revisionProblems.length} {revisionProblems.length === 1 ? "problem" : "problems"} marked
                </span>
              </div>
            ) : (
              <div className="revision-pill-badge muted">
                <span>Personal Tracking</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {!user ? (
        <div className="empty-state empty-state-card">
          <div className="empty-state-icon-box revision-accent">
            <RotateCcw size={18} />
          </div>
          <h3 className="empty-state-title">Sign in to track revision problems</h3>
          <p className="empty-state-desc">
            Flag tricky edge cases or alternate approaches to revisit them anytime. Sign in to start your personal revision queue.
          </p>
          <button
            type="button"
            className="btn-primary"
            style={{ marginTop: 8 }}
            onClick={showAuthPrompt}
          >
            <LogIn size={13} />
            <span>Sign In with Google</span>
          </button>
        </div>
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
                  isTopicsExpanded={expandedTopicIds.has(problem.id)}
                  onToggleTopics={handleToggleProblemTopics}
                />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-state empty-state-card">
          <div className="empty-state-icon-box revision-accent">
            <RotateCcw size={18} />
          </div>
          <h3 className="empty-state-title">No problems marked for revision</h3>
          <p className="empty-state-desc">
            Check the revision box on any problem to build your custom interview preparation queue.
          </p>
          <button
            type="button"
            className="btn-secondary"
            style={{ marginTop: 8 }}
            onClick={() => setActiveTab("problems")}
          >
            Explore Problems
          </button>
        </div>
      )}
    </div>
  );
};
