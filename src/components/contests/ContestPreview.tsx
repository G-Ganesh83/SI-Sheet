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
import { Button, getIconButtonClasses } from "../ui";
import styles from "./ContestPreview.module.css";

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
      <div className={styles.dashContestFeatured}>
        <div className={styles.dashContestFeaturedLeft}>
          <PlatformIcon platform={contest.platform} size="featured" />
        </div>

        <div className={styles.dashContestFeaturedMain}>
          <div className={styles.dashContestFeaturedLabelRow}>
            <span className={styles.dashContestPlatformLabel}>{platformLabel}</span>
            <span className={styles.dashContestMetaDot} aria-hidden="true">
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
              <span className={styles.dashContestSecondaryLabel}>{statusText}</span>
            )}
            {category !== "regular" && category !== "completed" && category !== "cancelled" && (
              <>
                <span className={styles.dashContestMetaDot} aria-hidden="true">
                  ·
                </span>
                <span className={styles.dashContestSecondaryLabel}>
                  {category === "practice" ? "Practice" : "Extended"}
                </span>
              </>
            )}
          </div>

          <div className={styles.dashContestFeaturedTitleRow}>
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
                  className={styles.dashContestFeaturedTitle}
                >
                  {contest.title}
                </a>
              ) : (
                <span className={styles.dashContestFeaturedTitle}>{contest.title}</span>
              )}
            </SidebarTooltip>
          </div>

          <div className={styles.dashContestFeaturedMeta}>
            <span className={styles.dashContestMetaDatum}>{schedule}</span>
            <span className={styles.dashContestMetaDot} aria-hidden="true">
              ·
            </span>
            <span className={styles.dashContestMetaDuration}>{duration}</span>
          </div>
        </div>

        <div className={styles.dashContestFeaturedRight}>
          <div className={styles.dashContestCountdownBlock}>
            {countdownParts.label && (
              <span className={styles.dashContestCountdownLabel}>{countdownParts.label}</span>
            )}
            <span
              className={`${styles.dashContestCountdownValue} ${
                status === "live"
                  ? styles.isLive
                  : status === "starting_soon"
                    ? styles.isStartingSoon
                    : ""
              }`}
            >
              {countdownParts.value}
            </span>
          </div>

          <div className={styles.dashContestFeaturedActions}>
            <CalendarMenu contest={contest} iconOnly />
            {safeUrl && (
              <SidebarTooltip label={`Open on ${platformLabel}`} placement="top" inline>
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={getIconButtonClasses({ className: styles.dashIconAction })}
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
      className={styles.dashContestCard}
      aria-labelledby="dashboard-contests-heading"
    >
      <div className={styles.dashContestHeader}>
        <div className={styles.dashContestHeaderRow}>
          <div className={styles.dashContestTitleGroup}>
            {props.dragHandle}
            <h2 className={styles.dashContestTitle} id="dashboard-contests-heading">
              <CalendarClock size={14} aria-hidden="true" />
              <span>This week&apos;s contests</span>
            </h2>
          </div>

          <button
            type="button"
            className={`section-action ${styles.dashContestCalendarBtn}`}
            onClick={() => setActiveTab("contests")}
          >
            <span>View calendar</span>
            <ArrowRight size={12} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.dashContestHeaderMetaRow}>
          <span className={styles.dashContestHeaderRange}>{currentWeek.label}</span>
          {!loading && (
            <span className={styles.dashContestHeaderCounts}>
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
        <div className={styles.dashContestSkeletons} aria-live="polite" aria-busy="true">
          <div className="contest-skeleton-row is-tall" />
          <div className="contest-skeleton-row" />
          <div className="contest-skeleton-row" />
        </div>
      ) : error && contests.length === 0 ? (
        <div className="contest-inline-notice">
          <span>Unable to load this week&apos;s contests.</span>
          <Button
            variant="secondary"
            className="contest-inline-retry"
            onClick={() => void refresh()}
          >
            <RefreshCw size={12} aria-hidden="true" />
            <span>Retry</span>
          </Button>
        </div>
      ) : highlighted ? (
        <div className={styles.dashContestBody}>
          {renderFeaturedContest(highlighted)}

          {secondary.length > 0 ? (
            <ul className={styles.dashAgendaList} aria-label="More contests this week">
              {secondary.map((contest) => {
                const status = getContestStatus(contest, nowMs);
                const category = classifyContestCategory(contest, nowMs);
                const dateTime = formatCompactContestScheduleIst(contest.starts_at, nowMs);
                const duration = formatContestDuration(contest.duration_seconds);
                const safeUrl = sanitizeExternalContestUrl(contest.contest_url, contest.platform);
                const platformLabel = PLATFORM_META[contest.platform].label;

                return (
                  <li key={contest.id} className={styles.dashAgendaRow}>
                    <PlatformIcon platform={contest.platform} size="row" />

                    <div className={styles.dashAgendaMain}>
                      <div className={styles.dashAgendaTitleLine}>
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
                              className={styles.dashAgendaTitleLink}
                            >
                              {contest.title}
                            </a>
                          ) : (
                            <span className={styles.dashAgendaTitleLink}>{contest.title}</span>
                          )}
                        </SidebarTooltip>
                      </div>

                      <div className={styles.dashAgendaSubmeta}>
                        <span className={styles.dashAgendaDate}>{dateTime}</span>
                        <span aria-hidden="true">·</span>
                        <span>{platformLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{duration}</span>
                        {status === "live" && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className={`${styles.dashAgendaStatus} ${styles.isLive}`}>Live</span>
                          </>
                        )}
                        {status === "starting_soon" && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className={`${styles.dashAgendaStatus} ${styles.isSoon}`}>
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
                          className={getIconButtonClasses({ className: styles.dashAgendaExt })}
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
            <div className={styles.dashContestSingleNote}>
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
        <div className={styles.dashContestEmptyState}>
          <Calendar size={20} strokeWidth={1.6} className={styles.dashContestEmptyIcon} aria-hidden="true" />
          <p className={styles.dashContestEmptyTitle}>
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

      <div className={styles.dashContestFooter}>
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
