export type ContestPlatform = "leetcode" | "codechef" | "codeforces";

export type ContestStatus = "live" | "starting_soon" | "upcoming" | "completed" | "cancelled";

export type ContestCategory = "regular" | "practice" | "extended" | "completed" | "cancelled";

export type ContestSyncState = "idle" | "running" | "success" | "partial" | "error";

export interface Contest {
  id: string;
  source: string;
  external_id: string;
  platform: ContestPlatform;
  title: string;
  contest_url: string;
  starts_at: string;
  ends_at: string;
  duration_seconds: number;
  is_cancelled: boolean;
  updated_at: string;
}

export interface ContestSyncStatus {
  source: string;
  last_attempted_at: string | null;
  last_successful_at: string | null;
  last_status: ContestSyncState;
  sanitized_error: string | null;
  records_total: number;
  platform_freshness: Partial<Record<ContestPlatform, string | null>>;
  horizon_start: string | null;
  horizon_end: string | null;
  updated_at: string | null;
}

export interface ContestWeekRange {
  weekStartMs: number;
  weekEndMs: number;
  weekStartIsoDate: string;
  weekOffset: number;
  label: string;
}

export interface ContestDataSnapshot {
  contests: Contest[];
  syncStatus: ContestSyncStatus | null;
  fetchedAt: number;
  fromCache: boolean;
}
