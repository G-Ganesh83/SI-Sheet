import type {
  Contest,
  ContestCategory,
  ContestPlatform,
  ContestStatus,
  ContestWeekRange,
} from "../types/contest";

export const CONTEST_TIMEZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const STARTING_SOON_WINDOW_MS = 60 * 60 * 1000;

export const PLATFORM_META: Record<
  ContestPlatform,
  { label: string; shortLabel: string; accentColor: string }
> = {
  leetcode: { label: "LeetCode", shortLabel: "LC", accentColor: "#ffa116" },
  codechef: { label: "CodeChef", shortLabel: "CC", accentColor: "#a47148" },
  codeforces: { label: "Codeforces", shortLabel: "CF", accentColor: "#3b82f6" },
};

const ALLOWED_CONTEST_HOSTS: Record<ContestPlatform, readonly string[]> = {
  leetcode: ["leetcode.com", "www.leetcode.com", "contest.leetcode.com"],
  codechef: ["codechef.com", "www.codechef.com"],
  codeforces: ["codeforces.com", "www.codeforces.com"],
};

const istDatePartsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: CONTEST_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

const istMonthDayFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: CONTEST_TIMEZONE,
  month: "short",
  day: "numeric",
});

const istDayHeaderFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: CONTEST_TIMEZONE,
  weekday: "long",
  month: "short",
  day: "numeric",
});

const istTimeFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: CONTEST_TIMEZONE,
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

const istDateTimeFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: CONTEST_TIMEZONE,
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

export interface IstDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number; // 0 = Sun, 1 = Mon, ..., 6 = Sat
  isoDate: string; // YYYY-MM-DD in IST
}

export function getIstDateParts(input: Date | number | string): IstDateParts {
  const date = typeof input === "number" || typeof input === "string" ? new Date(input) : input;
  const parts = istDatePartsFormatter.formatToParts(date);
  const byType: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      byType[part.type] = Number(part.value);
    }
  }
  const year = byType.year;
  const month = byType.month;
  const day = byType.day;
  const hour = byType.hour === 24 ? 0 : byType.hour;
  const minute = byType.minute;
  const second = byType.second;
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const isoDate = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  return { year, month, day, hour, minute, second, weekday, isoDate };
}

export function getIstWeekRange(reference: Date | number = Date.now(), weekOffset = 0): ContestWeekRange {
  const parts = getIstDateParts(reference);
  // Shift Monday -> 0, Tuesday -> 1, ..., Sunday -> 6
  const daysSinceMonday = (parts.weekday + 6) % 7;
  const mondayUtcMidnightMs =
    Date.UTC(parts.year, parts.month - 1, parts.day - daysSinceMonday + weekOffset * 7, 0, 0, 0);
  const weekStartMs = mondayUtcMidnightMs - IST_OFFSET_MS;
  const weekEndMs = weekStartMs + 7 * DAY_MS;

  const startParts = getIstDateParts(weekStartMs);
  const endInclusiveParts = getIstDateParts(weekEndMs - 1);
  const startLabel = istMonthDayFormatter.format(new Date(weekStartMs));
  const endLabel = istMonthDayFormatter.format(new Date(weekEndMs - 1));

  return {
    weekStartMs,
    weekEndMs,
    weekStartIsoDate: startParts.isoDate,
    weekOffset,
    label:
      startParts.month === endInclusiveParts.month
        ? `${startLabel} – ${endInclusiveParts.day}`
        : `${startLabel} – ${endLabel}`,
  };
}

export function getWeekOffsetFromIsoDate(
  weekIsoDate: string | null | undefined,
  referenceNowMs = Date.now()
): number {
  if (!weekIsoDate || !/^\d{4}-\d{2}-\d{2}$/.test(weekIsoDate)) return 0;
  const [y, m, d] = weekIsoDate.split("-").map(Number);
  if (!y || !m || !d) return 0;
  const targetIstMidday = Date.UTC(y, m - 1, d, 12, 0, 0) - IST_OFFSET_MS;
  if (!Number.isFinite(targetIstMidday)) return 0;

  const currentMonday = getIstWeekRange(referenceNowMs, 0).weekStartMs;
  const targetMonday = getIstWeekRange(targetIstMidday, 0).weekStartMs;
  const diffWeeks = Math.round((targetMonday - currentMonday) / (7 * DAY_MS));
  // Clamp navigable offset sensibly to history & horizon bounds
  return Math.max(-8, Math.min(8, diffWeeks));
}

export function doesContestOverlapRange(
  contest: Pick<Contest, "starts_at" | "ends_at">,
  rangeStartMs: number,
  rangeEndMs: number
): boolean {
  const startMs = Date.parse(contest.starts_at);
  const endMs = Date.parse(contest.ends_at);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return false;
  return startMs < rangeEndMs && endMs > rangeStartMs;
}

export function getContestStatus(
  contest: Pick<Contest, "starts_at" | "ends_at" | "is_cancelled">,
  nowMs = Date.now()
): ContestStatus {
  if (contest.is_cancelled) return "cancelled";
  const startMs = Date.parse(contest.starts_at);
  const endMs = Date.parse(contest.ends_at);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return "upcoming";

  if (nowMs >= endMs) return "completed";
  if (nowMs >= startMs && nowMs < endMs) return "live";
  if (startMs - nowMs <= STARTING_SOON_WINDOW_MS) return "starting_soon";
  return "upcoming";
}

const STATUS_PRIORITY: Record<ContestStatus, number> = {
  live: 0,
  starting_soon: 1,
  upcoming: 2,
  completed: 3,
  cancelled: 4,
};

const PRACTICE_TITLE_REGEX = /\b(practice|unrated practice|warm[- ]?up|virtual practice|training|mock)\b/i;
const EXTENDED_CHALLENGE_TITLE_REGEX =
  /\b(challenge|marathon|long|camp|cup|series|open|hackathon|season|stage)\b/i;

/**
 * Conservatively classify active contests into regular timed rounds, practice
 * sessions, or extended multi-day challenges without fabricating provider fields
 * or classifying solely by duration (e.g. 3h Rated Monday Munch stays regular).
 */
export function classifyContestCategory(
  contest: Pick<Contest, "title" | "starts_at" | "ends_at" | "duration_seconds" | "is_cancelled">,
  nowMs = Date.now()
): ContestCategory {
  const status = getContestStatus(contest, nowMs);
  if (status === "cancelled") return "cancelled";
  if (status === "completed") return "completed";

  const title = contest.title ?? "";
  if (PRACTICE_TITLE_REGEX.test(title)) {
    return "practice";
  }

  const durationSeconds = Number.isFinite(contest.duration_seconds) ? contest.duration_seconds : 0;
  if (
    (durationSeconds >= 24 * 3600 && EXTENDED_CHALLENGE_TITLE_REGEX.test(title)) ||
    durationSeconds >= 72 * 3600
  ) {
    return "extended";
  }

  return "regular";
}

function getDashboardPriorityRank(contest: Contest, nowMs = Date.now()): number {
  const status = getContestStatus(contest, nowMs);
  const category = classifyContestCategory(contest, nowMs);

  const statusTier = status === "live" ? 0 : status === "starting_soon" ? 1 : status === "upcoming" ? 2 : 3;
  if (statusTier === 3) return 99;

  const categoryTier = category === "regular" ? 0 : category === "extended" ? 1 : 2;
  // Regular contests (live -> starting soon -> upcoming) outrank extended and practice events
  return categoryTier * 3 + statusTier;
}

export function compareActiveContests(a: Contest, b: Contest, nowMs = Date.now()): number {
  const statusA = getContestStatus(a, nowMs);
  const statusB = getContestStatus(b, nowMs);
  const prioDiff = STATUS_PRIORITY[statusA] - STATUS_PRIORITY[statusB];
  if (prioDiff !== 0) return prioDiff;

  const startDiff = Date.parse(a.starts_at) - Date.parse(b.starts_at);
  if (startDiff !== 0) return startDiff;

  if (a.platform !== b.platform) return a.platform.localeCompare(b.platform);
  return a.title.localeCompare(b.title);
}

export function compareDashboardContests(a: Contest, b: Contest, nowMs = Date.now()): number {
  const rankDiff = getDashboardPriorityRank(a, nowMs) - getDashboardPriorityRank(b, nowMs);
  if (rankDiff !== 0) return rankDiff;

  const startDiff = Date.parse(a.starts_at) - Date.parse(b.starts_at);
  if (startDiff !== 0) return startDiff;

  if (a.platform !== b.platform) return a.platform.localeCompare(b.platform);
  return a.title.localeCompare(b.title);
}

export interface WeekContestBreakdown {
  upcomingCount: number;
  liveCount: number;
  completedCount: number;
  cancelledCount: number;
  activeCount: number;
}

export function getWeekContestBreakdown(
  weekContests: readonly Contest[],
  nowMs = Date.now()
): WeekContestBreakdown {
  let upcomingCount = 0;
  let liveCount = 0;
  let completedCount = 0;
  let cancelledCount = 0;

  for (const contest of weekContests) {
    const status = getContestStatus(contest, nowMs);
    if (status === "live") {
      liveCount += 1;
    } else if (status === "starting_soon" || status === "upcoming") {
      upcomingCount += 1;
    } else if (status === "completed") {
      completedCount += 1;
    } else if (status === "cancelled") {
      cancelledCount += 1;
    }
  }

  return {
    upcomingCount,
    liveCount,
    completedCount,
    cancelledCount,
    activeCount: liveCount + upcomingCount,
  };
}

export function splitAndSortWeekContests(
  contests: readonly Contest[],
  nowMs = Date.now()
): {
  activeOrUpcoming: Contest[];
  completedOrCancelled: Contest[];
} {
  const activeOrUpcoming: Contest[] = [];
  const completedOrCancelled: Contest[] = [];

  for (const contest of contests) {
    const status = getContestStatus(contest, nowMs);
    if (status === "completed" || status === "cancelled") {
      completedOrCancelled.push(contest);
    } else {
      activeOrUpcoming.push(contest);
    }
  }

  activeOrUpcoming.sort((a, b) => compareActiveContests(a, b, nowMs));
  completedOrCancelled.sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at));

  return { activeOrUpcoming, completedOrCancelled };
}

export function pickDashboardPreviewContests(
  weekContests: readonly Contest[],
  nowMs = Date.now(),
  maxTotal = 4
): {
  highlighted: Contest | null;
  secondary: Contest[];
  totalActiveCount: number;
  upcomingCount: number;
  liveCount: number;
  completedCount: number;
} {
  const breakdown = getWeekContestBreakdown(weekContests, nowMs);
  const { activeOrUpcoming } = splitAndSortWeekContests(weekContests, nowMs);
  const ranked = [...activeOrUpcoming].sort((a, b) => compareDashboardContests(a, b, nowMs));
  const highlighted = ranked[0] ?? null;
  const secondary = ranked.slice(1, Math.max(1, maxTotal));

  return {
    highlighted,
    secondary,
    totalActiveCount: breakdown.activeCount,
    upcomingCount: breakdown.upcomingCount,
    liveCount: breakdown.liveCount,
    completedCount: breakdown.completedCount,
  };
}

export function formatCompactContestScheduleIst(startsAt: string, nowMs = Date.now()): string {
  const startDate = new Date(startsAt);
  const startIsoDate = getIstDateParts(startDate).isoDate;
  const todayIso = getIstDateParts(nowMs).isoDate;
  const tomorrowIso = getIstDateParts(nowMs + DAY_MS).isoDate;
  const timePart = istTimeFormatter.format(startDate);

  if (startIsoDate === todayIso) return `Today, ${timePart}`;
  if (startIsoDate === tomorrowIso) return `Tomorrow, ${timePart}`;
  return `${istMonthDayFormatter.format(startDate)}, ${timePart}`;
}

export function getContestCountdownParts(
  contest: Pick<Contest, "starts_at" | "ends_at" | "is_cancelled">,
  nowMs = Date.now()
): { label: string | null; value: string } {
  const status = getContestStatus(contest, nowMs);
  if (status === "cancelled") return { label: null, value: "Cancelled" };
  if (status === "completed") return { label: null, value: "Completed" };

  const targetMs = status === "live" ? Date.parse(contest.ends_at) : Date.parse(contest.starts_at);
  const diffMs = Math.max(0, targetMs - nowMs);
  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  const label = status === "live" ? "Ends in" : "Starts in";

  if (totalMinutes < 1) {
    return status === "live"
      ? { label: "Ends in", value: "<1m" }
      : { label: "Starts", value: "now" };
  }
  if (days >= 1) {
    return { label, value: hours > 0 ? `${days}d ${hours}h` : `${days}d` };
  }
  if (hours >= 1) {
    return { label, value: minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h` };
  }
  return { label, value: `${minutes}m` };
}

export function formatContestCountdown(
  contest: Pick<Contest, "starts_at" | "ends_at" | "is_cancelled">,
  nowMs = Date.now()
): string {
  const status = getContestStatus(contest, nowMs);
  if (status === "cancelled") return "Cancelled";
  if (status === "completed") return "Completed";

  const { label, value } = getContestCountdownParts(contest, nowMs);
  if (label === "Starts" && value === "now") return "Starting now";
  if (label === "Ends in" && value === "<1m") return "Ends <1m";
  return label ? `${label} ${value}` : value;
}

export function formatContestDuration(durationSeconds: number): string {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return "—";
  const totalMinutes = Math.round(durationSeconds / 60);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days >= 1) {
    return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  }
  if (hours >= 1) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  return `${minutes}m`;
}

export function formatContestTimeRangeIst(startsAt: string, endsAt: string): string {
  const startDate = new Date(startsAt);
  const endDate = new Date(endsAt);
  const startParts = getIstDateParts(startDate);
  const endParts = getIstDateParts(endDate);

  const startTime = istTimeFormatter.format(startDate);
  const endTime = istTimeFormatter.format(endDate);

  if (startParts.isoDate === endParts.isoDate) {
    return `${startTime} – ${endTime} IST`;
  }
  const endDay = istMonthDayFormatter.format(endDate);
  return `${startTime} – ${endDay}, ${endTime} IST`;
}

export function formatContestDateTimeIst(startsAt: string): string {
  return `${istDateTimeFormatter.format(new Date(startsAt))} IST`;
}

export function formatContestDayHeaderIst(isoDate: string, nowMs = Date.now()): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const noonIstMs = Date.UTC(y, m - 1, d, 12, 0, 0) - IST_OFFSET_MS;
  const formatted = istDayHeaderFormatter.format(new Date(noonIstMs));

  const todayIso = getIstDateParts(nowMs).isoDate;
  const tomorrowIso = getIstDateParts(nowMs + DAY_MS).isoDate;

  if (isoDate === todayIso) return `Today · ${formatted}`;
  if (isoDate === tomorrowIso) return `Tomorrow · ${formatted}`;
  return formatted;
}

export function groupContestsByIstDay(contests: readonly Contest[]): Array<{
  isoDate: string;
  contests: Contest[];
}> {
  const buckets = new Map<string, Contest[]>();
  for (const contest of contests) {
    const isoDate = getIstDateParts(contest.starts_at).isoDate;
    const list = buckets.get(isoDate);
    if (list) {
      list.push(contest);
    } else {
      buckets.set(isoDate, [contest]);
    }
  }
  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([isoDate, items]) => ({ isoDate, contests: items }));
}

export function sanitizeExternalContestUrl(
  rawUrl: string | null | undefined,
  platform: ContestPlatform
): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_CONTEST_HOSTS[platform].includes(host) ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function formatFreshnessRelative(isoTimestamp: string | null | undefined, nowMs = Date.now()): string | null {
  if (!isoTimestamp) return null;
  const parsed = Date.parse(isoTimestamp);
  if (!Number.isFinite(parsed)) return null;
  const diffMinutes = Math.max(0, Math.floor((nowMs - parsed) / 60000));
  if (diffMinutes < 1) return "Synced just now";
  if (diffMinutes < 60) return `Synced ${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `Synced ${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `Synced ${diffDays}d ago`;
}

export function isSyncDataStale(isoTimestamp: string | null | undefined, nowMs = Date.now()): boolean {
  if (!isoTimestamp) return false;
  const parsed = Date.parse(isoTimestamp);
  if (!Number.isFinite(parsed)) return false;
  // Normal cron runs every 30m; > 90m indicates stale schedule
  return nowMs - parsed > 90 * 60 * 1000;
}

function toCompactUtcCalendarTimestamp(isoString: string): string {
  const d = new Date(isoString);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}` +
    `${pad(d.getUTCMonth() + 1)}` +
    `${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}` +
    `${pad(d.getUTCMinutes())}` +
    `${pad(d.getUTCSeconds())}Z`
  );
}

export function buildGoogleCalendarUrl(contest: Contest): string {
  const platformLabel = PLATFORM_META[contest.platform].label;
  const safeUrl = sanitizeExternalContestUrl(contest.contest_url, contest.platform) ?? contest.contest_url;
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `[${platformLabel}] ${contest.title}`,
    dates: `${toCompactUtcCalendarTimestamp(contest.starts_at)}/${toCompactUtcCalendarTimestamp(contest.ends_at)}`,
    details: `${platformLabel} contest\nTime: ${formatContestDateTimeIst(contest.starts_at)} (${formatContestDuration(contest.duration_seconds)})\nContest link: ${safeUrl}`,
    location: safeUrl,
    ctz: CONTEST_TIMEZONE,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function foldIcsLine(line: string): string {
  if (line.length <= 75) return line;
  const chunks: string[] = [];
  chunks.push(line.slice(0, 75));
  let offset = 75;
  while (offset < line.length) {
    chunks.push(` ${line.slice(offset, offset + 74)}`);
    offset += 74;
  }
  return chunks.join("\r\n");
}

export function buildIcsContent(contest: Contest, nowMs = Date.now()): string {
  const platformLabel = PLATFORM_META[contest.platform].label;
  const safeUrl = sanitizeExternalContestUrl(contest.contest_url, contest.platform) ?? contest.contest_url;
  const dtStamp = toCompactUtcCalendarTimestamp(new Date(nowMs).toISOString());
  const dtStart = toCompactUtcCalendarTimestamp(contest.starts_at);
  const dtEnd = toCompactUtcCalendarTimestamp(contest.ends_at);
  const uid = `contest-${contest.source}-${contest.external_id.replace(/[^a-zA-Z0-9_-]/g, "_")}@si-sheet.vercel.app`;

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SI Sheet//Contest Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcsText(`[${platformLabel}] ${contest.title}`)}`,
    `DESCRIPTION:${escapeIcsText(`${platformLabel} contest\nLink: ${safeUrl}`)}`,
    `URL:${safeUrl}`,
    `LOCATION:${escapeIcsText(safeUrl)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return `${lines.map(foldIcsLine).join("\r\n")}\r\n`;
}

export function downloadContestIcs(contest: Contest): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const icsBody = buildIcsContent(contest);
  const blob = new Blob([icsBody], { type: "text/calendar;charset=utf-8" });
  const objectUrl = URL.createObjectURL(blob);
  const slug = contest.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = `${contest.platform}-${slug || "contest"}.ics`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
