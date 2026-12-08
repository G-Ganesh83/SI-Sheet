import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  Circle,
  ExternalLink,
  LogIn,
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
import { RevisionBookmark } from "../common/RevisionBookmark";
import { StatusBadge } from "../common/StatusBadge";
import { ContestPreview } from "../contests/ContestPreview";
import { SidebarTooltip } from "../common/SidebarTooltip";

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

  const isContestLoading = contestStore.loading && contestStore.contests.length === 0;
  const upcomingContestMetricValue = isContestLoading
    ? "—"
    : String(contestBreakdown.upcomingCount);

  return (
    <div className="view-container">
      <div className="dashboard-content-shell">
        {/* Top Command Header */}
        <header className="dash-header">
          <div className="dash-header-row">
            <div className="dash-heading-stack">
              <h1 className="dash-page-title">Dashboard</h1>
            </div>

            <div className="dash-header-actions">
              {!user && (
                <button
                  type="button"
                  className="dash-signin-btn"
                  onClick={() => void signInWithGoogle()}
                >
                  <LogIn size={13} aria-hidden="true" />
                  <span>Sign in</span>
                </button>
              )}
              <button
                type="button"
                className="btn-secondary dash-browse-btn"
                onClick={() => setActiveTab("problems")}
              >
                <span>Browse Problems</span>
                <ArrowRight size={13} aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>

        {/* Level 1: Open Overview Metrics Strip (Thin Vertical Dividers, No Boxed Card) */}
        <section className="dash-metrics-band" aria-label="Workspace overview metrics">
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
                    {inProgressCount > 0 && (
                      <span className="dash-metric-aside">{inProgressCount} active</span>
                    )}
                  </div>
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
                  <span className="dash-metric-label">Revision queue</span>
                  <div className="dash-metric-value-row">
                    <span className="dash-metric-value">{revisionCount}</span>
                  </div>
                </div>

                <div className="dash-metric-cell">
                  <span className="dash-metric-label">Upcoming contests</span>
                  <div className="dash-metric-value-row">
                    <span className="dash-metric-value">{upcomingContestMetricValue}</span>
                    {!isContestLoading && contestBreakdown.liveCount > 0 && (
                      <button
                        type="button"
                        className="dash-metric-live-btn"
                        onClick={() => setActiveTab("contests", { contestStatus: "live" })}
                        title={`View ${contestBreakdown.liveCount} currently running contest${
                          contestBreakdown.liveCount === 1 ? "" : "s"
                        }`}
                        aria-label={`View ${contestBreakdown.liveCount} live contest${
                          contestBreakdown.liveCount === 1 ? "" : "s"
                        }`}
                      >
                        <span>{contestBreakdown.liveCount} live</span>
                      </button>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="dash-metric-cell">
                  <span className="dash-metric-label">Problems</span>
                  <div className="dash-metric-value-row">
                    <span className="dash-metric-value">{totalProblems}</span>
                  </div>
                </div>

                <div className="dash-metric-cell">
                  <span className="dash-metric-label">Topics</span>
                  <div className="dash-metric-value-row">
                    <span className="dash-metric-value">{allTopics.length}</span>
                  </div>
                </div>

                <div className="dash-metric-cell">
                  <span className="dash-metric-label">Lab sessions</span>
                  <div className="dash-metric-value-row">
                    <span className="dash-metric-value">{allLabDates.length}</span>
                  </div>
                </div>

                <div className="dash-metric-cell">
                  <span className="dash-metric-label">Upcoming contests</span>
                  <div className="dash-metric-value-row">
                    <span className="dash-metric-value">{upcomingContestMetricValue}</span>
                    {!isContestLoading && contestBreakdown.liveCount > 0 && (
                      <button
                        type="button"
                        className="dash-metric-live-btn"
                        onClick={() => setActiveTab("contests", { contestStatus: "live" })}
                        title={`View ${contestBreakdown.liveCount} currently running contest${
                          contestBreakdown.liveCount === 1 ? "" : "s"
                        }`}
                        aria-label={`View ${contestBreakdown.liveCount} live contest${
                          contestBreakdown.liveCount === 1 ? "" : "s"
                        }`}
                      >
                        <span>{contestBreakdown.liveCount} live</span>
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </section>

        {/* Level 2: Asymmetric Workspace Grid — Practice & Revision (Left ~55%) + Contests (Right ~45%) */}
        <div className="dash-workspace-grid">
          <div className="dash-practice-col">
            {/* Open Practice List */}
            <section
              className="dash-open-section"
              aria-labelledby="dash-practice-heading"
            >
              <div className="dash-open-header">
                <h2 className="dash-open-title" id="dash-practice-heading">
                  {user ? "Continue practicing" : "Suggested to start"}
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
                              size={11}
                              className="dash-anon-bullet"
                              aria-hidden="true"
                            />
                          )}
                          <span className="dash-problem-title">{p.title}</span>
                        </div>

                        <div className="dash-problem-right">
                          {p.topics[0] && (
                            <span className="dash-problem-topic">{p.topics[0]}</span>
                          )}
                          {user && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              style={{ display: "inline-flex" }}
                            >
                              <RevisionBookmark
                                checked={progress.revision}
                                onChange={() => handleRevisionToggle(p.id)}
                                compact={true}
                              />
                            </div>
                          )}
                          <SidebarTooltip label={`Open on ${p.platform}`} placement="top" inline>
                            <a
                              href={p.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-icon dash-row-ext"
                              onClick={(e) => e.stopPropagation()}
                              aria-label={`Open ${p.title} on ${p.platform}`}
                            >
                              <ExternalLink size={12} aria-hidden="true" />
                            </a>
                          </SidebarTooltip>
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

            {/* Open Revision Queue */}
            <section
              className="dash-open-section"
              aria-labelledby="dash-revision-heading"
            >
              <div className="dash-open-header">
                <div className="dash-open-title-group">
                  <h2 className="dash-open-title" id="dash-revision-heading">
                    Revision queue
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
                            <span className="dash-problem-topic">{p.topics[0]}</span>
                          )}
                          <SidebarTooltip label={`Open on ${p.platform}`} placement="top" inline>
                            <a
                              href={p.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-icon dash-row-ext"
                              onClick={(e) => e.stopPropagation()}
                              aria-label={`Open ${p.title} on ${p.platform}`}
                            >
                              <ExternalLink size={12} aria-hidden="true" />
                            </a>
                          </SidebarTooltip>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="dash-compact-empty">
                  <span>
                    {user
                      ? "No problems flagged yet. Bookmark any problem to review it here."
                      : "Sign in to bookmark tricky problems for targeted interview review."}
                  </span>
                </div>
              )}
            </section>
          </div>

          <div className="dash-contest-col">
            <ContestPreview
              contests={contestStore.contests}
              syncStatus={contestStore.syncStatus}
              loading={contestStore.loading}
              error={contestStore.error}
              nowMs={contestStore.nowMs}
              onRefresh={contestStore.refresh}
            />
          </div>
        </div>

        {/* Level 3: Open Structured Topics Overview */}
        <section
          className="dash-topics-band"
          aria-labelledby="dash-topics-heading"
        >
          <div className="dash-topics-header">
            <h2 className="dash-topics-title" id="dash-topics-heading">
              Topics overview
            </h2>
            <button
              type="button"
              className="section-action"
              onClick={() => setActiveTab("topics")}
            >
              <span>Explore all {topicStats.length} topics</span>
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
