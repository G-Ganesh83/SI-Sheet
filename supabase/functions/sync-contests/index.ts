import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.7";
import {
  buildClistResourceMap,
  constantTimeEqual,
  normalizeClistContestBatch,
  sanitizeSyncError,
  type ClistRawContest,
  type ClistRawResource,
  type ClistResourceMap,
  type ContestPlatform,
} from "./clist.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-trigger",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SOURCE_NAME = "clist";
const RESOURCE_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const PAST_WINDOW_DAYS = 14;
const FUTURE_HORIZON_DAYS = 45;
const RETENTION_DAYS = 90;
const PAGE_LIMIT = 200;
const MAX_PAGES = 10;
const UPSTREAM_TIMEOUT_MS = 15000;
const MAX_RETRY_AFTER_MS = 12000;

interface ClistListResponse<T> {
  meta?: {
    next?: string | null;
    total_count?: number;
    limit?: number;
    offset?: number;
  };
  objects?: T[];
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(Math.round(seconds * 1000), MAX_RETRY_AFTER_MS);
  }
  const parsedDate = Date.parse(headerValue);
  if (Number.isFinite(parsedDate)) {
    const delta = parsedDate - Date.now();
    return delta > 0 ? Math.min(delta, MAX_RETRY_AFTER_MS) : 0;
  }
  return null;
}

async function fetchClistJson<T>(
  url: string,
  username: string,
  apiKey: string
): Promise<ClistListResponse<T>> {
  const maxAttempts = 3;
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `ApiKey ${username}:${apiKey}`,
          "User-Agent": "SI-Sheet-ContestSync/1.0",
        },
        signal: controller.signal,
      });

      if (response.status === 429 || response.status >= 500) {
        const retryAfter = parseRetryAfterMs(response.headers.get("Retry-After"));
        const backoffMs = retryAfter ?? Math.min(1500 * Math.pow(2, attempt - 1), MAX_RETRY_AFTER_MS);
        lastError = new Error(`CLIST upstream HTTP ${response.status}`);
        if (attempt < maxAttempts) {
          await sleep(backoffMs);
          continue;
        }
        throw lastError;
      }

      if (!response.ok) {
        throw new Error(`CLIST upstream HTTP ${response.status}`);
      }

      return (await response.json()) as ClistListResponse<T>;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (attempt < maxAttempts) {
        await sleep(Math.min(1200 * attempt, 5000));
        continue;
      }
      throw lastError;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError ?? new Error("CLIST fetch failed");
}

function isCompleteResourceMap(value: unknown): value is ClistResourceMap {
  if (!value || typeof value !== "object") return false;
  const obj = value as Record<string, unknown>;
  return (
    typeof obj.leetcode === "number" &&
    typeof obj.codechef === "number" &&
    typeof obj.codeforces === "number"
  );
}

async function resolveResourceMap(
  username: string,
  apiKey: string,
  cachedMap: unknown,
  cachedAt: string | null
): Promise<{ map: ClistResourceMap; refreshedAt: string | null }> {
  const cacheAgeMs = cachedAt ? Date.now() - Date.parse(cachedAt) : Infinity;
  if (isCompleteResourceMap(cachedMap) && Number.isFinite(cacheAgeMs) && cacheAgeMs < RESOURCE_CACHE_MAX_AGE_MS) {
    return { map: cachedMap, refreshedAt: null };
  }

  const targetNames = ["leetcode.com", "codechef.com", "codeforces.com"];
  const params = new URLSearchParams({
    name__in: targetNames.join(","),
    limit: "20",
  });

  const payload = await fetchClistJson<ClistRawResource>(
    `https://clist.by/api/v4/json/resource/?${params.toString()}`,
    username,
    apiKey
  );

  const discovered = buildClistResourceMap(payload.objects ?? []);
  if (!isCompleteResourceMap(discovered)) {
    throw new Error("Unable to resolve all target CLIST resource IDs");
  }

  return {
    map: discovered,
    refreshedAt: new Date().toISOString(),
  };
}

async function fetchAllHorizonContests(
  username: string,
  apiKey: string,
  resourceMap: ClistResourceMap,
  horizonStartIso: string,
  horizonEndIso: string
): Promise<{ objects: ClistRawContest[]; completedAllPages: boolean }> {
  const resourceIds = [
    String(resourceMap.leetcode),
    String(resourceMap.codechef),
    String(resourceMap.codeforces),
  ].join(",");

  const baseParams = new URLSearchParams({
    resource_id__in: resourceIds,
    end__gt: horizonStartIso,
    start__lt: horizonEndIso,
    order_by: "start",
    limit: String(PAGE_LIMIT),
    offset: "0",
  });

  let nextUrl: string | null = `https://clist.by/api/v4/json/contest/?${baseParams.toString()}`;
  const collected: ClistRawContest[] = [];
  let page = 0;
  let completedAllPages = false;

  while (nextUrl && page < MAX_PAGES) {
    page += 1;
    const response = await fetchClistJson<ClistRawContest>(nextUrl, username, apiKey);
    const items = Array.isArray(response.objects) ? response.objects : [];
    collected.push(...items);

    const rawNext = response.meta?.next;
    if (!rawNext) {
      completedAllPages = true;
      break;
    }

    if (rawNext.startsWith("https://clist.by/")) {
      nextUrl = rawNext;
    } else if (rawNext.startsWith("/")) {
      nextUrl = `https://clist.by${rawNext}`;
    } else {
      completedAllPages = true;
      break;
    }
  }

  return { objects: collected, completedAllPages };
}

async function authorizeRequest(
  req: Request,
  supabaseUrl: string,
  supabaseServiceKey: string,
  syncSecret: string | undefined
): Promise<{ authorized: boolean; triggerSource: string; reason?: string }> {
  const authHeader = req.headers.get("Authorization") ?? "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return { authorized: false, triggerSource: "unknown", reason: "Missing Authorization Bearer token" };
  }

  const token = match[1].trim();
  const triggerHeader = req.headers.get("x-sync-trigger")?.trim() || "authorized_secret";

  if (syncSecret && constantTimeEqual(token, syncSecret)) {
    return { authorized: true, triggerSource: triggerHeader };
  }

  if (constantTimeEqual(token, supabaseServiceKey)) {
    return { authorized: true, triggerSource: triggerHeader };
  }

  // Also allow an authenticated application admin JWT
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  if (anonKey) {
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const {
      data: { user },
      error: authErr,
    } = await userClient.auth.getUser(token);

    if (!authErr && user) {
      const adminClient = createClient(supabaseUrl, supabaseServiceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data: profile } = await adminClient
        .from("profiles")
        .select("role")
        .eq("user_id", user.id)
        .maybeSingle();

      if (profile?.role === "admin") {
        return { authorized: true, triggerSource: "admin_jwt" };
      }
      return { authorized: false, triggerSource: "user_jwt", reason: "Forbidden: admin privileges required" };
    }
  }

  return { authorized: false, triggerSource: "unauthorized", reason: "Invalid authorization credentials" };
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const clistUsername = Deno.env.get("CLIST_USERNAME") ?? "";
  const clistApiKey = Deno.env.get("CLIST_API_KEY") ?? "";
  const syncSecret = Deno.env.get("CONTEST_SYNC_SECRET")?.trim();

  if (!supabaseUrl || !supabaseServiceKey) {
    return jsonResponse({ error: "Server configuration missing" }, 500);
  }

  const authCheck = await authorizeRequest(req, supabaseUrl, supabaseServiceKey, syncSecret);
  if (!authCheck.authorized) {
    const status = authCheck.reason?.startsWith("Forbidden") ? 403 : 401;
    return jsonResponse({ error: authCheck.reason ?? "Unauthorized" }, status);
  }

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  if (!clistUsername || !clistApiKey) {
    const sanitizedError = "Upstream contest provider credentials are not configured.";
    await supabaseAdmin
      .from("contest_sync_status")
      .upsert(
        {
          source: SOURCE_NAME,
          last_attempted_at: new Date().toISOString(),
          last_status: "error",
          sanitized_error: sanitizedError,
        },
        { onConflict: "source" }
      );
    await supabaseAdmin.rpc("record_contest_sync_run", {
      p_source: SOURCE_NAME,
      p_trigger_source: authCheck.triggerSource,
      p_status: "error",
      p_error_code: "MISSING_CREDENTIALS",
      p_error_summary: sanitizedError,
    });
    return jsonResponse({ error: sanitizedError }, 500);
  }

  // Acquire short atomic lease lock so overlapping cron/manual triggers don't thrash upstream
  const { data: lockRows, error: lockErr } = await supabaseAdmin.rpc("acquire_contest_sync_lock", {
    p_source: SOURCE_NAME,
    p_ttl_seconds: 180,
  });

  if (lockErr || !Array.isArray(lockRows) || lockRows.length === 0) {
    return jsonResponse({ error: "Unable to acquire sync lock" }, 500);
  }

  const lock = lockRows[0] as {
    acquired: boolean;
    lock_token: string | null;
    resource_ids: unknown;
    resource_ids_fetched_at: string | null;
  };

  if (!lock.acquired || !lock.lock_token) {
    await supabaseAdmin.rpc("record_contest_sync_run", {
      p_source: SOURCE_NAME,
      p_trigger_source: authCheck.triggerSource,
      p_status: "skipped_locked",
      p_error_code: "LOCK_HELD",
      p_error_summary: "Skipped overlapping sync execution while lease was active.",
    });
    return jsonResponse({ status: "skipped_locked", message: "Sync already in progress" }, 200);
  }

  const attemptIso = new Date().toISOString();
  let updatedResourceMap: ClistResourceMap | null = null;
  let updatedResourceFetchedAt: string | null = null;

  try {
    const resolved = await resolveResourceMap(
      clistUsername,
      clistApiKey,
      lock.resource_ids,
      lock.resource_ids_fetched_at
    );
    const resourceMap = resolved.map;
    if (resolved.refreshedAt) {
      updatedResourceMap = resolved.map;
      updatedResourceFetchedAt = resolved.refreshedAt;
    }

    const nowMs = Date.now();
    const horizonStartIso = new Date(nowMs - PAST_WINDOW_DAYS * 86400 * 1000).toISOString();
    const horizonEndIso = new Date(nowMs + FUTURE_HORIZON_DAYS * 86400 * 1000).toISOString();
    const nowIso = new Date(nowMs).toISOString();

    const { objects, completedAllPages } = await fetchAllHorizonContests(
      clistUsername,
      clistApiKey,
      resourceMap,
      horizonStartIso,
      horizonEndIso
    );

    const { records, droppedCount } = normalizeClistContestBatch(objects, resourceMap);

    // Fetch existing IDs for accurate inserted vs updated metrics
    const existingExternalIds = new Set<string>();
    const existingFutureExternalIds = new Set<string>();
    const { data: existingRows } = await supabaseAdmin
      .from("contests")
      .select("external_id, starts_at")
      .eq("source", SOURCE_NAME)
      .gte("ends_at", horizonStartIso);

    if (Array.isArray(existingRows)) {
      for (const row of existingRows) {
        existingExternalIds.add(String(row.external_id));
        if (String(row.starts_at) >= nowIso && String(row.starts_at) <= horizonEndIso) {
          existingFutureExternalIds.add(String(row.external_id));
        }
      }
    }

    let insertedCount = 0;
    let updatedCount = 0;
    const seenExternalIds = new Set<string>();
    const platformFreshness: Record<ContestPlatform, string | null> = {
      leetcode: null,
      codechef: null,
      codeforces: null,
    };

    if (records.length > 0) {
      const payloadRows = records.map((rec) => {
        seenExternalIds.add(rec.external_id);
        platformFreshness[rec.platform] = nowIso;
        if (existingExternalIds.has(rec.external_id)) {
          updatedCount += 1;
        } else {
          insertedCount += 1;
        }
        return {
          ...rec,
          last_seen_at: nowIso,
        };
      });

      const { error: upsertErr } = await supabaseAdmin
        .from("contests")
        .upsert(payloadRows, { onConflict: "source,external_id" });

      if (upsertErr) {
        throw new Error(`Database upsert failed: ${upsertErr.message}`);
      }
    }

    // Only reconcile missing future entries or prune old history on a complete, healthy sync
    let prunedCount = 0;
    const platformsWithRows = (["leetcode", "codechef", "codeforces"] as ContestPlatform[]).filter(
      (p) => platformFreshness[p] !== null
    );

    if (completedAllPages && records.length > 0) {
      // Remove future contests dropped upstream (only for platforms present in this healthy response)
      const droppedFutureIds = Array.from(existingFutureExternalIds).filter((id) => !seenExternalIds.has(id));
      if (droppedFutureIds.length > 0 && platformsWithRows.length === 3) {
        const { error: delFutureErr, count } = await supabaseAdmin
          .from("contests")
          .delete({ count: "exact" })
          .eq("source", SOURCE_NAME)
          .in("external_id", droppedFutureIds)
          .gte("starts_at", nowIso);

        if (!delFutureErr && typeof count === "number") {
          prunedCount += count;
        }
      }

      // Enforce 90-day retention on completed historical contests
      const retentionCutoffIso = new Date(nowMs - RETENTION_DAYS * 86400 * 1000).toISOString();
      const { error: retentionErr, count: retentionDeleted } = await supabaseAdmin
        .from("contests")
        .delete({ count: "exact" })
        .eq("source", SOURCE_NAME)
        .lt("ends_at", retentionCutoffIso);

      if (!retentionErr && typeof retentionDeleted === "number") {
        prunedCount += retentionDeleted;
      }
    }

    const { count: totalActiveCount } = await supabaseAdmin
      .from("contests")
      .select("id", { count: "exact", head: true })
      .eq("source", SOURCE_NAME);

    const statusValue = completedAllPages ? "success" : "partial";

    await supabaseAdmin
      .from("contest_sync_status")
      .upsert(
        {
          source: SOURCE_NAME,
          last_attempted_at: attemptIso,
          last_successful_at: nowIso,
          last_status: statusValue,
          sanitized_error:
            droppedCount > 0 && records.length === 0
              ? "Upstream response contained no valid contest records."
              : null,
          records_inserted: insertedCount,
          records_updated: updatedCount,
          records_total: totalActiveCount ?? records.length,
          platform_freshness: platformFreshness,
          horizon_start: horizonStartIso,
          horizon_end: horizonEndIso,
        },
        { onConflict: "source" }
      );

    await supabaseAdmin.rpc("record_contest_sync_run", {
      p_source: SOURCE_NAME,
      p_trigger_source: authCheck.triggerSource,
      p_status: statusValue,
      p_fetched_count: objects.length,
      p_inserted_count: insertedCount,
      p_updated_count: updatedCount,
      p_pruned_count: prunedCount,
    });

    return jsonResponse({
      status: statusValue,
      fetched: objects.length,
      normalized: records.length,
      dropped: droppedCount,
      inserted: insertedCount,
      updated: updatedCount,
      pruned: prunedCount,
      total_stored: totalActiveCount ?? records.length,
      horizon_start: horizonStartIso,
      horizon_end: horizonEndIso,
      completed_all_pages: completedAllPages,
    });
  } catch (err) {
    const sanitized = sanitizeSyncError(err);

    // Never clear existing contests on error; update only sanitized failure telemetry
    await supabaseAdmin
      .from("contest_sync_status")
      .upsert(
        {
          source: SOURCE_NAME,
          last_attempted_at: attemptIso,
          last_status: "error",
          sanitized_error: sanitized,
        },
        { onConflict: "source" }
      );

    await supabaseAdmin.rpc("record_contest_sync_run", {
      p_source: SOURCE_NAME,
      p_trigger_source: authCheck.triggerSource,
      p_status: "error",
      p_error_code: "SYNC_FAILED",
      p_error_summary: sanitized,
    });

    return jsonResponse({ status: "error", error: sanitized }, 502);
  } finally {
    await supabaseAdmin.rpc("release_contest_sync_lock", {
      p_source: SOURCE_NAME,
      p_lock_token: lock.lock_token,
      p_resource_ids: updatedResourceMap,
      p_resource_ids_fetched_at: updatedResourceFetchedAt,
    });
  }
});
