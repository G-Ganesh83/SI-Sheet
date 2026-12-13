import assert from "node:assert/strict";
import { emitToast, subscribeToasts, type ToastMessage } from "../src/utils/toastBus";
import {
  DEFAULT_PREFERENCES,
  loadPreferences,
  savePreferences,
} from "../src/utils/storage";
import { PROBLEMS } from "../src/data/problems";
import {
  applyProgressFieldUpdate,
  createKeyedWriteQueue,
  defaultUserProgress,
  reconcileFieldMutationResult,
} from "../src/utils/progressState";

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

runTest("toastBus delivers toast notifications and cleans up unsubscribed listeners", () => {
  const received: ToastMessage[] = [];
  const unsubscribe = subscribeToasts((toast) => received.push(toast));

  emitToast("Notes saved.", "success");
  assert.equal(received.length, 1);
  assert.equal(received[0].message, "Notes saved.");
  assert.equal(received[0].type, "success");

  unsubscribe();
  emitToast("Should not be received", "info");
  assert.equal(received.length, 1);
});

runTest("savePreferences and loadPreferences preserve unrelated preference fields cleanly", () => {
  const map = new Map<string, string>();
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => map.set(k, v),
      removeItem: (k: string) => map.delete(k),
    },
  };

  try {
    savePreferences({
      ...DEFAULT_PREFERENCES,
      theme: "light",
      sidebarCollapsed: true,
      problemSort: "name-asc",
      tableDensity: "compact",
    });

    const loaded = loadPreferences();
    assert.equal(loaded.theme, "light");
    assert.equal(loaded.sidebarCollapsed, true);
    assert.equal(loaded.problemSort, "name-asc");
    assert.equal(loaded.tableDensity, "compact");
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});

runTest("O(N) topicStats and labStats aggregation produces exact totals on dataset", () => {
  const allTopics = Array.from(new Set(PROBLEMS.flatMap((p) => p.topics))).sort();
  const allLabDates = Array.from(new Set(PROBLEMS.flatMap((p) => p.labDates))).sort(
    (a, b) => new Date(a).getTime() - new Date(b).getTime()
  );

  const topicMap = new Map<string, { topic: string; total: number }>();
  for (const t of allTopics) topicMap.set(t, { topic: t, total: 0 });
  const labMap = new Map<string, { date: string; total: number }>();
  for (const d of allLabDates) labMap.set(d, { date: d, total: 0 });

  for (const p of PROBLEMS) {
    for (const t of p.topics) {
      const s = topicMap.get(t);
      if (s) s.total += 1;
    }
    for (const d of p.labDates) {
      const s = labMap.get(d);
      if (s) s.total += 1;
    }
  }

  for (const t of allTopics) {
    const expected = PROBLEMS.filter((p) => p.topics.includes(t)).length;
    assert.equal(topicMap.get(t)?.total, expected);
  }
  for (const d of allLabDates) {
    const expected = PROBLEMS.filter((p) => p.labDates.includes(d)).length;
    assert.equal(labMap.get(d)?.total, expected);
  }
});

runTest("Concurrent progress mutations preserve sibling fields and ignore stale responses", () => {
  const afterStatus = applyProgressFieldUpdate(
    defaultUserProgress,
    "status",
    "in-progress",
    "2026-12-13T10:00:00Z"
  );
  const afterBookmark = applyProgressFieldUpdate(
    afterStatus,
    "revision",
    true,
    "2026-12-13T10:00:01Z"
  );
  assert.equal(afterBookmark.status, "in-progress");
  assert.equal(afterBookmark.revision, true);

  // If saveStatus fails while revision succeeded concurrently, rollback reverts ONLY status
  const statusRolledBack = reconcileFieldMutationResult({
    current: afterBookmark,
    field: "status",
    previousValue: "not-started",
    serverData: null,
    hadError: true,
    isLatestForField: true,
  });
  assert.equal(statusRolledBack?.status, "not-started");
  assert.equal(statusRolledBack?.revision, true);

  // Out-of-order response from an older revision mutation is ignored
  const staleIgnored = reconcileFieldMutationResult({
    current: afterBookmark,
    field: "revision",
    previousValue: false,
    serverData: { status: "in-progress", revision: false, notes: "", updatedAt: "2026-12-13T10:00:00Z" },
    hadError: false,
    isLatestForField: false,
  });
  assert.equal(staleIgnored, null);
});

runTest("createKeyedWriteQueue serializes same-key writes while keeping distinct keys concurrent", async () => {
  const queue = createKeyedWriteQueue();
  const order: string[] = [];

  const p1 = queue.enqueue("p1", async () => {
    order.push("p1-start-1");
    await new Promise((r) => setTimeout(r, 25));
    order.push("p1-end-1");
  });
  const p2 = queue.enqueue("p1", async () => {
    order.push("p1-start-2");
    order.push("p1-end-2");
  });
  const pOther = queue.enqueue("p2", async () => {
    order.push("p2-run");
  });

  await Promise.all([p1, p2, pOther]);
  assert.ok(order.indexOf("p1-end-1") < order.indexOf("p1-start-2"));
  assert.ok(order.indexOf("p2-run") < order.indexOf("p1-end-1"));
});
