export const CHUNK_RELOAD_STORAGE_KEY = "si-sheet:chunk-reload-ts";
export const CHUNK_RELOAD_COOLDOWN_MS = 30_000;

export interface ReloadStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface NetworkConnectionLike {
  saveData?: boolean;
  effectiveType?: string;
}

const CHUNK_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
  /error loading dynamically imported module/i,
  /loading chunk [\w-]+ failed/i,
  /loading css chunk [\w-]+ failed/i,
  /unable to preload css/i,
  /chunkloaderror/i,
];

/**
 * Determines whether an error came from a failed dynamic module / chunk load
 * (e.g. offline navigation or stale asset hash after a new deployment).
 */
export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  if (typeof error === "object" && "name" in error && String((error as { name: unknown }).name) === "ChunkLoadError") {
    return true;
  }
  const message = error instanceof Error ? error.message : String(error);
  return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

/**
 * Performs a bounded page reload for stale chunk recovery while preventing infinite
 * reload loops via a sessionStorage timestamp cooldown.
 */
export function trySafeChunkReload(options?: {
  storage?: ReloadStorageLike | null;
  now?: number;
  reload?: () => void;
  cooldownMs?: number;
}): boolean {
  const storage =
    options && "storage" in options
      ? options.storage
      : typeof window !== "undefined"
        ? window.sessionStorage
        : null;
  const now = options?.now ?? Date.now();
  const cooldownMs = options?.cooldownMs ?? CHUNK_RELOAD_COOLDOWN_MS;
  const reload =
    options?.reload ??
    (() => {
      if (typeof window !== "undefined") {
        window.location.reload();
      }
    });

  if (storage) {
    try {
      const lastRaw = storage.getItem(CHUNK_RELOAD_STORAGE_KEY);
      const lastTs = lastRaw ? Number(lastRaw) : NaN;
      if (Number.isFinite(lastTs) && now - lastTs < cooldownMs) {
        return false;
      }
      storage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now));
    } catch {
      // Ignore storage access errors (e.g. private browsing restrictions)
    }
  }

  reload();
  return true;
}

let chunkRetryEpoch = 0;
const retryResetCallbacks = new Set<() => void>();

/**
 * Monotonic counter bumped when recovering from a failed lazy chunk load
 * (via ErrorBoundary retry or navigating away from a failed view) so
 * subsequent attempts create a fresh React.lazy handle without looping
 * during React's synchronous Suspense error propagation.
 */
export function getChunkRetryEpoch(): number {
  return chunkRetryEpoch;
}

export function registerChunkRetryReset(cb: () => void): () => void {
  retryResetCallbacks.add(cb);
  return () => {
    retryResetCallbacks.delete(cb);
  };
}

export function bumpChunkRetryEpoch(): number {
  chunkRetryEpoch += 1;
  for (const cb of retryResetCallbacks) {
    cb();
  }
  return chunkRetryEpoch;
}

/**
 * Respects Data Saver / Save-Data and slow 2G connections before speculatively
 * prefetching route chunks on hover or focus.
 */
export function shouldSkipPrefetch(connection?: NetworkConnectionLike | null): boolean {
  const conn =
    connection !== undefined
      ? connection
      : typeof navigator !== "undefined"
        ? ((navigator as Navigator & { connection?: NetworkConnectionLike }).connection ?? null)
        : null;

  if (!conn) return false;
  if (conn.saveData) return true;
  const effectiveType = typeof conn.effectiveType === "string" ? conn.effectiveType.toLowerCase() : "";
  return effectiveType === "slow-2g" || effectiveType === "2g";
}
