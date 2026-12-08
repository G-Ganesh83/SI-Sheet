import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import { useContests } from "../../hooks/useContests";
import type { ContestPlatform } from "../../types/contest";
import {
  doesContestOverlapRange,
  formatContestDayHeaderIst,
  formatFreshnessRelative,
  getIstWeekRange,
  getWeekOffsetFromIsoDate,
  groupContestsByIstDay,
  isSyncDataStale,
  PLATFORM_META,
  splitAndSortWeekContests,
} from "../../utils/contestUtils";
import { ContestRow } from "./ContestRow";

type PlatformFilter = "all" | ContestPlatform;

const VALID_PLATFORMS: ReadonlySet<string> = new Set([
  "all",
  "leetcode",
  "codechef",
  "codeforces",
]);

function readUrlFilters(): { weekOffset: number; platform: PlatformFilter } {
  if (typeof window === "undefined") {
    return { weekOffset: 0, platform: "all" };
  }
  const params = new URLSearchParams(window.location.search);
  const weekParam = params.get("week");
  const platformParam = params.get("platform");
  const weekOffset = weekParam ? getWeekOffsetFromIsoDate(weekParam) : 0;
  const platform =
    platformParam && VALID_PLATFORMS.has(platformParam)
      ? (platformParam as PlatformFilter)
      : "all";
  return { weekOffset, platform };
}

export const ContestsView: React.FC = () => {
  const { contests, syncStatus, loading, refreshing, error, fromCache, nowMs, refresh } =
    useContests();

  const initialFilters = useMemo(() => readUrlFilters(), []);
  const [weekOffset, setWeekOffset] = useState<number>(initialFilters.weekOffset);
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>(initialFilters.platform);
  const [showCompleted, setShowCompleted] = useState<boolean>(initialFilters.weekOffset < 0);

  const selectedWeek = useMemo(() => getIstWeekRange(nowMs, weekOffset), [nowMs, weekOffset]);

  // Keep query params synchronized cleanly without mutating history.state (preserves scrollKey)
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.pathname !== "/contests") return;

    const params = new URLSearchParams();
    if (weekOffset !== 0) {
      params.set("week", selectedWeek.weekStartIsoDate);
    }
    if (platformFilter !== "all") {
      params.set("platform", platformFilter);
    }
    const qs = params.toString();
    const targetUrl = qs ? `/contests?${qs}` : "/contests";
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (targetUrl !== currentUrl) {
      window.history.replaceState(window.history.state, "", targetUrl);
    }
  }, [weekOffset, platformFilter, selectedWeek.weekStartIsoDate]);

  useEffect(() => {
    const handlePopState = () => {
      const next = readUrlFilters();
      setWeekOffset(next.weekOffset);
      setPlatformFilter(next.platform);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const weekContestsAllPlatforms = useMemo(
    () =>
      contests.filter((contest) =>
        doesContestOverlapRange(contest, selectedWeek.weekStartMs, selectedWeek.weekEndMs)
      ),
    [contests, selectedWeek.weekStartMs, selectedWeek.weekEndMs]
  );

  const platformCounts = useMemo(() => {
    const counts: Record<PlatformFilter, number> = {
      all: weekContestsAllPlatforms.length,
      leetcode: 0,
      codechef: 0,
      codeforces: 0,
    };
    for (const contest of weekContestsAllPlatforms) {
      counts[contest.platform] += 1;
    }
    return counts;
  }, [weekContestsAllPlatforms]);

  const filteredWeekContests = useMemo(
    () =>
      platformFilter === "all"
        ? weekContestsAllPlatforms
        : weekContestsAllPlatforms.filter((contest) => contest.platform === platformFilter),
    [weekContestsAllPlatforms, platformFilter]
  );

  const { activeOrUpcoming, completedOrCancelled } = useMemo(
    () => splitAndSortWeekContests(filteredWeekContests, nowMs),
    [filteredWeekContests, nowMs]
  );

  const groupedUpcomingByDay = useMemo(
    () => groupContestsByIstDay(activeOrUpcoming),
    [activeOrUpcoming]
  );

  const horizonEndMs = syncStatus?.horizon_end
    ? Date.parse(syncStatus.horizon_end)
    : nowMs + 45 * 86400 * 1000;
  const horizonStartMs = syncStatus?.horizon_start
    ? Date.parse(syncStatus.horizon_start)
    : nowMs - 14 * 86400 * 1000;

  const isBeyondFutureHorizon = selectedWeek.weekStartMs > horizonEndMs;
  const isBeforePastWindow = selectedWeek.weekEndMs < horizonStartMs;

  const freshnessLabel = formatFreshnessRelative(
    syncStatus?.last_successful_at ?? syncStatus?.updated_at,
    nowMs
  );
  const stale =
    isSyncDataStale(syncStatus?.last_successful_at, nowMs) ||
    syncStatus?.last_status === "error";

  const shouldExpandCompleted =
    showCompleted || weekOffset < 0 || activeOrUpcoming.length === 0;

  return (
    <div className="view-container">
      <div className="contests-shell">
        <div className="view-header">
          <div className="view-title-row">
            <h1 className="view-title">Contest Calendar</h1>
            <div className="contests-header-actions">
              {freshnessLabel && (
                <span className={`contest-freshness-pill ${stale ? "is-stale" : ""}`}>
                  {stale && <AlertCircle size={12} aria-hidden="true" />}
                  <span>{freshnessLabel}</span>
                </span>
              )}
              <button
                type="button"
                className="btn-secondary"
                onClick={() => void refresh()}
                disabled={refreshing}
                aria-label="Refresh contest schedule"
              >
                <RefreshCw
                  size={13}
                  className={refreshing ? "contest-spin" : ""}
                  aria-hidden="true"
                />
                <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
              </button>
            </div>
          </div>
          <p className="view-subtitle">
            Upcoming and ongoing competitive programming contests across LeetCode, CodeChef, and
            Codeforces · All times in IST (Asia/Kolkata).
          </p>
        </div>

        {(error || stale) && (
          <div className="contest-status-banner" role="status">
            <div className="contest-status-banner-text">
              <AlertCircle size={14} aria-hidden="true" />
              <span>
                {error && contests.length > 0
                  ? `Showing ${fromCache ? "cached" : "saved"} schedule — unable to reach server.`
                  : error
                    ? "Unable to fetch contest schedule right now."
                    : syncStatus?.last_status === "error"
                      ? "Latest background sync reported an upstream delay; showing last confirmed schedule."
                      : "Schedule refresh is slightly behind the 30-minute cadence."}
              </span>
            </div>
            <button
              type="button"
              className="btn-secondary contest-inline-retry"
              onClick={() => void refresh()}
              disabled={refreshing}
            >
              Retry
            </button>
          </div>
        )}

        {/* Week Navigation + Platform Filter Bar */}
        <div className="contests-toolbar">
          <div className="contests-week-nav" role="group" aria-label="Week selection">
            <button
              type="button"
              className="btn-icon contest-week-arrow"
              onClick={() => setWeekOffset((w) => Math.max(-4, w - 1))}
              disabled={weekOffset <= -4}
              aria-label="Previous week"
              title="Previous week"
            >
              <ChevronLeft size={15} aria-hidden="true" />
            </button>

            <div className="contest-week-display">
              <CalendarClock size={14} aria-hidden="true" />
              <span className="contest-week-range-text">{selectedWeek.label}</span>
              <span className="contest-week-tag">
                {weekOffset === 0 ? "This week" : weekOffset === 1 ? "Next week" : "IST week"}
              </span>
            </div>

            <button
              type="button"
              className="btn-icon contest-week-arrow"
              onClick={() => setWeekOffset((w) => Math.min(7, w + 1))}
              disabled={weekOffset >= 7}
              aria-label="Next week"
              title="Next week"
            >
              <ChevronRight size={15} aria-hidden="true" />
            </button>

            {weekOffset !== 0 && (
              <button
                type="button"
                className="btn-secondary contest-today-btn"
                onClick={() => setWeekOffset(0)}
              >
                This week
              </button>
            )}
          </div>

          <div className="contests-platform-filters" role="group" aria-label="Filter by platform">
            {(["all", "leetcode", "codechef", "codeforces"] as PlatformFilter[]).map((key) => {
              const label = key === "all" ? "All" : PLATFORM_META[key].label;
              const isActive = platformFilter === key;
              return (
                <button
                  key={key}
                  type="button"
                  className={`contest-filter-pill ${isActive ? "is-active" : ""}`}
                  onClick={() => setPlatformFilter(key)}
                  aria-pressed={isActive}
                >
                  <span>{label}</span>
                  <span className="contest-filter-count">{platformCounts[key]}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Agenda Body */}
        {loading && contests.length === 0 ? (
          <div className="contest-agenda-loading" aria-live="polite" aria-busy="true">
            <div className="contest-skeleton-row is-tall" />
            <div className="contest-skeleton-row is-tall" />
            <div className="contest-skeleton-row is-tall" />
          </div>
        ) : activeOrUpcoming.length === 0 && completedOrCancelled.length === 0 ? (
          <div className="contest-empty-card">
            <CalendarClock size={20} className="contest-empty-icon" aria-hidden="true" />
            <h2 className="contest-empty-title">
              {isBeyondFutureHorizon
                ? "Beyond published schedule horizon"
                : isBeforePastWindow
                  ? "Outside synced history window"
                  : platformFilter !== "all"
                    ? `No ${PLATFORM_META[platformFilter].label} contests in this week`
                    : "No contests scheduled for this week"}
            </h2>
            <p className="contest-empty-desc">
              {isBeyondFutureHorizon
                ? "Contests are synchronized up to 45 days ahead. Check back closer to this week."
                : isBeforePastWindow
                  ? "Historical contest details are shown for recent weeks only."
                  : platformFilter !== "all" && weekContestsAllPlatforms.length > 0
                    ? `There are ${weekContestsAllPlatforms.length} contests on other platforms during ${selectedWeek.label}.`
                    : `No contests from LeetCode, CodeChef, or Codeforces overlap ${selectedWeek.label} (IST).`}
            </p>
            <div className="contest-empty-actions">
              {platformFilter !== "all" && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setPlatformFilter("all")}
                >
                  Show all platforms
                </button>
              )}
              {weekOffset !== 0 && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setWeekOffset(0)}
                >
                  Back to this week
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="contest-agenda-sections">
            {groupedUpcomingByDay.length > 0 ? (
              groupedUpcomingByDay.map((group) => (
                <section
                  key={group.isoDate}
                  className="contest-day-group"
                  aria-label={formatContestDayHeaderIst(group.isoDate, nowMs)}
                >
                  <div className="contest-day-header">
                    <span className="contest-day-title">
                      {formatContestDayHeaderIst(group.isoDate, nowMs)}
                    </span>
                    <span className="contest-day-count">{group.contests.length}</span>
                  </div>
                  <div className="contest-day-rows">
                    {group.contests.map((contest) => (
                      <ContestRow
                        key={contest.id}
                        contest={contest}
                        nowMs={nowMs}
                        variant="agenda"
                      />
                    ))}
                  </div>
                </section>
              ))
            ) : (
              <div className="contest-quiet-banner">
                <span>No upcoming contests left in this week.</span>
                <button
                  type="button"
                  className="section-action"
                  onClick={() => setWeekOffset((w) => Math.min(7, w + 1))}
                >
                  Next week
                  <ChevronRight size={12} aria-hidden="true" />
                </button>
              </div>
            )}

            {completedOrCancelled.length > 0 && (
              <section className="contest-completed-group" aria-label="Completed contests">
                <button
                  type="button"
                  className="contest-completed-toggle"
                  aria-expanded={shouldExpandCompleted}
                  onClick={() => setShowCompleted((prev) => !prev)}
                >
                  <span className="contest-day-title">
                    Completed / past in this week ({completedOrCancelled.length})
                  </span>
                  <ChevronDown
                    size={14}
                    className={`contest-chevron ${shouldExpandCompleted ? "is-open" : ""}`}
                    aria-hidden="true"
                  />
                </button>

                {shouldExpandCompleted && (
                  <div className="contest-day-rows contest-completed-rows">
                    {completedOrCancelled.map((contest) => (
                      <ContestRow
                        key={contest.id}
                        contest={contest}
                        nowMs={nowMs}
                        variant="agenda"
                      />
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        <footer className="contests-attribution-footer">
          <span>
            Contest schedule updated automatically every 30 minutes · Default timezone: IST
            (UTC+05:30)
          </span>
          <a
            href="https://clist.by"
            target="_blank"
            rel="noopener noreferrer"
            className="contest-attribution-link"
          >
            Powered by CLIST
          </a>
        </footer>
      </div>
    </div>
  );
};
