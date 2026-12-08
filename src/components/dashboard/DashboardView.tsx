import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  Circle,
  ExternalLink,
  LogIn,
  RotateCcw,
  Tags,
} from "lucide-react";
import { useAuth } from "../../context/useAuth";
import { useTracker } from "../../context/useTracker";
import { useContests } from "../../hooks/useContests";
import type { ProblemStatus } from "../../types/tracker";
import {
  doesContestOverlapRange,
  getIstWeekRange,
  getWeekContestBreakdown,
} from "../../utils/contestUtils";
import {
  selectDashboardPracticeProblems,
  selectDashboardTopics,
} from "../../utils/dashboardUtils";
import { RevisionCheckbox } from "../common/RevisionCheckbox";
import { StatusBadge } from "../common/StatusBadge";
import { ContestPreview } from "../contests/ContestPreview";

export const DashboardView: React.FC = () => {
  const [openStatusProblemId, setOpenStatusProblemId] = useState<string | null>(null);
  const { user, signInWithGoogle, showAuthPrompt } = useAuth();
  const {
    totalProblems,
    completedCount,
    inProgressCount,
    revisionCount,
    completionPercentage,
    inProgressProblems,
    recentWorkedProblems,
    revisionProblems,
    topicStats,
    problems,
    setSelectedProblemId,
    setActiveTab,
    selectTopicFilter,
    getProgress,
    updateStatus,
    toggleRevision,
    allTopics,
    allLabDates,
    isLoadingCatalog,
  } = useTracker();

  const contestStore = useContests();

  const currentWeek = useMemo(
    () => getIstWeekRange(contestStore.nowMs, 0),
    [contestStore.nowMs]
  );

  const contestBreakdown = useMemo(() => {
    const weekContests = contestStore.contests.filter((contest) =>
      doesContestOverlapRange(contest, currentWeek.weekStartMs, currentWeek.weekEndMs)
    );
    return getWeekContestBreakdown(weekContests, contestStore.nowMs);
  }, [contestStore.contests, contestStore.nowMs, currentWeek.weekStartMs, currentWeek.weekEndMs]);

  const practiceProblems = useMemo(
    () =>
      selectDashboardPracticeProblems({
        isAuthenticated: Boolean(user),
        problems,
        inProgressProblems,
        recentWorkedProblems,
        getProgress,
        limit: 4,
      }),
    [user, problems, inProgressProblems, recentWorkedProblems, getProgress]
  );

  const visibleTopics = useMemo(
    () => selectDashboardTopics(topicStats, Boolean(user), 8),
    [topicStats, user]
  );

  const handleStatusChange = (problemId: string, status: ProblemStatus) => {
    if (!user) {
      showAuthPrompt();
      return;
    }
    updateStatus(problemId, status);
  };

  const handleRevisionToggle = (problemId: string) => {
    if (!user) {
      showAuthPrompt();
      return;
    }
    toggleRevision(problemId);
  };

  const upcomingContestSublabel =
    contestStore.loading && contestStore.contests.length === 0
      ? "Syncing schedule"
      : contestBreakdown.liveCount > 0
        ? `${contestBreakdown.liveCount} live now · IST`
        : "This week · IST";

  const upcomingContestMetricValue =
    contestStore.loading && contestStore.contests.length === 0
      ? "—"
      : String(contestBreakdown.upcomingCount);

  return (
    <div className="view-container">
      <div className="dashboard-content-shell">
        {/* Compact Command Header */}
        <header className="view-header dash-header">
          <div className="view-title-row">
            <div className="dash-heading-stack">
              <h1 className="view-title">Dashboard</h1>
              <p className="view-subtitle">Your coding workspace</p>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setActiveTab("problems")}
            >
              <span>Browse Problems</span>
              <ArrowRight size={13} aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Level 1: Compact Overview Metrics Strip */}
        <section className="dash-metrics-container" aria-label="Workspace metrics">
          <div className="dash-metrics-strip">
            {user ? (
              <>
                <div className="dash-metric-cell">
                  <span className="dash-metric-label">Solved</span>
                  <div className="dash-metric-value-row">
                    <span className="dash-metric-value">
                      {completedCount}
                      <span className="dash-metric-denom"> / {totalProblems}</span>
                    </span>
                  </div>
                  <span className="dash-metric-sub">{inProgressCount} in progress</span>
                </div>

                <div className="dash-metric-cell">
                  <span className="dash-metric-label">Completion</span>
                  <div className="dash-metric-value-row">
                    <span className="dash-metric-value">{completionPercentage}%</span>
                  </div>
                  <div
                    className="dash-metric-progress-track"
                    role="progressbar"
                    aria-valuenow={completionPercentage}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Overall problem completion"
                  >
                    <div
                      className="dash-metric-progress-fill"
                      style={{ width: `${completionPercentage}%` }}
                    />
                  </div>
                </div>

                <div className="dash-metric-cell">
                  <span className="dash-metric-label">Revision Queue</span>
                  <div className="dash-metric-value-row">
                    <span className="dash-metric-value">{revisionCount}</span>
                  </div>
                  <span className="dash-metric-sub">
                    {revisionCount === 1 ? "Flagged problem" : "Flagged problems"}
                  </span>
                </div>

                <div className="dash-metric-cell">
                  <span className="dash-metric-label">Upcoming Contests</span>
                  <div className="dash-metric-value-row">
                    <span className="dash-metric-value">{upcomingContestMetricValue}</span>
                  </div>
                  <span className="dash-metric-sub">{upcomingContestSublabel}</span>
                </div>
              </>
            ) : (
              <>
                <div className="dash-metric-cell">
                  <span className="dash-metric-label">Total Problems</span>
                  <div className="dash-metric-value-row">
                    <span className="dash-metric-value">{totalProblems}</span>
                  </div>
                  <span className="dash-metric-sub">Curated catalog</span>
                </div>

                <div className="dash-metric-cell">
                  <span className="dash-metric-label">Available Topics</span>
                  <div className="dash-metric-value-row">
                    <span className="dash-metric-value">{allTopics.length}</span>
                  </div>
                  <span className="dash-metric-sub">DSA categories</span>
                </div>

                <div className="dash-metric-cell">
                  <span className="dash-metric-label">Lab Sessions</span>
                  <div className="dash-metric-value-row">
                    <span className="dash-metric-value">{allLabDates.length}</span>
                  </div>
                  <span className="dash-metric-sub">Assigned sets</span>
                </div>

                <div className="dash-metric-cell">
                  <span className="dash-metric-label">Upcoming Contests</span>
                  <div className="dash-metric-value-row">
                    <span className="dash-metric-value">{upcomingContestMetricValue}</span>
                  </div>
                  <span className="dash-metric-sub">{upcomingContestSublabel}</span>
                </div>
              </>
            )}
          </div>

          {!user && (
            <div className="dash-auth-bar">
              <span className="dash-auth-bar-text">
                Sign in with Google to track solved problems, personal notes, and revisions.
              </span>
              <button
                type="button"
                className="btn-secondary dash-auth-btn"
                onClick={() => void signInWithGoogle()}
              >
                <LogIn size={12} aria-hidden="true" />
                <span>Sign in</span>
              </button>
            </div>
          )}
        </section>

        {/* Level 2: Asymmetric Two-Column Workspace Grid */}
        <div className="dash-workspace-grid">
          {/* Left Column (~58%): Weekly Contests */}
          <div className="dash-primary-col">
            <ContestPreview
              contests={contestStore.contests}
              syncStatus={contestStore.syncStatus}
              loading={contestStore.loading}
              error={contestStore.error}
              nowMs={contestStore.nowMs}
              onRefresh={contestStore.refresh}
            />
          </div>

          {/* Right Column (~42%): Practice & Revision Queue */}
          <div className="dash-secondary-col">
            {/* Practice Panel */}
            <section
              className="dashboard-section dash-list-section"
              aria-labelledby="dash-practice-heading"
            >
              <div className="section-title-row">
                <h2 className="section-title" id="dash-practice-heading">
                  <BookOpen
                    size={13}
                    style={{ color: "var(--status-in-progress)" }}
                    aria-hidden="true"
                  />
                  <span>{user ? "Continue practicing" : "Suggested to start"}</span>
                </h2>
                <button
                  type="button"
                  className="section-action"
                  onClick={() => setActiveTab("problems")}
                >
                  <span>All problems</span>
                  <ArrowRight size={12} aria-hidden="true" />
                </button>
              </div>

              {isLoadingCatalog && problems.length === 0 ? (
                <div className="dash-list-skeletons" aria-busy="true" aria-label="Loading problems">
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <div key={idx} className="skeleton-row" />
                  ))}
                </div>
              ) : practiceProblems.length > 0 ? (
                <div className="dash-hairline-list">
                  {practiceProblems.map((p, index) => {
                    const progress = getProgress(p.id);
                    const isDropdownOpen = openStatusProblemId === p.id;
                    return (
                      <div
                        key={p.id}
                        className={`dash-problem-row ${isDropdownOpen ? "dropdown-open" : ""}`}
                        data-tour-id={index === 0 ? "progress-controls" : undefined}
                        onClick={() => setSelectedProblemId(p.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedProblemId(p.id);
                          }
                        }}
                        role="button"
                        tabIndex={0}
                        title="Open problem details & notes"
                      >
                        <div className="dash-problem-left">
                          {user ? (
                            <div
                              className="compact-status-control"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <StatusBadge
                                status={progress.status}
                                onChange={(s) => handleStatusChange(p.id, s)}
                                compact={true}
                                onOpenChange={(isOpen) =>
                                  setOpenStatusProblemId(isOpen ? p.id : null)
                                }
                              />
                            </div>
                          ) : (
                            <Circle
                              size={12}
                              className="dash-anon-bullet"
                              aria-hidden="true"
                            />
                          )}
                          <span className="dash-problem-title">{p.title}</span>
                        </div>

                        <div className="dash-problem-right">
                          {p.topics[0] && (
                            <span className="compact-item-tag">{p.topics[0]}</span>
                          )}
                          {user && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              style={{ display: "inline-flex" }}
                            >
                              <RevisionCheckbox
                                checked={progress.revision}
                                onChange={() => handleRevisionToggle(p.id)}
                                compact={true}
                              />
                            </div>
                          )}
                          <a
                            href={p.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-icon dash-row-ext"
                            onClick={(e) => e.stopPropagation()}
                            title={`Open ${p.title} on ${p.platform}`}
                            aria-label={`Open ${p.title} on ${p.platform}`}
                          >
                            <ExternalLink size={12} aria-hidden="true" />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="dash-compact-empty">
                  <span>All catalog problems are completed.</span>
                  <button
                    type="button"
                    className="section-action"
                    onClick={() => setActiveTab("problems")}
                  >
                    Review catalog
                  </button>
                </div>
              )}
            </section>

            {/* Revision Queue Panel */}
            <section
              className="dashboard-section dash-list-section"
              aria-labelledby="dash-revision-heading"
            >
              <div className="section-title-row">
                <div className="dash-section-heading-group">
                  <h2 className="section-title" id="dash-revision-heading">
                    <RotateCcw
                      size={13}
                      style={{ color: "var(--revision-color)" }}
                      aria-hidden="true"
                    />
                    <span>Revision Queue</span>
                  </h2>
                  {user && (
                    <span className="section-count-badge">{revisionCount}</span>
                  )}
                </div>

                {user && (
                  <button
                    type="button"
                    className="section-action"
                    onClick={() => setActiveTab("revision")}
                  >
                    <span>Open queue</span>
                    <ArrowRight size={12} aria-hidden="true" />
                  </button>
                )}
              </div>

              {user && revisionProblems.length > 0 ? (
                <div className="dash-hairline-list">
                  {revisionProblems.slice(0, 3).map((p) => {
                    const progress = getProgress(p.id);
                    const isDropdownOpen = openStatusProblemId === p.id;
                    return (
                      <div
                        key={p.id}
                        className={`dash-problem-row ${isDropdownOpen ? "dropdown-open" : ""}`}
                        onClick={() => setSelectedProblemId(p.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedProblemId(p.id);
                          }
                        }}
                        role="button"
                        tabIndex={0}
                        title="Inspect problem & notes"
                      >
                        <div className="dash-problem-left">
                          <div
                            className="compact-status-control"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <StatusBadge
                              status={progress.status}
                              onChange={(s) => handleStatusChange(p.id, s)}
                              compact={true}
                              onOpenChange={(isOpen) =>
                                setOpenStatusProblemId(isOpen ? p.id : null)
                              }
                            />
                          </div>
                          <span className="dash-problem-title">{p.title}</span>
                        </div>

                        <div className="dash-problem-right">
                          {p.topics[0] && (
                            <span className="compact-item-tag">{p.topics[0]}</span>
                          )}
                          <a
                            href={p.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-icon dash-row-ext"
                            onClick={(e) => e.stopPropagation()}
                            title={`Open ${p.title} on ${p.platform}`}
                            aria-label={`Open ${p.title} on ${p.platform}`}
                          >
                            <ExternalLink size={12} aria-hidden="true" />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="dash-compact-empty">
                  <span>
                    {user
                      ? "No problems flagged yet. Bookmark tricky problems from any row to review them here."
                      : "Sign in to bookmark tricky problems and keep a targeted revision queue."}
                  </span>
                </div>
              )}
            </section>
          </div>
        </div>

        {/* Level 3: Compact Topic Overview */}
        <section
          className="dashboard-section dash-topics-section"
          aria-labelledby="dash-topics-heading"
        >
          <div className="section-title-row">
            <h2 className="section-title" id="dash-topics-heading">
              <Tags size={13} style={{ color: "var(--text-secondary)" }} aria-hidden="true" />
              <span>Topics Overview</span>
            </h2>
            <button
              type="button"
              className="section-action"
              onClick={() => setActiveTab("topics")}
            >
              <span>Explore All Topics ({topicStats.length})</span>
              <ArrowRight size={12} aria-hidden="true" />
            </button>
          </div>

          {isLoadingCatalog && problems.length === 0 ? (
            <div className="dash-topic-grid" aria-busy="true" aria-label="Loading topics">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div key={idx} className="skeleton-row" />
              ))}
            </div>
          ) : (
            <div className="dash-topic-grid">
              {visibleTopics.map((t) => {
                const pct = t.total > 0 ? Math.round((t.completed / t.total) * 100) : 0;
                return (
                  <button
                    key={t.topic}
                    type="button"
                    className="dash-topic-row"
                    onClick={() => selectTopicFilter(t.topic)}
                    title={`Filter problems by ${t.topic}`}
                  >
                    <span className="dash-topic-name">{t.topic}</span>

                    <div className="dash-topic-meta">
                      {user ? (
                        <>
                          <span className="dash-topic-count">
                            {t.completed} / {t.total}
                          </span>
                          <span className="dash-topic-bar" aria-hidden="true">
                            <span
                              className="dash-topic-bar-fill"
                              style={{ width: `${pct}%` }}
                            />
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="dash-topic-count">{t.total} problems</span>
                          <ChevronRight
                            size={13}
                            className="dash-topic-chevron"
                            aria-hidden="true"
                          />
                        </>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
