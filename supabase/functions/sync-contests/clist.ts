export type ContestPlatform = "leetcode" | "codechef" | "codeforces";

export interface NormalizedContestRecord {
  source: "clist";
  external_id: string;
  platform: ContestPlatform;
  title: string;
  contest_url: string;
  starts_at: string;
  ends_at: string;
  duration_seconds: number;
  is_cancelled: boolean;
}

export interface ClistResourceMap {
  leetcode: number;
  codechef: number;
  codeforces: number;
}

export interface ClistRawResource {
  id: number | string;
  name?: string | null;
}

export interface ClistRawContest {
  id?: number | string | null;
  event?: string | null;
  host?: string | null;
  resource?: string | null;
  resource_id?: number | string | null;
  start?: string | null;
  end?: string | null;
  duration?: number | string | null;
  href?: string | null;
  cancelled?: boolean | null;
}

const APPROVED_HOSTS: Record<ContestPlatform, readonly string[]> = {
  leetcode: ["leetcode.com", "www.leetcode.com", "contest.leetcode.com"],
  codechef: ["codechef.com", "www.codechef.com"],
  codeforces: ["codeforces.com", "www.codeforces.com"],
};

const RESOURCE_NAME_TO_PLATFORM: Record<string, ContestPlatform> = {
  "leetcode.com": "leetcode",
  "codechef.com": "codechef",
  "codeforces.com": "codeforces",
};

// Reject absurd always-open multi-month practice arenas (> 45 days)
const MAX_REASONABLE_DURATION_SECONDS = 45 * 24 * 60 * 60;

export function mapResourceToPlatform(
  resourceOrHost: string | null | undefined,
  resourceId?: number | string | null,
  resourceMap?: Partial<ClistResourceMap> | null
): ContestPlatform | null {
  if (resourceId !== undefined && resourceId !== null && resourceMap) {
    const numericId = Number(resourceId);
    if (Number.isFinite(numericId)) {
      if (resourceMap.leetcode === numericId) return "leetcode";
      if (resourceMap.codechef === numericId) return "codechef";
      if (resourceMap.codeforces === numericId) return "codeforces";
    }
  }

  const normalized = (resourceOrHost ?? "").trim().toLowerCase();
  if (!normalized) return null;
  if (normalized in RESOURCE_NAME_TO_PLATFORM) {
    return RESOURCE_NAME_TO_PLATFORM[normalized];
  }
  if (normalized.endsWith(".leetcode.com")) return "leetcode";
  if (normalized.endsWith(".codechef.com")) return "codechef";
  if (normalized.endsWith(".codeforces.com")) return "codeforces";
  return null;
}

export function normalizeUtcIsoTimestamp(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // CLIST API often omits 'Z' on UTC timestamps, e.g. "2026-12-13T02:30:00" or "2026-12-13 02:30:00"
  let isoCandidate = trimmed.includes(" ") && !trimmed.includes("T")
    ? trimmed.replace(" ", "T")
    : trimmed;

  const hasExplicitTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(isoCandidate);
  if (!hasExplicitTimezone) {
    isoCandidate = `${isoCandidate}Z`;
  }

  const parsedMs = Date.parse(isoCandidate);
  if (!Number.isFinite(parsedMs)) return null;
  return new Date(parsedMs).toISOString();
}

export function normalizeAndValidateContestUrl(
  rawUrl: string | null | undefined,
  platform: ContestPlatform
): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:") {
      parsed.protocol = "https:";
    }
    if (parsed.protocol !== "https:") {
      return null;
    }

    const host = parsed.hostname.toLowerCase();
    const allowedHosts = APPROVED_HOSTS[platform];
    if (!allowedHosts.includes(host)) {
      return null;
    }

    return parsed.toString();
  } catch {
    return null;
  }
}

export function sanitizeContestTitle(rawTitle: string | null | undefined): string | null {
  if (!rawTitle || typeof rawTitle !== "string") return null;
  const collapsed = rawTitle.replace(/\s+/g, " ").trim();
  if (!collapsed) return null;
  return collapsed.slice(0, 220);
}

export function normalizeClistContest(
  raw: ClistRawContest,
  resourceMap?: Partial<ClistResourceMap> | null
): NormalizedContestRecord | null {
  const externalIdRaw = raw.id;
  if (externalIdRaw === undefined || externalIdRaw === null || String(externalIdRaw).trim() === "") {
    return null;
  }
  const externalId = String(externalIdRaw).trim();

  const platform = mapResourceToPlatform(raw.resource ?? raw.host, raw.resource_id, resourceMap);
  if (!platform) return null;

  const title = sanitizeContestTitle(raw.event);
  if (!title) return null;

  const contestUrl = normalizeAndValidateContestUrl(raw.href, platform);
  if (!contestUrl) return null;

  const startsAt = normalizeUtcIsoTimestamp(raw.start);
  if (!startsAt) return null;
  const startMs = Date.parse(startsAt);

  let endsAt = normalizeUtcIsoTimestamp(raw.end);
  const rawDuration = raw.duration !== undefined && raw.duration !== null ? Number(raw.duration) : NaN;

  if (!endsAt && Number.isFinite(rawDuration) && rawDuration > 0) {
    endsAt = new Date(startMs + Math.round(rawDuration) * 1000).toISOString();
  }
  if (!endsAt) return null;

  const endMs = Date.parse(endsAt);
  if (!Number.isFinite(endMs) || endMs <= startMs) return null;

  const durationSeconds = Math.round((endMs - startMs) / 1000);
  if (durationSeconds <= 0 || durationSeconds > MAX_REASONABLE_DURATION_SECONDS) {
    return null;
  }

  return {
    source: "clist",
    external_id: externalId,
    platform,
    title,
    contest_url: contestUrl,
    starts_at: startsAt,
    ends_at: endsAt,
    duration_seconds: durationSeconds,
    is_cancelled: raw.cancelled === true,
  };
}

export interface NormalizeBatchResult {
  records: NormalizedContestRecord[];
  droppedCount: number;
}

export function normalizeClistContestBatch(
  rawContests: readonly ClistRawContest[],
  resourceMap?: Partial<ClistResourceMap> | null
): NormalizeBatchResult {
  const dedupedByExternalId = new Map<string, NormalizedContestRecord>();
  let droppedCount = 0;

  for (const raw of rawContests) {
    const normalized = normalizeClistContest(raw, resourceMap);
    if (!normalized) {
      droppedCount += 1;
      continue;
    }
    dedupedByExternalId.set(normalized.external_id, normalized);
  }

  return {
    records: Array.from(dedupedByExternalId.values()),
    droppedCount,
  };
}

export function buildClistResourceMap(resources: readonly ClistRawResource[]): Partial<ClistResourceMap> {
  const map: Partial<ClistResourceMap> = {};
  for (const resource of resources) {
    const idNum = Number(resource.id);
    if (!Number.isFinite(idNum) || idNum <= 0) continue;
    const platform = mapResourceToPlatform(resource.name);
    if (platform && map[platform] === undefined) {
      map[platform] = idNum;
    }
  }
  return map;
}

export function sanitizeSyncError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err ?? "Unknown sync error");
  // Never expose credentials, tokens, or verbose stack traces publicly
  const redacted = message
    .replace(/ApiKey\s+[^\s]+/gi, "ApiKey [redacted]")
    .replace(/Bearer\s+[^\s]+/gi, "Bearer [redacted]")
    .replace(/https?:\/\/[^\s]+/gi, "[upstream-url]");
  return redacted.slice(0, 200);
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}
