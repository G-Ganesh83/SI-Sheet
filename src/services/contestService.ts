import { getSupabaseClient, isSupabaseConfigured } from "../lib/supabase";
import type { Contest, ContestPlatform, ContestSyncStatus } from "../types/contest";

export interface FetchContestsResult {
  contests: Contest[];
  syncStatus: ContestSyncStatus | null;
  fetchedAt: number;
}

const VALID_PLATFORMS: ReadonlySet<ContestPlatform> = new Set([
  "leetcode",
  "codechef",
  "codeforces",
]);

const REQUEST_TIMEOUT_MS = 10000;
const FETCH_HISTORY_DAYS = 60;

let inFlightPromise: Promise<FetchContestsResult> | null = null;

function withTimeout<T>(promiseLike: PromiseLike<T>, timeoutMs: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(message));
    }, timeoutMs);

    Promise.resolve(promiseLike).then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function normalizeContestRow(row: Record<string, unknown>): Contest | null {
  const platform = typeof row.platform === "string" ? (row.platform as ContestPlatform) : null;
  if (!platform || !VALID_PLATFORMS.has(platform)) return null;
  if (
    typeof row.id !== "string" ||
    typeof row.title !== "string" ||
    typeof row.contest_url !== "string" ||
    typeof row.starts_at !== "string" ||
    typeof row.ends_at !== "string"
  ) {
    return null;
  }

  return {
    id: row.id,
    source: typeof row.source === "string" ? row.source : "clist",
    external_id: typeof row.external_id === "string" ? row.external_id : row.id,
    platform,
    title: row.title,
    contest_url: row.contest_url,
    starts_at: row.starts_at,
    ends_at: row.ends_at,
    duration_seconds:
      typeof row.duration_seconds === "number" && Number.isFinite(row.duration_seconds)
        ? row.duration_seconds
        : Math.max(0, Math.round((Date.parse(row.ends_at) - Date.parse(row.starts_at)) / 1000)),
    is_cancelled: Boolean(row.is_cancelled),
    updated_at: typeof row.updated_at === "string" ? row.updated_at : row.starts_at,
  };
}

export async function fetchContestsFromSupabase(): Promise<FetchContestsResult> {
  if (!isSupabaseConfigured) {
    throw new Error("Supabase is not configured in this environment.");
  }

  if (inFlightPromise) {
    return inFlightPromise;
  }

  inFlightPromise = (async () => {
    const supabase = getSupabaseClient();
    const minEndIso = new Date(Date.now() - FETCH_HISTORY_DAYS * 86400 * 1000).toISOString();

    const contestsQuery = supabase
      .from("contests")
      .select("id, source, external_id, platform, title, contest_url, starts_at, ends_at, duration_seconds, is_cancelled, updated_at")
      .gte("ends_at", minEndIso)
      .order("starts_at", { ascending: true })
      .limit(500);

    const statusQuery = supabase
      .from("contest_sync_status")
      .select("source, last_attempted_at, last_successful_at, last_status, sanitized_error, records_total, platform_freshness, horizon_start, horizon_end, updated_at")
      .eq("source", "clist")
      .maybeSingle();

    const [contestsRes, statusRes] = await withTimeout(
      Promise.all([contestsQuery, statusQuery]),
      REQUEST_TIMEOUT_MS,
      "Timed out loading contest calendar"
    );

    if (contestsRes.error) {
      throw new Error(contestsRes.error.message || "Failed to load contests");
    }

    const contests = (contestsRes.data ?? [])
      .map((row) => normalizeContestRow(row as Record<string, unknown>))
      .filter((item): item is Contest => item !== null);

    const syncStatus: ContestSyncStatus | null =
      !statusRes.error && statusRes.data
        ? {
            source: String(statusRes.data.source ?? "clist"),
            last_attempted_at: statusRes.data.last_attempted_at ?? null,
            last_successful_at: statusRes.data.last_successful_at ?? null,
            last_status: (statusRes.data.last_status as ContestSyncStatus["last_status"]) ?? "idle",
            sanitized_error: statusRes.data.sanitized_error ?? null,
            records_total: Number(statusRes.data.records_total ?? contests.length),
            platform_freshness:
              (statusRes.data.platform_freshness as ContestSyncStatus["platform_freshness"]) ?? {},
            horizon_start: statusRes.data.horizon_start ?? null,
            horizon_end: statusRes.data.horizon_end ?? null,
            updated_at: statusRes.data.updated_at ?? null,
          }
        : null;

    return {
      contests,
      syncStatus,
      fetchedAt: Date.now(),
    };
  })().finally(() => {
    inFlightPromise = null;
  });

  return inFlightPromise;
}
