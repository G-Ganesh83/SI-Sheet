import React from "react";
import { useTracker } from "../../context/useTracker";
import { useAuth } from "../../context/useAuth";
import { ProblemRow } from "../problems/ProblemRow";
import { Tags, ArrowUpRight } from "lucide-react";

export const TopicsView: React.FC = () => {
  const {
    topicStats,
    problems,
    selectTopicFilter,
    selectedTopic,
    setSelectedTopic,
    isLoadingCatalog,
  } = useTracker();
  const { user } = useAuth();

  const activeTopic = selectedTopic || topicStats[0]?.topic || "";
  const topicProblems = problems.filter((p) => p.topics.includes(activeTopic));
  const activeStat = topicStats.find((t) => t.topic === activeTopic);

  return (
    <div className="view-container">
      <div className="view-header">
        <div className="view-title-row">
          <div className="view-title-group">
            <h1 className="view-title">Algorithmic Topics</h1>
            <span className="result-count-badge">
              {topicStats.length} topics
            </span>
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => selectTopicFilter(activeTopic)}
            disabled={!activeTopic}
            title="Open selected topic in the main problems table"
          >
            <span>Open in Problems Table</span>
            <ArrowUpRight size={13} />
          </button>
        </div>
        <p className="view-subtitle">
          Organize and revise DSA problems by algorithmic paradigm, data structure, and concept
        </p>
      </div>

      {/* Loading Skeleton */}
      {isLoadingCatalog && problems.length === 0 ? (
        <div className="overview-grid" aria-busy="true" aria-label="Loading topics">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="skeleton-card" />
          ))}
        </div>
      ) : (
        <>
          {/* Topics Grid */}
          <div className="overview-grid">
            {topicStats.map((stat) => {
              const isSelected = stat.topic === activeTopic;
              const percentage = stat.total > 0 ? Math.round((stat.completed / stat.total) * 100) : 0;
              const isCompleted = Boolean(user && stat.total > 0 && stat.completed === stat.total);
              return (
                <div
                  key={stat.topic}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  className={`overview-card ${isSelected ? "selected" : ""}`}
                  onClick={() => setSelectedTopic(stat.topic)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedTopic(stat.topic);
                    }
                  }}
                >
                  <div className="overview-card-header">
                    <span className="overview-card-title">
                      {stat.topic}
                    </span>
                    <span className={`overview-card-count ${isCompleted ? "completed" : ""}`}>
                      {user ? `${stat.completed} / ${stat.total}` : `${stat.total} problems`}
                    </span>
                  </div>

                  {user && (
                    <div className="mini-bar">
                      <div className="mini-bar-fill" style={{ width: `${percentage}%` }} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Selected Topic Problems View */}
          {activeTopic && (
            <div key={activeTopic} className="topic-detail-section">
              <div className="detail-header-card">
                <div className="detail-header-left">
                  <Tags size={15} className="detail-header-icon" />
                  <h2 className="detail-header-title">
                    {activeTopic}
                  </h2>
                  <span className="detail-header-count">
                    ({topicProblems.length} {topicProblems.length === 1 ? "problem" : "problems"})
                  </span>
                </div>

            {user && activeStat && (
              <span className="detail-header-stats">
                <span className="stat-completed-val">{activeStat.completed} completed</span>
                <span className="stat-sep">•</span>
                <span>{activeStat.inProgress} in progress</span>
                <span className="stat-sep">•</span>
                <span>{activeStat.notStarted} not started</span>
              </span>
            )}
          </div>

          {topicProblems.length > 0 ? (
            <div className="problem-table-container">
              <table className="problem-table">
                <thead>
                  <tr>
                    <th style={{ width: "130px" }}>Status</th>
                    <th>Problem</th>
                    <th style={{ minWidth: "160px" }}>Topics</th>
                    <th style={{ width: "130px" }}>Lab Dates</th>
                    <th style={{ width: "80px", textAlign: "center" }}>Revision</th>
                    <th style={{ width: "80px", textAlign: "center" }}>Notes</th>
                    <th style={{ width: "50px", textAlign: "right" }}>Open</th>
                  </tr>
                </thead>
                <tbody>
                  {topicProblems.map((problem) => (
                    <ProblemRow key={problem.id} problem={problem} />
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state empty-state-card">
              <span className="empty-state-title">No problems found for this topic</span>
              <p className="empty-state-desc">Select another topic from the catalog above.</p>
            </div>
          )}
        </div>
      )}

      {!isLoadingCatalog && topicStats.length === 0 && (
        <div className="empty-state empty-state-card">
          <span className="empty-state-title">No algorithmic topics found</span>
          <p className="empty-state-desc">Topics will appear once problem data is loaded.</p>
        </div>
      )}
        </>
      )}
    </div>
  );
};
