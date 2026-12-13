import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { fetchContestsFromSupabase } from "../services/contestService";
import type { Contest, ContestSyncStatus } from "../types/contest";
import { loadContestCache, saveContestCache } from "../utils/storage";

interface ContestStoreState {
  contests: Contest[];
  syncStatus: ContestSyncStatus | null;
  fetchedAt: number | null;
  fromCache: boolean;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
}

const STALE_AUTO_REFRESH_MS = 5 * 60 * 1000;
const COUNTDOWN_TICK_MS = 15000;

let sharedState: ContestStoreState | null = null;
let latestRequestSeq = 0;
let initializedListeners = 0;
const listeners = new Set<() => void>();

function getStoreSnapshot(): ContestStoreState {
  if (sharedState) return sharedState;
  const cached = loadContestCache();
  sharedState = {
    contests: cached?.contests ?? [],
    syncStatus: cached?.syncStatus ?? null,
    fetchedAt: cached?.fetchedAt ?? null,
    fromCache: Boolean(cached && cached.contests.length > 0),
    loading: !cached,
    refreshing: false,
    error: null,
  };
  return sharedState;
}

function updateSharedState(updater: (prev: ContestStoreState) => ContestStoreState): void {
  const prev = getStoreSnapshot();
  sharedState = updater(prev);
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  initializedListeners += 1;
  return () => {
    listeners.delete(listener);
    initializedListeners = Math.max(0, initializedListeners - 1);
  };
}

async function performRefresh(): Promise<void> {
  const seq = ++latestRequestSeq;
  const current = getStoreSnapshot();
  updateSharedState((prev) => ({
    ...prev,
    loading: prev.contests.length === 0 && !current.fetchedAt,
    refreshing: true,
    error: null,
  }));

  try {
    const result = await fetchContestsFromSupabase();
    if (seq !== latestRequestSeq) return;
    saveContestCache(result.contests, result.syncStatus, result.fetchedAt);
    updateSharedState(() => ({
      contests: result.contests,
      syncStatus: result.syncStatus,
      fetchedAt: result.fetchedAt,
      fromCache: false,
      loading: false,
      refreshing: false,
      error: null,
    }));
  } catch (err) {
    if (seq !== latestRequestSeq) return;
    const message = err instanceof Error ? err.message : "Unable to load contests";
    updateSharedState((prev) => ({
      ...prev,
      loading: false,
      refreshing: false,
      error: message,
    }));
  }
}

export function useContests() {
  const store = useSyncExternalStore(subscribe, getStoreSnapshot, getStoreSnapshot);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const refresh = useCallback(async () => {
    await performRefresh();
    setNowMs(Date.now());
  }, []);

  // Network-first fetch on mount (deferred out of synchronous effect body, shared across hooks)
  useEffect(() => {
    const current = getStoreSnapshot();
    const ageMs = current.fetchedAt ? Date.now() - current.fetchedAt : Infinity;
    if (!current.refreshing && (current.fromCache || current.fetchedAt === null || ageMs > STALE_AUTO_REFRESH_MS)) {
      const timer = window.setTimeout(() => {
        void performRefresh();
      }, 0);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, []);

  // Lightweight shared timer for countdown & IST week rollover, plus instant visibility recalc
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      setNowMs(Date.now());
    }, COUNTDOWN_TICK_MS);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "hidden") return;
      const currentNow = Date.now();
      setNowMs(currentNow);
      const current = getStoreSnapshot();
      if (initializedListeners > 0 && (!current.fetchedAt || currentNow - current.fetchedAt > STALE_AUTO_REFRESH_MS)) {
        void performRefresh();
      }
    };

    const handleOnline = () => {
      setNowMs(Date.now());
      void performRefresh();
    };

    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    window.addEventListener("focus", handleVisibilityOrFocus);
    window.addEventListener("online", handleOnline);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  return {
    ...store,
    nowMs,
    refresh,
  };
}
