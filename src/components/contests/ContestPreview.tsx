import React from "react";
import { ArrowRight, CalendarClock, RefreshCw } from "lucide-react";
import { useTracker } from "../../context/useTracker";
import { useContests } from "../../hooks/useContests";
import {
  doesContestOverlapRange,
  formatFreshnessRelative,
  getIstWeekRange,
  pickDashboardPreviewContests,
} from "../../utils/contestUtils";
import { ContestRow } from "./ContestRow";

const MAX_DASHBOARD_CONTESTS = 4;

export const ContestPreview: React.FC = () => {
  const { setActiveTab } = useTracker();
  const { contests, syncStatus, loading, error, nowMs, refresh } = useContests();

  const currentWeek = getIstWeekRange(nowMs, 0);
  const weekContests = contests.filter((contest) =>
    doesContestOverlapRange(contest, currentWeek.weekStartMs, currentWeek.weekEndMs)
  );

  const { highlighted, secondary, totalActiveCount, completedCount } = pickDashboardPreviewContests(
    weekContests,
    nowMs,
    MAX_DASHBOARD_CONTESTS
  );

  const freshnessLabel = formatFreshnessRelative(
    syncStatus?.last_successful_at ?? syncStatus?.updated_at,
    nowMs
  );

  const nextWeek = getIstWeekRange(nowMs, 1);
  const nextWeekCount = contests.filter((contest) =>
    doesContestOverlapRange(contest, nextWeek.weekStartMs, nextWeek.weekEndMs)
  ).length;

  return (
    <section
      className="dashboard-section contest-preview-section"
      aria-labelledby="dashboard-contests-heading"
    >
      <div className="section-title-row">
        <div className="contest-section-heading-left">
          <div className="section-title" id="dashboard-contests-heading">
            <CalendarClock size={13} aria-hidden="true" />
            <span>This week&apos;s contests</span>
          </div>
          <span className="contest-week-chip">{currentWeek.label} · IST</span>
          {!loading && totalActiveCount > 0 && (
            <span className="section-count-badge">{totalActiveCount} upcoming</span>
          )}
        </div>

        <button
          type="button"
          className="section-action"
          onClick={() => setActiveTab("contests")}
        >
          <span>View calendar</span>
          <ArrowRight size={12} aria-hidden="true" />
        </button>
      </div>

      {loading && contests.length === 0 ? (
        <div className="contest-loading-stack" aria-live="polite" aria-busy="true">
          <div className="contest-skeleton-row" />
          <div className="contest-skeleton-row" />
        </div>
      ) : error && contests.length === 0 ? (
        <div className="contest-inline-notice">
          <span>Unable to load this week&apos;s contests right now.</span>
          <button type="button" className="btn-secondary contest-inline-retry" onClick={() => void refresh()}>
            <RefreshCw size={12} aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      ) : highlighted ? (
        <div className="contest-preview-list">
          <ContestRow contest={highlighted} nowMs={nowMs} variant="preview-highlight" />
          {secondary.map((contest) => (
            <ContestRow
              key={contest.id}
              contest={contest}
              nowMs={nowMs}
              variant="preview-compact"
            />
          ))}
        </div>
      ) : (
        <div className="contest-inline-empty">
          <p className="contest-inline-empty-text">
            {completedCount > 0
              ? `No upcoming contests left this week (${completedCount} already completed).`
              : "No upcoming contests scheduled for this week."}
          </p>
          <button
            type="button"
            className="section-action"
            onClick={() => setActiveTab("contests")}
          >
            <span>
              {nextWeekCount > 0
                ? `See ${nextWeekCount} next week`
                : "Open contest calendar"}
            </span>
            <ArrowRight size={12} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="contest-preview-footer">
        <div className="contest-footer-meta">
          <span>LeetCode · CodeChef · Codeforces</span>
          <span aria-hidden="true">·</span>
          <span>All times IST</span>
          {freshnessLabel && (
            <>
              <span aria-hidden="true">·</span>
              <span>{freshnessLabel}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <a
            href="https://clist.by"
            target="_blank"
            rel="noopener noreferrer"
            className="contest-attribution-link"
          >
            Powered by CLIST
          </a>
        </div>

        {totalActiveCount > MAX_DASHBOARD_CONTESTS && (
          <button
            type="button"
            className="section-action"
            onClick={() => setActiveTab("contests")}
          >
            <span>View all {totalActiveCount}</span>
            <ArrowRight size={12} aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
};
