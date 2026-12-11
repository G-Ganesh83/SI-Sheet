import assert from "node:assert/strict";
import {
  buildClistResourceMap,
  constantTimeEqual,
  normalizeClistContest,
  normalizeClistContestBatch,
  normalizeUtcIsoTimestamp,
  sanitizeSyncError,
} from "../supabase/functions/sync-contests/clist.ts";
import {
  buildGoogleCalendarUrl,
  buildIcsContent,
  classifyContestCategory,
  doesContestOverlapRange,
  formatContestCountdown,
  formatContestDuration,
  getContestCountdownParts,
  getContestStatus,
  getIstDateParts,
  getIstWeekRange,
  getWeekContestBreakdown,
  getWeekOffsetFromIsoDate,
  pickDashboardPreviewContests,
  sanitizeExternalContestUrl,
  splitAndSortWeekContests,
} from "../src/utils/contestUtils.ts";
import {
  selectDashboardPracticeProblems,
  selectDashboardTopics,
} from "../src/utils/dashboardUtils.ts";
import type { Problem, TopicStat, UserProblemState } from "../src/types/tracker.ts";
import {
  buildUrlForRoute,
  createInitialFilters,
  getPathForTab,
  getTabForPath,
  parseRouteFromLocation,
} from "../src/utils/routing.ts";
import type { Contest } from "../src/types/contest.ts";
import {
  areDashboardLayoutsEqual,
  DEFAULT_DASHBOARD_LAYOUT,
  DEFAULT_SPLIT_RATIO,
  getOrderedDashboardWidgets,
  MAX_SPLIT_RATIO,
  MIN_FULL_WIDTH_PCT,
  MIN_SPLIT_RATIO,
  moveDashboardWidget,
  normalizeDashboardLayout,
  resetDashboardSectionSize,
  setDashboardFullWidthPct,
  setDashboardSplitRatio,
  stepDashboardWidget,
  toggleDashboardFullWidth,
} from "../src/utils/dashboardLayout.ts";

let passed = 0;
let failed = 0;

function runTest(name: string, fn: () => void): void {
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name}`);
    console.error(err);
  }
}

function makeContest(overrides: Partial<Contest> = {}): Contest {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    source: "clist",
    external_id: "99001",
    platform: "codeforces",
    title: "Codeforces Round 999 (Div. 2)",
    contest_url: "https://codeforces.com/contests/99001",
    starts_at: "2026-12-10T14:35:00.000Z",
    ends_at: "2026-12-10T16:35:00.000Z",
    duration_seconds: 7200,
    is_cancelled: false,
    updated_at: "2026-12-08T04:00:00.000Z",
    ...overrides,
  };
}

// --- 1. CLIST Sync & Normalization Tests ---
runTest("normalizeUtcIsoTimestamp handles naive CLIST timestamps as UTC", () => {
  assert.equal(normalizeUtcIsoTimestamp("2026-12-13T02:30:00"), "2026-12-13T02:30:00.000Z");
  assert.equal(normalizeUtcIsoTimestamp("2026-12-13 02:30:00"), "2026-12-13T02:30:00.000Z");
  assert.equal(normalizeUtcIsoTimestamp("2026-12-13T08:00:00+05:30"), "2026-12-13T02:30:00.000Z");
  assert.equal(normalizeUtcIsoTimestamp("invalid-date"), null);
});

runTest("buildClistResourceMap resolves supported platforms only", () => {
  const map = buildClistResourceMap([
    { id: 1, name: "codeforces.com" },
    { id: 2, name: "codechef.com" },
    { id: 93, name: "atcoder.jp" },
    { id: 102, name: "leetcode.com" },
  ]);
  assert.deepEqual(map, { codeforces: 1, codechef: 2, leetcode: 102 });
});

runTest("normalizeClistContest validates URL domains, computes end from duration, and preserves clean fields", () => {
  const resourceMap = { codeforces: 1, codechef: 2, leetcode: 102 };
  const valid = normalizeClistContest(
    {
      id: 55123,
      event: "  Weekly   Contest   480  ",
      resource: "leetcode.com",
      resource_id: 102,
      start: "2026-12-13T02:30:00",
      duration: 5400,
      href: "https://leetcode.com/contest/weekly-contest-480",
      cancelled: false,
    },
    resourceMap
  );
  assert.ok(valid);
  assert.equal(valid.platform, "leetcode");
  assert.equal(valid.title, "Weekly Contest 480");
  assert.equal(valid.starts_at, "2026-12-13T02:30:00.000Z");
  assert.equal(valid.ends_at, "2026-12-13T04:00:00.000Z");
  assert.equal(valid.duration_seconds, 5400);
  assert.equal(valid.is_cancelled, false);

  // Upgrades http -> https only when host is allowlisted
  const upgraded = normalizeClistContest({
    id: 55124,
    event: "Codeforces Global Round",
    resource: "codeforces.com",
    start: "2026-12-12T14:35:00",
    end: "2026-12-12T17:05:00",
    href: "http://codeforces.com/contests/2000",
  });
  assert.equal(upgraded?.contest_url, "https://codeforces.com/contests/2000");

  // Rejects unapproved domain, javascript URL, unsupported platform, inverted range
  assert.equal(
    normalizeClistContest({
      id: 1,
      event: "Evil Redirect",
      resource: "leetcode.com",
      start: "2026-12-12T10:00:00",
      end: "2026-12-12T12:00:00",
      href: "https://evil.example.com/leetcode",
    }),
    null
  );
  assert.equal(
    normalizeClistContest({
      id: 2,
      event: "XSS Attempt",
      resource: "codeforces.com",
      start: "2026-12-12T10:00:00",
      end: "2026-12-12T12:00:00",
      href: "javascript:alert(1)",
    }),
    null
  );
  assert.equal(
    normalizeClistContest({
      id: 3,
      event: "AtCoder Beginner",
      resource: "atcoder.jp",
      start: "2026-12-12T12:00:00",
      end: "2026-12-12T13:40:00",
      href: "https://atcoder.jp/contests/abc400",
    }),
    null
  );
  assert.equal(
    normalizeClistContest({
      id: 4,
      event: "Always Open Arena",
      resource: "codechef.com",
      start: "2026-01-01T00:00:00",
      end: "2027-01-01T00:00:00",
      href: "https://www.codechef.com/practice",
    }),
    null
  );
});

runTest("normalizeClistContestBatch deduplicates duplicate/rescheduled entries in batch", () => {
  const { records, droppedCount } = normalizeClistContestBatch([
    {
      id: 700,
      event: "Starters 170",
      resource: "codechef.com",
      start: "2026-12-09T14:30:00",
      end: "2026-12-09T16:30:00",
      href: "https://www.codechef.com/START170",
    },
    {
      id: 700,
      event: "Starters 170 (Rescheduled)",
      resource: "codechef.com",
      start: "2026-12-10T14:30:00",
      end: "2026-12-10T16:30:00",
      href: "https://www.codechef.com/START170",
    },
    {
      id: 701,
      event: "Bad Row",
      resource: "unknown.example",
      start: "2026-12-10T14:30:00",
      end: "2026-12-10T16:30:00",
      href: "https://unknown.example",
    },
  ]);

  assert.equal(records.length, 1);
  assert.equal(droppedCount, 1);
  assert.equal(records[0].title, "Starters 170 (Rescheduled)");
  assert.equal(records[0].starts_at, "2026-12-10T14:30:00.000Z");
});

runTest("sanitizeSyncError strips ApiKey/Bearer tokens and URLs", () => {
  const err = new Error("Failed GET https://clist.by/api/v4/json/contest/?foo=1 with ApiKey myuser:supersecret123 Bearer eyJhbGci");
  const clean = sanitizeSyncError(err);
  assert.ok(!clean.includes("supersecret123"));
  assert.ok(!clean.includes("eyJhbGci"));
  assert.ok(!clean.includes("clist.by"));
});

runTest("constantTimeEqual verifies exact matching tokens", () => {
  assert.equal(constantTimeEqual("secret-abc", "secret-abc"), true);
  assert.equal(constantTimeEqual("secret-abc", "secret-abd"), false);
  assert.equal(constantTimeEqual("short", "longer"), false);
  assert.equal(constantTimeEqual("", ""), false);
});

// --- 2. Frontend IST Week, Boundary & Status Tests ---
runTest("IST week boundaries use Monday 00:00 IST to next Monday 00:00 IST cleanly", () => {
  // Sunday Dec 6, 2026 23:59:59 IST = 2026-12-06T18:29:59Z -> belongs to Nov 30 - Dec 6 week
  const beforeRollover = Date.parse("2026-12-06T18:29:59.000Z");
  const weekBefore = getIstWeekRange(beforeRollover, 0);
  assert.equal(weekBefore.weekStartIsoDate, "2026-11-30");

  // Monday Dec 7, 2026 00:00:01 IST = 2026-12-06T18:30:01Z -> rolls over to Dec 7 - Dec 13 week
  const afterRollover = Date.parse("2026-12-06T18:30:01.000Z");
  const weekAfter = getIstWeekRange(afterRollover, 0);
  assert.equal(weekAfter.weekStartIsoDate, "2026-12-07");
  assert.equal(weekAfter.weekStartMs, Date.parse("2026-12-06T18:30:00.000Z"));
  assert.equal(weekAfter.weekEndMs, Date.parse("2026-12-13T18:30:00.000Z"));
  assert.equal(weekAfter.label, "Dec 7 – 13");
});

runTest("Week rollover overlaps ongoing contests while excluding exact Monday 00:00 IST boundary", () => {
  const weekDec7 = getIstWeekRange(Date.parse("2026-12-08T10:00:00Z"), 0);

  // Contest started Sunday Dec 6 22:00 IST, ends Monday Dec 7 02:00 IST -> overlaps Dec 7 week!
  const ongoingAcrossMidnight = makeContest({
    starts_at: "2026-12-06T16:30:00.000Z",
    ends_at: "2026-12-06T20:30:00.000Z",
  });
  assert.equal(doesContestOverlapRange(ongoingAcrossMidnight, weekDec7.weekStartMs, weekDec7.weekEndMs), true);

  // Contest ending exactly at Monday Dec 7 00:00 IST -> excluded from Dec 7 week!
  const endedAtExactBoundary = makeContest({
    starts_at: "2026-12-06T14:30:00.000Z",
    ends_at: "2026-12-06T18:30:00.000Z",
  });
  assert.equal(doesContestOverlapRange(endedAtExactBoundary, weekDec7.weekStartMs, weekDec7.weekEndMs), false);

  // Contest starting at next Monday Dec 14 00:00 IST -> belongs to NEXT week, excluded from Dec 7 week!
  const nextWeekBoundary = makeContest({
    starts_at: "2026-12-13T18:30:00.000Z",
    ends_at: "2026-12-13T20:30:00.000Z",
  });
  assert.equal(doesContestOverlapRange(nextWeekBoundary, weekDec7.weekStartMs, weekDec7.weekEndMs), false);
});

runTest("getContestStatus & countdown transitions accurately across live, starting soon, upcoming, completed, cancelled", () => {
  const contest = makeContest({
    starts_at: "2026-12-10T10:00:00.000Z",
    ends_at: "2026-12-10T12:00:00.000Z",
  });

  // 2h before -> upcoming
  const tUpcoming = Date.parse("2026-12-10T08:00:00.000Z");
  assert.equal(getContestStatus(contest, tUpcoming), "upcoming");
  assert.equal(formatContestCountdown(contest, tUpcoming), "Starts in 2h");
  assert.deepEqual(getContestCountdownParts(contest, tUpcoming), { label: "Starts in", value: "2h" });

  // 35m before -> starting_soon
  const tSoon = Date.parse("2026-12-10T09:25:00.000Z");
  assert.equal(getContestStatus(contest, tSoon), "starting_soon");
  assert.equal(formatContestCountdown(contest, tSoon), "Starts in 35m");
  assert.deepEqual(getContestCountdownParts(contest, tSoon), { label: "Starts in", value: "35m" });

  // 45m after start -> live
  const tLive = Date.parse("2026-12-10T10:45:00.000Z");
  assert.equal(getContestStatus(contest, tLive), "live");
  assert.equal(formatContestCountdown(contest, tLive), "Ends in 1h 15m");
  assert.deepEqual(getContestCountdownParts(contest, tLive), { label: "Ends in", value: "1h 15m" });

  // At end -> completed
  const tDone = Date.parse("2026-12-10T12:00:00.000Z");
  assert.equal(getContestStatus(contest, tDone), "completed");
  assert.equal(formatContestCountdown(contest, tDone), "Completed");

  // Cancelled
  const cancelled = makeContest({ is_cancelled: true });
  assert.equal(getContestStatus(cancelled, tUpcoming), "cancelled");
  assert.equal(formatContestCountdown(cancelled, tUpcoming), "Cancelled");
});

runTest("pickDashboardPreviewContests prioritizes live > starting_soon > upcoming and caps at maxTotal", () => {
  const nowMs = Date.parse("2026-12-10T10:30:00.000Z");
  const contests: Contest[] = [
    makeContest({ id: "c-past", external_id: "1", starts_at: "2026-12-08T10:00:00.000Z", ends_at: "2026-12-08T12:00:00.000Z" }),
    makeContest({ id: "c-up-2", external_id: "2", platform: "codechef", starts_at: "2026-12-11T14:30:00.000Z", ends_at: "2026-12-11T16:30:00.000Z" }),
    makeContest({ id: "c-live", external_id: "3", platform: "codeforces", starts_at: "2026-12-10T10:00:00.000Z", ends_at: "2026-12-10T12:00:00.000Z" }),
    makeContest({ id: "c-soon", external_id: "4", platform: "leetcode", starts_at: "2026-12-10T11:00:00.000Z", ends_at: "2026-12-10T12:30:00.000Z" }),
    makeContest({ id: "c-up-3", external_id: "5", platform: "leetcode", starts_at: "2026-12-13T02:30:00.000Z", ends_at: "2026-12-13T04:00:00.000Z" }),
    makeContest({ id: "c-up-4", external_id: "6", platform: "codechef", starts_at: "2026-12-13T14:30:00.000Z", ends_at: "2026-12-13T16:30:00.000Z" }),
  ];

  const preview = pickDashboardPreviewContests(contests, nowMs, 4);
  assert.equal(preview.highlighted?.id, "c-live");
  assert.deepEqual(
    preview.secondary.map((c) => c.id),
    ["c-soon", "c-up-2", "c-up-3"]
  );
  assert.equal(preview.totalActiveCount, 5);
  assert.equal(preview.liveCount, 1);
  assert.equal(preview.upcomingCount, 4);
  assert.equal(preview.completedCount, 1);

  const split = splitAndSortWeekContests(contests, nowMs);
  assert.equal(split.activeOrUpcoming.length, 5);
  assert.equal(split.completedOrCancelled.length, 1);
});

runTest("Dashboard contest classification & ranking prioritizes regular contests over practice/extended", () => {
  // Dec 8, 2026 05:00Z (10:30 AM IST)
  const nowMs = Date.parse("2026-12-08T05:00:00.000Z");

  const practiceLive = makeContest({
    id: "practice-live",
    external_id: "p1",
    platform: "codeforces",
    title: "Kotlin Heroes: Practice 15",
    starts_at: "2026-12-01T14:30:00.000Z",
    ends_at: "2026-12-08T14:30:00.000Z",
    duration_seconds: 604800,
  });
  const extendedChallenge = makeContest({
    id: "extended-up",
    external_id: "e1",
    platform: "codeforces",
    title: "ICPC 2026 Online Challenge 2 powered by Huawei",
    starts_at: "2026-12-08T11:00:00.000Z",
    ends_at: "2026-12-22T11:00:00.000Z",
    duration_seconds: 1209600,
  });
  const regularShortChallengeTitle = makeContest({
    id: "regular-munch",
    external_id: "r-past",
    platform: "codechef",
    title: "Monday Munch - DSA Challenge 032 (Rated)",
    starts_at: "2026-12-07T13:30:00.000Z",
    ends_at: "2026-12-07T16:30:00.000Z",
    duration_seconds: 10800,
  });
  const regularUpcoming = makeContest({
    id: "regular-kotlin",
    external_id: "r1",
    platform: "codeforces",
    title: "Kotlin Heroes: Episode 15",
    starts_at: "2026-12-08T14:35:00.000Z",
    ends_at: "2026-12-08T17:05:00.000Z",
    duration_seconds: 9000,
  });

  assert.equal(classifyContestCategory(practiceLive, nowMs), "practice");
  assert.equal(classifyContestCategory(extendedChallenge, nowMs), "extended");
  // Short 3h Rated event with "Challenge" in title stays regular (before completion)
  assert.equal(
    classifyContestCategory(regularShortChallengeTitle, Date.parse("2026-12-07T10:00:00.000Z")),
    "regular"
  );
  assert.equal(classifyContestCategory(regularUpcoming, nowMs), "regular");

  const weekList = [practiceLive, extendedChallenge, regularShortChallengeTitle, regularUpcoming];
  const breakdown = getWeekContestBreakdown(weekList, nowMs);
  assert.equal(breakdown.liveCount, 1);
  assert.equal(breakdown.upcomingCount, 2); // excludes live practice AND completed Monday Munch
  assert.equal(breakdown.completedCount, 1);

  const preview = pickDashboardPreviewContests(weekList, nowMs, 4);
  assert.equal(preview.highlighted?.id, "regular-kotlin");
  assert.deepEqual(
    preview.secondary.map((c) => c.id),
    ["extended-up", "practice-live"]
  );
});

runTest("selectDashboardPracticeProblems prioritizes foundational problems for logged-out and in-progress for signed-in users", () => {
  const mkProblem = (id: string, title: string, slug: string): Problem => ({
    id,
    title,
    url: `https://hive.smartinterviews.in/contests/smart-interviews-primary/problems/${slug}`,
    platform: "Smart Interviews",
    topics: ["Bit Manipulation"],
    labDates: [],
  });

  const catalog: Problem[] = [
    mkProblem("p-rand-1", "Repeated Numbers", "repeated-numbers"),
    mkProblem("p-rand-2", "XOR of Sum of Pairs", "xor-of-sum-of-pairs"),
    mkProblem("p-bits", "Count Set Bits", "count-set-bits"),
    mkProblem("p-pow2", "Power of 2", "power-of-2"),
    mkProblem("p-bin", "Binary Representation", "binary-representation"),
    mkProblem("p-sum", "Sum of Array Elements", "sum-of-array-elements"),
  ];

  const defaultState = (): UserProblemState => ({ status: "not-started", revision: false, notes: "" });

  const anonPick = selectDashboardPracticeProblems({
    isAuthenticated: false,
    problems: catalog,
    inProgressProblems: [],
    recentWorkedProblems: [],
    getProgress: defaultState,
    limit: 4,
  });
  assert.deepEqual(
    anonPick.map((p) => p.title),
    ["Sum of Array Elements", "Binary Representation", "Power of 2", "Count Set Bits"]
  );

  const authPick = selectDashboardPracticeProblems({
    isAuthenticated: true,
    problems: catalog,
    inProgressProblems: [catalog[0]], // Repeated Numbers in-progress
    recentWorkedProblems: [catalog[1]],
    getProgress: (id) =>
      id === "p-rand-1"
        ? { status: "in-progress", revision: false, notes: "" }
        : id === "p-rand-2"
          ? { status: "completed", revision: false, notes: "" } // skipped because completed
          : defaultState(),
    limit: 4,
  });
  assert.deepEqual(
    authPick.map((p) => p.title),
    ["Repeated Numbers", "Sum of Array Elements", "Binary Representation", "Power of 2"]
  );
});

runTest("selectDashboardTopics prioritizes active topics when authenticated and problem count when logged out", () => {
  const topics: TopicStat[] = [
    { topic: "Arrays", total: 40, completed: 0, inProgress: 0, notStarted: 40, revision: 0 },
    { topic: "Dynamic Programming", total: 22, completed: 3, inProgress: 1, notStarted: 18, revision: 0 },
    { topic: "Bit Manipulation", total: 18, completed: 18, inProgress: 0, notStarted: 0, revision: 0 },
  ];

  assert.deepEqual(
    selectDashboardTopics(topics, false, 3).map((t) => t.topic),
    ["Arrays", "Dynamic Programming", "Bit Manipulation"]
  );
  assert.deepEqual(
    selectDashboardTopics(topics, true, 3).map((t) => t.topic),
    ["Dynamic Programming", "Arrays", "Bit Manipulation"]
  );
});

runTest("Calendar export helpers generate valid Google Calendar links and RFC 5545 .ics files", () => {
  const contest = makeContest({
    platform: "leetcode",
    external_id: "lc-480",
    title: "Weekly Contest 480, Special; Edition",
    contest_url: "https://leetcode.com/contest/weekly-contest-480",
    starts_at: "2026-12-13T02:30:00.000Z",
    ends_at: "2026-12-13T04:00:00.000Z",
    duration_seconds: 5400,
  });

  const gcalUrl = new URL(buildGoogleCalendarUrl(contest));
  assert.equal(gcalUrl.origin, "https://calendar.google.com");
  assert.equal(gcalUrl.searchParams.get("action"), "TEMPLATE");
  assert.equal(gcalUrl.searchParams.get("dates"), "20261213T023000Z/20261213T040000Z");
  assert.equal(gcalUrl.searchParams.get("ctz"), "Asia/Kolkata");
  assert.ok(gcalUrl.searchParams.get("text")?.includes("[LeetCode]"));

  const ics = buildIcsContent(contest, Date.parse("2026-12-08T00:00:00.000Z"));
  assert.ok(ics.includes("BEGIN:VCALENDAR\r\n"));
  assert.ok(ics.includes("END:VCALENDAR\r\n"));
  assert.ok(ics.includes("DTSTART:20261213T023000Z"));
  assert.ok(ics.includes("DTEND:20261213T040000Z"));
  assert.ok(ics.includes("SUMMARY:[LeetCode] Weekly Contest 480\\, Special\\; Edition"));
  assert.ok(ics.includes("UID:contest-clist-lc-480@si-sheet.vercel.app"));
  assert.ok(!ics.includes("\\\\n"));
});

runTest("Security URL sanitizer blocks non-https and foreign origins", () => {
  assert.equal(sanitizeExternalContestUrl("https://leetcode.com/contest/weekly-1", "leetcode"), "https://leetcode.com/contest/weekly-1");
  assert.equal(sanitizeExternalContestUrl("http://leetcode.com/contest/weekly-1", "leetcode"), null);
  assert.equal(sanitizeExternalContestUrl("https://phish.com/leetcode", "leetcode"), null);
  assert.equal(sanitizeExternalContestUrl("javascript:alert(1)", "codeforces"), null);
});

runTest("Utility formatters and routing integration handle /contests cleanly", () => {
  assert.equal(formatContestDuration(5400), "1h 30m");
  assert.equal(formatContestDuration(7200), "2h");
  assert.equal(getIstDateParts("2026-12-08T18:45:00.000Z").isoDate, "2026-12-09");
  assert.equal(getWeekOffsetFromIsoDate("2026-12-14", Date.parse("2026-12-08T10:00:00Z")), 1);

  assert.equal(getPathForTab("contests"), "/contests");
  assert.equal(getTabForPath("/contests"), "contests");
  assert.equal(getTabForPath("/contests/"), "contests");
  assert.equal(parseRouteFromLocation("date-asc", "/contests", "").tab, "contests");
  assert.equal(parseRouteFromLocation("date-asc", "/contests", "").contestStatus, "all");
  assert.equal(parseRouteFromLocation("date-asc", "/contests", "?status=live").contestStatus, "live");
  assert.equal(buildUrlForRoute("contests", createInitialFilters("date-asc"), "date-asc"), "/contests");
  assert.equal(
    buildUrlForRoute("contests", createInitialFilters("date-asc"), "date-asc", {
      contestStatus: "live",
    }),
    "/contests?status=live"
  );
  assert.equal(
    buildUrlForRoute("contests", createInitialFilters("date-asc"), "date-asc", {
      contestStatus: "all",
    }),
    "/contests"
  );
});

runTest("Dashboard layout validation, migration, independent moves and reset", () => {
  assert.equal(areDashboardLayoutsEqual(normalizeDashboardLayout(null), DEFAULT_DASHBOARD_LAYOUT), true);
  assert.equal(areDashboardLayoutsEqual(normalizeDashboardLayout("invalid"), DEFAULT_DASHBOARD_LAYOUT), true);

  // Legacy v1 migration
  const migrated = normalizeDashboardLayout("contests-first");
  assert.equal(migrated.contestsSide, "left");
  assert.deepEqual(getOrderedDashboardWidgets(migrated), ["contests", "practice", "revision", "topics"]);

  // Reject duplicates and unknown widget IDs while recovering missing widgets
  const sanitized = normalizeDashboardLayout({
    version: 2,
    topFullWidth: ["topics", "unknown-widget", "topics"],
    secondaryColumn: ["revision", "contests"],
    bottomFullWidth: [],
    contestsSide: "right",
    contestsFullWidth: false,
  });
  assert.deepEqual(getOrderedDashboardWidgets(sanitized), ["topics", "practice", "revision", "contests"]);

  // Independent movement: Revision Queue moved above Continue Practicing without moving Topics
  const revAbovePractice = moveDashboardWidget(DEFAULT_DASHBOARD_LAYOUT, "revision", {
    zone: "secondary",
    index: 0,
  });
  assert.deepEqual(revAbovePractice.secondaryColumn, ["revision", "practice"]);
  assert.deepEqual(revAbovePractice.bottomFullWidth, ["topics"]);

  // Topics moved above main workspace
  const topicsTop = moveDashboardWidget(revAbovePractice, "topics", { zone: "top", index: 0 });
  assert.deepEqual(getOrderedDashboardWidgets(topicsTop), ["topics", "revision", "practice", "contests"]);

  // Step keyboard swap-side moves Contests to left
  const contestsLeft = stepDashboardWidget(topicsTop, "contests", "swap-side");
  assert.equal(contestsLeft.contestsSide, "left");
  assert.deepEqual(getOrderedDashboardWidgets(contestsLeft), ["topics", "contests", "revision", "practice"]);

  // Resizing split ratio & full-width percentage with clamping and reset
  const widenedContest = setDashboardSplitRatio(DEFAULT_DASHBOARD_LAYOUT, 0.38);
  assert.equal(widenedContest.splitRatio, 0.38);
  assert.equal(setDashboardSplitRatio(DEFAULT_DASHBOARD_LAYOUT, 0.1).splitRatio, MIN_SPLIT_RATIO);
  assert.equal(setDashboardSplitRatio(DEFAULT_DASHBOARD_LAYOUT, 0.95).splitRatio, MAX_SPLIT_RATIO);

  const narrowedTopics = setDashboardFullWidthPct(widenedContest, "topics", 72);
  assert.equal(narrowedTopics.fullWidthPct.topics, 72);
  assert.equal(setDashboardFullWidthPct(narrowedTopics, "topics", 20).fullWidthPct.topics, MIN_FULL_WIDTH_PCT);
  assert.equal(setDashboardFullWidthPct(narrowedTopics, "topics", 100).fullWidthPct.topics, undefined);

  const fullContests = toggleDashboardFullWidth(DEFAULT_DASHBOARD_LAYOUT, "contests");
  assert.equal(fullContests.contestsFullWidth, true);
  const restoredContests = toggleDashboardFullWidth(fullContests, "contests");
  assert.equal(restoredContests.contestsFullWidth, false);
  assert.equal(restoredContests.contestsSide, "right");

  const resetSize = resetDashboardSectionSize(narrowedTopics, "contests");
  assert.equal(resetSize.splitRatio, DEFAULT_SPLIT_RATIO);
  assert.equal(resetSize.fullWidthPct.topics, 72);

  // Stuck v2 accidental full-width contests recovers to asymmetric layout while preserving v3 full-width
  const recoveredV2 = normalizeDashboardLayout({
    version: 2,
    topFullWidth: [],
    secondaryColumn: ["practice", "revision"],
    bottomFullWidth: ["contests", "topics"],
    contestsSide: "left",
    contestsFullWidth: true,
  });
  assert.equal(recoveredV2.contestsFullWidth, false);
  assert.equal(recoveredV2.contestsSide, "left");
  assert.deepEqual(getOrderedDashboardWidgets(recoveredV2), ["contests", "practice", "revision", "topics"]);

  const preservedV3 = normalizeDashboardLayout(fullContests);
  assert.equal(preservedV3.contestsFullWidth, true);
});

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exitCode = 1;
}
