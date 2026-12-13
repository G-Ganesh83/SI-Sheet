import assert from "node:assert/strict";
import {
  CHUNK_RELOAD_STORAGE_KEY,
  bumpChunkRetryEpoch,
  getChunkRetryEpoch,
  isChunkLoadError,
  registerChunkRetryReset,
  shouldSkipPrefetch,
  trySafeChunkReload,
  type ReloadStorageLike,
} from "../src/utils/chunkRecovery";
import { normalizePlatform, normalizeTitle } from "../src/utils/problemNormalize";

function runTest(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

function createMemoryStorage(): ReloadStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

runTest("isChunkLoadError detects Vite, Safari, Firefox, and Webpack chunk load failures", () => {
  assert.equal(
    isChunkLoadError(new TypeError("Failed to fetch dynamically imported module: https://si-sheet.vercel.app/assets/ProblemsView-abc.js")),
    true
  );
  assert.equal(isChunkLoadError(new Error("Importing a module script failed.")), true);
  assert.equal(isChunkLoadError(new Error("error loading dynamically imported module")), true);
  assert.equal(isChunkLoadError(new Error("Loading chunk 12 failed.")), true);
  assert.equal(isChunkLoadError(new Error("Unable to preload CSS for /assets/Topics.css")), true);

  const namedErr = new Error("missing");
  namedErr.name = "ChunkLoadError";
  assert.equal(isChunkLoadError(namedErr), true);

  assert.equal(isChunkLoadError(new Error("Unexpected null property read")), false);
  assert.equal(isChunkLoadError(null), false);
});

runTest("trySafeChunkReload enforces cooldown to prevent infinite reload loops", () => {
  const storage = createMemoryStorage();
  let reloadCalls = 0;
  const reload = () => {
    reloadCalls += 1;
  };

  assert.equal(trySafeChunkReload({ storage, now: 10_000, reload }), true);
  assert.equal(reloadCalls, 1);
  assert.equal(storage.getItem(CHUNK_RELOAD_STORAGE_KEY), "10000");

  // Subsequent attempt within 30s cooldown must not trigger another reload
  assert.equal(trySafeChunkReload({ storage, now: 25_000, reload }), false);
  assert.equal(reloadCalls, 1);

  // Attempt after cooldown expires is permitted
  assert.equal(trySafeChunkReload({ storage, now: 41_000, reload }), true);
  assert.equal(reloadCalls, 2);
});

runTest("trySafeChunkReload degrades cleanly when storage is unavailable or throws", () => {
  const throwingStorage: ReloadStorageLike = {
    getItem: () => {
      throw new Error("SecurityError");
    },
    setItem: () => {
      throw new Error("SecurityError");
    },
  };
  let reloadCalls = 0;
  assert.equal(
    trySafeChunkReload({
      storage: throwingStorage,
      now: 1000,
      reload: () => {
        reloadCalls += 1;
      },
    }),
    true
  );
  assert.equal(reloadCalls, 1);
});

runTest("shouldSkipPrefetch respects Save-Data and slow 2G connections", () => {
  assert.equal(shouldSkipPrefetch(null), false);
  assert.equal(shouldSkipPrefetch({ saveData: false, effectiveType: "4g" }), false);
  assert.equal(shouldSkipPrefetch({ saveData: false, effectiveType: "3g" }), false);
  assert.equal(shouldSkipPrefetch({ saveData: true, effectiveType: "4g" }), true);
  assert.equal(shouldSkipPrefetch({ saveData: false, effectiveType: "2g" }), true);
  assert.equal(shouldSkipPrefetch({ saveData: false, effectiveType: "slow-2g" }), true);
});

runTest("Extracted problem normalization helpers preserve canonical behavior", () => {
  assert.equal(normalizeTitle("  Two Sum! (II) "), "two sum ii");
  assert.equal(normalizePlatform("gfg"), "GeeksforGeeks");
  assert.equal(normalizePlatform("hive smart interviews"), "Smart Interviews");
  assert.equal(normalizePlatform("leetcode"), "LeetCode");
  assert.equal(normalizePlatform(""), "Unknown");
});

runTest("bumpChunkRetryEpoch monotonically advances retry generation and triggers reset callbacks", () => {
  let resetCalls = 0;
  const unregister = registerChunkRetryReset(() => {
    resetCalls += 1;
  });

  const initial = getChunkRetryEpoch();
  const next = bumpChunkRetryEpoch();
  assert.equal(next, initial + 1);
  assert.equal(getChunkRetryEpoch(), next);
  assert.equal(resetCalls, 1);

  unregister();
  bumpChunkRetryEpoch();
  assert.equal(resetCalls, 1);
});
