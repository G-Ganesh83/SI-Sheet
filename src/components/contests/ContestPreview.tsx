import React from "react";
import { ArrowRight, Calendar, CalendarClock, ExternalLink, RefreshCw } from "lucide-react";
import { useTracker } from "../../context/useTracker";
import { useContests } from "../../hooks/useContests";
import type { Contest, ContestSyncStatus } from "../../types/contest";
import {
  classifyContestCategory,
  doesContestOverlapRange,
  formatCompactContestScheduleIst,
  formatContestCountdown,
  formatContestDateTimeIst,
  formatContestDuration,
  formatFreshnessRelative,
  getContestCountdownParts,
  getContestStatus,
  getIstWeekRange,
  pickDashboardPreviewContests,
  PLATFORM_META,
  sanitizeExternalContestUrl,
} from "../../utils/contestUtils";
import { CalendarMenu } from "./CalendarMenu";
import { PlatformIcon } from "./PlatformIcon";
import { SidebarTooltip } from "../common/SidebarTooltip";

const MAX_DASHBOARD_CONTESTS = 4;

interface ContestPreviewProps {
  contests?: Contest[];
  syncStatus?: ContestSyncStatus | null;
  loading?: boolean;
  error?: string | null;
  nowMs?: number;
  onRefresh?: () => Promise<void>;
  dragHandle?: React.ReactNode;
}

export const ContestPreview: React.FC<ContestPreviewProps> = (props) => {
  const { setActiveTab } = useTracker();
  const fallbackStore = useContests();

  const contests = props.contests ?? fallbackStore.contests;
  const syncStatus = props.syncStatus !== undefined ? props.syncStatus : fallbackStore.syncStatus;
  const loading = props.loading ?? fallbackStore.loading;
  const error = props.error !== undefined ? props.error : fallbackStore.error;
  const nowMs = props.nowMs ?? fallbackStore.nowMs;
  const refresh = props.onRefresh ?? fallbackStore.refresh;

  const currentWeek = getIstWeekRange(nowMs, 0);
  const weekContests = contests.filter((contest) =>
    doesContestOverlapRange(contest, currentWeek.weekStartMs, currentWeek.weekEndMs)
  );

  const {
    highlighted,
    secondary,
    totalActiveCount,
    upcomingCount,
    liveCount,
    completedCount,
  } = pickDashboardPreviewContests(weekContests, nowMs, MAX_DASHBOARD_CONTESTS);

  const freshnessLabel = formatFreshnessRelative(
    syncStatus?.last_successful_at ?? syncStatus?.updated_at,
    nowMs
  );

  const nextWeek = getIstWeekRange(nowMs, 1);
  const nextWeekUpcomingCount = contests.filter((contest) => {
    if (!doesContestOverlapRange(contest, nextWeek.weekStartMs, nextWeek.weekEndMs)) return false;
    const status = getContestStatus(contest, nowMs);
    return status === "upcoming" || status === "starting_soon";
  }).length;

  const renderFeaturedContest = (contest: Contest) => {
    const status = getContestStatus(contest, nowMs);
    const category = classifyContestCategory(contest, nowMs);
    const countdownParts = getContestCountdownParts(contest, nowMs);
    const duration = formatContestDuration(contest.duration_seconds);
    const schedule = formatContestDateTimeIst(contest.starts_at);
    const safeUrl = sanitizeExternalContestUrl(contest.contest_url, contest.platform);
    const platformLabel = PLATFORM_META[contest.platform].label;

    const statusText =
      status === "live"
        ? "Live"
        : status === "starting_soon"
          ? "Starting soon"
          : "Next up";

    return (
      <div className="dash-contest-featured">
        <div className="dash-contest-featured-left">
          <PlatformIcon platform={contest.platform} size="featured" />
        </div>

        <div className="dash-contest-featured-main">
          <div className="dash-contest-featured-label-row">
            <span className="dash-contest-platform-label">{platformLabel}</span>
            <span className="dash-contest-meta-dot" aria-hidden="true">
              ·
            </span>
            {status === "live" ? (
              <span className="contest-status-pill is-live">
                <span className="contest-live-dot" aria-hidden="true" />
                <span>Live</span>
              </span>
            ) : status === "starting_soon" ? (
              <span className="contest-status-pill is-starting-soon">Starting soon</span>
            ) : (
              <span className="dash-contest-secondary-label">{statusText}</span>
            )}
            {category !== "regular" && category !== "completed" && category !== "cancelled" && (
              <>
                <span className="dash-contest-meta-dot" aria-hidden="true">
                  ·
                </span>
                <span className="dash-contest-secondary-label">
                  {category === "practice" ? "Practice" : "Extended"}
                </span>
              </>
            )}
          </div>

          <div className="dash-contest-featured-title-row">
            <SidebarTooltip
              label={contest.title}
              placement="top"
              disabled={contest.title.length <= 36}
              inline
            >
              {safeUrl ? (
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="dash-contest-featured-title"
                >
                  {contest.title}
                </a>
              ) : (
                <span className="dash-contest-featured-title">{contest.title}</span>
              )}
            </SidebarTooltip>
          </div>

          <div className="dash-contest-featured-meta">
            <span className="dash-contest-meta-datum">{schedule}</span>
            <span className="dash-contest-meta-dot" aria-hidden="true">
              ·
            </span>
            <span className="dash-contest-meta-duration">{duration}</span>
          </div>
        </div>

        <div className="dash-contest-featured-right">
          <div className="dash-contest-countdown-block">
            {countdownParts.label && (
              <span className="dash-contest-countdown-label">{countdownParts.label}</span>
            )}
            <span
              className={`dash-contest-countdown-value ${
                status === "live"
                  ? "is-live"
                  : status === "starting_soon"
                    ? "is-starting-soon"
                    : ""
              }`}
            >
              {countdownParts.value}
            </span>
          </div>

          <div className="dash-contest-featured-actions">
            <CalendarMenu contest={contest} iconOnly />
            {safeUrl && (
              <SidebarTooltip label={`Open on ${platformLabel}`} placement="top" inline>
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-icon dash-icon-action"
                  aria-label={`Open ${contest.title} on ${platformLabel}`}
                >
                  <ExternalLink size={13} aria-hidden="true" />
                </a>
              </SidebarTooltip>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <section
      className="dashboard-section dash-contest-card"
      aria-labelledby="dashboard-contests-heading"
    >
      <div className="dash-contest-header">
        <div className="dash-contest-header-row">
          <div className="dash-contest-title-group">
            {props.dragHandle}
            <h2 className="dash-contest-title" id="dashboard-contests-heading">
              <CalendarClock size={14} aria-hidden="true" />
              <span>This week&apos;s contests</span>
            </h2>
          </div>

          <button
            type="button"
            className="section-action dash-contest-calendar-btn"
            onClick={() => setActiveTab("contests")}
          >
            <span>View calendar</span>
            <ArrowRight size={12} aria-hidden="true" />
          </button>
        </div>

        <div className="dash-contest-header-meta-row">
          <span className="dash-contest-header-range">{currentWeek.label}</span>
          {!loading && (
            <span className="dash-contest-header-counts">
              {liveCount > 0 && upcomingCount > 0
                ? `${liveCount} live, ${upcomingCount} upcoming`
                : liveCount > 0
                  ? `${liveCount} live`
                  : upcomingCount > 0
                    ? `${upcomingCount} upcoming`
                    : completedCount > 0
                      ? `${completedCount} completed`
                      : "0 scheduled"}
            </span>
          )}
        </div>
      </div>

      {loading && contests.length === 0 ? (
        <div className="dash-contest-skeletons" aria-live="polite" aria-busy="true">
          <div className="contest-skeleton-row is-tall" />
          <div className="contest-skeleton-row" />
          <div className="contest-skeleton-row" />
        </div>
      ) : error && contests.length === 0 ? (
        <div className="contest-inline-notice">
          <span>Unable to load this week&apos;s contests.</span>
          <button
            type="button"
            className="btn-secondary contest-inline-retry"
            onClick={() => void refresh()}
          >
            <RefreshCw size={12} aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      ) : highlighted ? (
        <div className="dash-contest-body">
          {renderFeaturedContest(highlighted)}

          {secondary.length > 0 ? (
            <ul className="dash-agenda-list" aria-label="More contests this week">
              {secondary.map((contest) => {
                const status = getContestStatus(contest, nowMs);
                const category = classifyContestCategory(contest, nowMs);
                const dateTime = formatCompactContestScheduleIst(contest.starts_at, nowMs);
                const duration = formatContestDuration(contest.duration_seconds);
                const safeUrl = sanitizeExternalContestUrl(contest.contest_url, contest.platform);
                const platformLabel = PLATFORM_META[contest.platform].label;

                return (
                  <li key={contest.id} className="dash-agenda-row">
                    <PlatformIcon platform={contest.platform} size="row" />

                    <div className="dash-agenda-main">
                      <div className="dash-agenda-title-line">
                        <SidebarTooltip
                          label={contest.title}
                          placement="top"
                          disabled={contest.title.length <= 34}
                          inline
                        >
                          {safeUrl ? (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="dash-agenda-title-link"
                            >
                              {contest.title}
                            </a>
                          ) : (
                            <span className="dash-agenda-title-link">{contest.title}</span>
                          )}
                        </SidebarTooltip>
                      </div>

                      <div className="dash-agenda-submeta">
                        <span className="dash-agenda-date">{dateTime}</span>
                        <span aria-hidden="true">·</span>
                        <span>{platformLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{duration}</span>
                        {status === "live" && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="dash-agenda-status is-live">Live</span>
                          </>
                        )}
                        {status === "starting_soon" && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="dash-agenda-status is-soon">
                              {formatContestCountdown(contest, nowMs)}
                            </span>
                          </>
                        )}
                        {category !== "regular" && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{category === "practice" ? "Practice" : "Extended"}</span>
                          </>
                        )}
                      </div>
                    </div>

                    {safeUrl && (
                      <SidebarTooltip label={`Open on ${platformLabel}`} placement="top" inline>
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-icon dash-agenda-ext"
                          aria-label={`Open ${contest.title} on ${platformLabel}`}
                        >
                          <ExternalLink size={13} aria-hidden="true" />
                        </a>
                      </SidebarTooltip>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="dash-contest-single-note">
              <span>No other contests this week.</span>
              <button
                type="button"
                className="section-action"
                onClick={() => setActiveTab("contests")}
              >
                <span>
                  {nextWeekUpcomingCount > 0
                    ? `View ${nextWeekUpcomingCount} upcoming`
                    : "View upcoming contests"}
                </span>
                <ArrowRight size={12} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="dash-contest-empty-state">
          <Calendar size={20} strokeWidth={1.6} className="dash-contest-empty-icon" aria-hidden="true" />
          <p className="dash-contest-empty-title">
            {completedCount > 0
              ? `No upcoming contests left this week (${completedCount} completed).`
              : "No contests scheduled for this week."}
          </p>
          <button
            type="button"
            className="section-action"
            onClick={() => setActiveTab("contests")}
          >
            <span>
              {nextWeekUpcomingCount > 0
                ? `View ${nextWeekUpcomingCount} upcoming contests`
                : "View upcoming contests"}
            </span>
            <ArrowRight size={12} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="dash-contest-footer">
        <div className="contest-footer-meta">
          <span>IST (UTC+05:30)</span>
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
            <span>+{totalActiveCount - MAX_DASHBOARD_CONTESTS} more this week</span>
            <ArrowRight size={12} aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
};
