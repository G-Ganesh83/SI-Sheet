import React, { useState, useMemo, useCallback } from "react";
import { useTracker } from "../../context/useTracker";
import { usePreferences } from "../../context/usePreferences";
import { useAuth } from "../../context/useAuth";
import { ProblemRow } from "../problems/ProblemRow";
import { ProblemTableColgroup, ProblemTableHead } from "../problems/ProblemTableStructure";
import { ProgressSelectorCard } from "../common/ProgressSelectorCard";
import { SearchInput } from "../common/SearchInput";
import { Badge, Button, EmptyState, Skeleton } from "../ui";
import selectorStyles from "../common/ProgressSelector.module.css";
import tableStyles from "../problems/ProblemTable.module.css";
import { ArrowUpRight, ChevronDown, ChevronUp } from "lucide-react";

const DEFAULT_VISIBLE_TOPICS = 10;

export const TopicsView: React.FC = () => {
  const {
    topicStats,
    problems,
    selectTopicFilter,
    selectLabFilter,
    selectedTopic,
    setSelectedTopic,
    isLoadingCatalog,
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

  const [topicSearch, setTopicSearch] = useState("");
  const [showAllTopics, setShowAllTopics] = useState(false);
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

  const activeTopic = selectedTopic || topicStats[0]?.topic || "";
  const topicProblems = useMemo(
    () => problems.filter((p) => p.topics.includes(activeTopic)),
    [problems, activeTopic]
  );
  const activeStat = useMemo(
    () => topicStats.find((t) => t.topic === activeTopic),
    [topicStats, activeTopic]
  );

  const normalizedQuery = topicSearch.trim().toLowerCase();
  const isSearching = normalizedQuery.length > 0;

  const displayedTopics = useMemo(() => {
    if (isSearching) {
      return topicStats.filter((stat) =>
        stat.topic.toLowerCase().includes(normalizedQuery)
      );
    }
    if (showAllTopics || topicStats.length <= DEFAULT_VISIBLE_TOPICS) {
      return topicStats;
    }
    const baseSlice = topicStats.slice(0, DEFAULT_VISIBLE_TOPICS);
    if (!activeTopic || baseSlice.some((t) => t.topic === activeTopic)) {
      return baseSlice;
    }
    const selectedStat = topicStats.find((t) => t.topic === activeTopic);
    return selectedStat ? [...baseSlice.slice(0, DEFAULT_VISIBLE_TOPICS - 1), selectedStat] : baseSlice;
  }, [topicStats, isSearching, normalizedQuery, showAllTopics, activeTopic]);

  const canToggleAll = !isSearching && topicStats.length > DEFAULT_VISIBLE_TOPICS;

  return (
    <div className="view-container">
      <div className="view-header">
        <div className="view-title-row">
          <div className="view-title-group">
            <h1 className="view-title">Topics</h1>
            <Badge variant="count">{topicStats.length} topics</Badge>
          </div>
          <Button
            variant="secondary"
            onClick={() => selectTopicFilter(activeTopic)}
            disabled={!activeTopic}
            title="Open selected topic in the main problems table"
          >
            <span>Open in Problems Table</span>
            <ArrowUpRight size={13} aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Loading Skeleton */}
      {isLoadingCatalog && problems.length === 0 ? (
        <div className={selectorStyles.progressSelectorGrid} aria-busy="true" aria-label="Loading topics">
          {Array.from({ length: 10 }).map((_, idx) => (
            <Skeleton key={idx} variant="card" />
          ))}
        </div>
      ) : (
        <>
          {/* Compact Topic Selector */}
          <section className={selectorStyles.selectorSection} aria-label="Topic selector">
            <div className={selectorStyles.topicsSelectorToolbar}>
              <SearchInput
                value={topicSearch}
                onChange={setTopicSearch}
                placeholder="Search topics..."
                ariaLabel="Search topics"
                clearAriaLabel="Clear topic filter"
              />

              <div className={selectorStyles.topicsToolbarRight}>
                {isSearching && (
                  <span className={selectorStyles.topicsSearchMeta}>
                    {displayedTopics.length} of {topicStats.length} matching
                  </span>
                )}
                {canToggleAll && (
                  <button
                    type="button"
                    className={selectorStyles.topicsExpandToggle}
                    onClick={() => setShowAllTopics((prev) => !prev)}
                    aria-expanded={showAllTopics}
                  >
                    <span>
                      {showAllTopics ? "Show less" : `View all topics (${topicStats.length})`}
                    </span>
                    {showAllTopics ? (
                      <ChevronUp size={13} aria-hidden="true" />
                    ) : (
                      <ChevronDown size={13} aria-hidden="true" />
                    )}
                  </button>
                )}
              </div>
            </div>

            {displayedTopics.length > 0 ? (
              <div className={selectorStyles.progressSelectorGrid}>
                {displayedTopics.map((stat) => (
                  <ProgressSelectorCard
                    key={stat.topic}
                    title={stat.topic}
                    completed={stat.completed}
                    total={stat.total}
                    isSelected={stat.topic === activeTopic}
                    isAuthenticated={Boolean(user)}
                    onSelect={() => setSelectedTopic(stat.topic)}
                  />
                ))}
              </div>
            ) : (
              <div className={selectorStyles.topicsEmptySearch}>
                <span>No topics match &ldquo;{topicSearch.trim()}&rdquo;.</span>
                <Button variant="secondary" onClick={() => setTopicSearch("")}>
                  Clear filter
                </Button>
              </div>
            )}
          </section>

          {/* Selected Topic Open Summary + Problem Table */}
          {activeTopic && (
            <section className={selectorStyles.selectorDetailSection} aria-labelledby="topics-selected-heading">
              <div className={selectorStyles.selectorDetailHeader}>
                <div className={selectorStyles.selectorDetailHeadingGroup}>
                  <h2 className={selectorStyles.selectorDetailTitle} id="topics-selected-heading">
                    {activeTopic}
                  </h2>
                  <span className={selectorStyles.selectorDetailCount}>
                    {topicProblems.length}{" "}
                    {topicProblems.length === 1 ? "problem" : "problems"}
                  </span>
                </div>

                {user && activeStat && (
                  <div className={selectorStyles.selectorDetailStats}>
                    <span className={selectorStyles.selectorStatCompleted}>
                      {activeStat.completed} completed
                    </span>
                    <span className={selectorStyles.selectorStatSep} aria-hidden="true">
                      ·
                    </span>
                    <span className={selectorStyles.selectorStatInprogress}>
                      {activeStat.inProgress} in progress
                    </span>
                    <span className={selectorStyles.selectorStatSep} aria-hidden="true">
                      ·
                    </span>
                    <span>{activeStat.notStarted} not started</span>
                  </div>
                )}
              </div>

              {topicProblems.length > 0 ? (
                <div className={tableStyles.problemTableContainer}>
                  <table
                    className={`${tableStyles.problemTable} ${tableDensity === "compact" ? tableStyles.densityCompact : ""
                      }`}
                  >
                    <ProblemTableColgroup />
                    <ProblemTableHead />
                    <tbody>
                      {topicProblems.map((problem) => (
                        <ProblemRow
                          key={problem.id}
                          problem={problem}
                          progress={getProgress(problem.id)}
                          isAuthenticated={isAuthenticated}
                          isAdmin={isAdmin}
                          prioritizedTopic={activeTopic}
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
                  title="No problems found for this topic"
                  description="Select another topic from the selector above."
                />
              )}
            </section>
          )}

          {!isLoadingCatalog && topicStats.length === 0 && (
            <EmptyState
              variant="card"
              titleAs="span"
              title="No algorithmic topics found"
              description="Topics will appear once problem data is loaded."
            />
          )}
        </>
      )}
    </div>
  );
};
