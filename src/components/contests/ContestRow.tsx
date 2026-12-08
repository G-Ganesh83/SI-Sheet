import React from "react";
import { ArrowUpRight, Clock } from "lucide-react";
import type { Contest, ContestStatus } from "../../types/contest";
import {
  formatContestCountdown,
  formatContestDateTimeIst,
  formatContestDuration,
  formatContestTimeRangeIst,
  getContestStatus,
  PLATFORM_META,
  sanitizeExternalContestUrl,
} from "../../utils/contestUtils";
import { CalendarMenu } from "./CalendarMenu";
import { PlatformIcon } from "./PlatformIcon";

interface ContestRowProps {
  contest: Contest;
  nowMs: number;
  variant?: "preview-highlight" | "preview-compact" | "agenda";
}

function getStatusPillInfo(status: ContestStatus): { label: string; className: string } | null {
  switch (status) {
    case "live":
      return { label: "Live", className: "contest-status-pill is-live" };
    case "starting_soon":
      return { label: "Starting soon", className: "contest-status-pill is-starting-soon" };
    case "completed":
      return { label: "Completed", className: "contest-status-pill is-completed" };
    case "cancelled":
      return { label: "Cancelled", className: "contest-status-pill is-cancelled" };
    case "upcoming":
    default:
      return null;
  }
}

export const ContestRow: React.FC<ContestRowProps> = ({
  contest,
  nowMs,
  variant = "agenda",
}) => {
  const status = getContestStatus(contest, nowMs);
  const statusPill = getStatusPillInfo(status);
  const countdown = formatContestCountdown(contest, nowMs);
  const durationLabel = formatContestDuration(contest.duration_seconds);
  const scheduleLabel =
    variant === "agenda"
      ? formatContestTimeRangeIst(contest.starts_at, contest.ends_at)
      : formatContestDateTimeIst(contest.starts_at);
  const safeUrl = sanitizeExternalContestUrl(contest.contest_url, contest.platform);
  const canAddToCalendar = status !== "completed" && status !== "cancelled";
  const isCompletedOrCancelled = status === "completed" || status === "cancelled";
  const platformLabel = PLATFORM_META[contest.platform].label;

  return (
    <article
      className={`contest-row is-${variant} ${status === "live" ? "is-live-row" : ""} ${
        isCompletedOrCancelled ? "is-muted-row" : ""
      }`}
    >
      <div className="contest-row-identity">
        <PlatformIcon platform={contest.platform} size="agenda" />

        <div className="contest-row-main">
          <div className="contest-row-top">
            <span className="contest-row-platform-name">{platformLabel}</span>
            {statusPill && (
              <span className={statusPill.className}>
                {status === "live" && <span className="contest-live-dot" aria-hidden="true" />}
                <span>{statusPill.label}</span>
              </span>
            )}
          </div>

          <div className="contest-row-title-wrap">
            {safeUrl ? (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="contest-row-title-link"
              >
                <span>{contest.title}</span>
                <ArrowUpRight size={13} className="contest-external-arrow" aria-hidden="true" />
              </a>
            ) : (
              <span className="contest-row-title-text">{contest.title}</span>
            )}
          </div>

          <div className="contest-row-meta">
            <span className="contest-meta-item">
              <Clock size={12} aria-hidden="true" />
              <span>{scheduleLabel}</span>
            </span>
            <span className="contest-meta-duration">{durationLabel}</span>
          </div>
        </div>
      </div>

      <div className="contest-row-actions">
        <span
          className={`contest-countdown ${
            status === "live"
              ? "is-live"
              : status === "starting_soon"
                ? "is-starting-soon"
                : ""
          }`}
        >
          {countdown}
        </span>

        <div className="contest-action-buttons">
          {canAddToCalendar && (
            <CalendarMenu contest={contest} compact={variant === "preview-compact"} />
          )}
          {safeUrl && (
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="contest-open-link"
              aria-label={`Open ${contest.title} on ${platformLabel}`}
            >
              <span>Open</span>
              <ArrowUpRight size={12} aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
    </article>
  );
};
