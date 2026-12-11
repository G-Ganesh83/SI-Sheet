import type { Contest, ContestSyncStatus } from "../types/contest";
import type { FilterState, ImportHistoryEntry, Problem } from "../types/tracker";
import {
  DEFAULT_DASHBOARD_LAYOUT,
  normalizeDashboardLayout,
  type DashboardLayoutConfig,
} from "./dashboardLayout";

export const STORAGE_KEYS = {
  PREFS: "si-sheet:prefs:v1",
  ONBOARDING: "si-sheet:onboarding:v1",
  CATALOG_CACHE: "si-sheet:catalog-cache:v1",
  CONTEST_CACHE: "si-sheet:contest-cache:v1",
  IMPORT_HISTORY: "si-sheet:import-history:v1",
  NAV_SESSION: "si-sheet:nav-session:v1",
  LEGACY_THEME: "si-sheet:theme",
  LEGACY_DATASET: "dsa-lab-tracker:dataset:v1",
  LEGACY_TRACKER: "dsa-lab-tracker:v1",
} as const;

export type ThemePreference = "system" | "dark" | "light";
export type ResolvedTheme = "dark" | "light";
export type TableDensity = "comfortable" | "compact";

export interface UserPreferences {
  version: 1;
  theme: ThemePreference;
  sidebarCollapsed: boolean;
  problemSort: FilterState["sortBy"];
  tableDensity: TableDensity;
  dashboardLayout: DashboardLayoutConfig;
}

export interface OnboardingState {
  version: 1;
  status: "completed" | "dismissed";
  updatedAt: string;
}

export interface PublicCatalogCache {
  version: 1;
  fetchedAt: number;
  problems: Problem[];
}

export interface NavSessionState {
  version: 1;
  scrollPositions: Record<string, number>;
  selectedTopic: string | null;
  selectedLab: string | null;
}

const VALID_SORTS: ReadonlySet<FilterState["sortBy"]> = new Set([
  "name-asc",
  "name-desc",
  "date-asc",
  "date-desc",
  "status",
  "topic",
  "platform",
]);

export const CATALOG_CACHE_SOFT_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const CATALOG_CACHE_MAX_FALLBACK_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_IMPORT_HISTORY = 10;
const MAX_SCROLL_ENTRIES = 50;

export const DEFAULT_PREFERENCES: UserPreferences = {
  version: 1,
  theme: "system",
  sidebarCollapsed: false,
  problemSort: "date-asc",
  tableDensity: "comfortable",
  dashboardLayout: DEFAULT_DASHBOARD_LAYOUT,
};

function getStorage(kind: "local" | "session"): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    const store = kind === "local" ? window.localStorage : window.sessionStorage;
    const probe = "__si_sheet_probe__";
    store.setItem(probe, "1");
    store.removeItem(probe);
    return store;
  } catch {
    return null;
  }
}

function safeReadJson<T>(kind: "local" | "session", key: string): T | null {
  const store = getStorage(kind);
  if (!store) return null;
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function safeWriteJson(kind: "local" | "session", key: string, value: unknown): boolean {
  const store = getStorage(kind);
  if (!store) return false;
  try {
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function safeRemoveKey(kind: "local" | "session", key: string): void {
  const store = getStorage(kind);
  if (!store) return;
  try {
    store.removeItem(key);
  } catch {
    // ignore
  }
}

export function getSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined" || !window.matchMedia) {
    return "dark";
  }
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

export function resolveTheme(pref: ThemePreference): ResolvedTheme {
  return pref === "system" ? getSystemTheme() : pref;
}

export function loadPreferences(): UserPreferences {
  const parsed = safeReadJson<Partial<UserPreferences>>("local", STORAGE_KEYS.PREFS);
  if (parsed && parsed.version === 1) {
    const theme: ThemePreference =
      parsed.theme === "dark" || parsed.theme === "light" || parsed.theme === "system"
        ? parsed.theme
        : DEFAULT_PREFERENCES.theme;
    const problemSort: FilterState["sortBy"] =
      parsed.problemSort && VALID_SORTS.has(parsed.problemSort)
        ? parsed.problemSort
        : DEFAULT_PREFERENCES.problemSort;
    const tableDensity: TableDensity =
      parsed.tableDensity === "compact" || parsed.tableDensity === "comfortable"
        ? parsed.tableDensity
        : DEFAULT_PREFERENCES.tableDensity;
    const dashboardLayout = normalizeDashboardLayout(parsed.dashboardLayout);
    return {
      version: 1,
      theme,
      sidebarCollapsed: Boolean(parsed.sidebarCollapsed),
      problemSort,
      tableDensity,
      dashboardLayout,
    };
  }

  // Migrate legacy si-sheet:theme if present
  const store = getStorage("local");
  let migratedTheme: ThemePreference = DEFAULT_PREFERENCES.theme;
  if (store) {
    try {
      const legacy = store.getItem(STORAGE_KEYS.LEGACY_THEME);
      if (legacy === "light" || legacy === "dark") {
        migratedTheme = legacy;
      }
    } catch {
      // ignore
    }
  }

  return {
    ...DEFAULT_PREFERENCES,
    theme: migratedTheme,
  };
}

export function savePreferences(prefs: UserPreferences): void {
  safeWriteJson("local", STORAGE_KEYS.PREFS, prefs);
  const store = getStorage("local");
  if (store) {
    try {
      if (prefs.theme === "dark" || prefs.theme === "light") {
        store.setItem(STORAGE_KEYS.LEGACY_THEME, prefs.theme);
      } else {
        store.removeItem(STORAGE_KEYS.LEGACY_THEME);
      }
    } catch {
      // ignore
    }
  }
}

export function loadOnboardingState(): OnboardingState | null {
  const parsed = safeReadJson<Partial<OnboardingState>>("local", STORAGE_KEYS.ONBOARDING);
  if (
    parsed &&
    parsed.version === 1 &&
    (parsed.status === "completed" || parsed.status === "dismissed")
  ) {
    return {
      version: 1,
      status: parsed.status,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
    };
  }
  return null;
}

export function saveOnboardingState(status: "completed" | "dismissed"): OnboardingState {
  const state: OnboardingState = {
    version: 1,
    status,
    updatedAt: new Date().toISOString(),
  };
  safeWriteJson("local", STORAGE_KEYS.ONBOARDING, state);
  return state;
}

export function sanitizeCachedProblem(value: unknown): Problem | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Partial<Problem>;
  if (
    typeof item.id !== "string" ||
    typeof item.title !== "string" ||
    typeof item.url !== "string" ||
    typeof item.platform !== "string" ||
    !Array.isArray(item.topics) ||
    !Array.isArray(item.labDates)
  ) {
    return null;
  }
  const topics = item.topics.filter((t): t is string => typeof t === "string" && t.trim() !== "");
  const labDates = Array.from(
    new Set(item.labDates.filter((d): d is string => typeof d === "string" && d.trim() !== ""))
  );
  if (!item.id.trim() || !item.title.trim() || !item.url.trim() || !item.platform.trim() || topics.length === 0) {
    return null;
  }
  return {
    id: item.id.trim(),
    title: item.title.trim(),
    url: item.url.trim(),
    platform: item.platform.trim(),
    topics,
    labDates,
  };
}

export function loadPublicCatalogCache(): PublicCatalogCache | null {
  const parsed = safeReadJson<Partial<PublicCatalogCache>>("local", STORAGE_KEYS.CATALOG_CACHE);
  if (
    !parsed ||
    parsed.version !== 1 ||
    typeof parsed.fetchedAt !== "number" ||
    !Array.isArray(parsed.problems)
  ) {
    return null;
  }

  const age = Date.now() - parsed.fetchedAt;
  if (age < 0 || age > CATALOG_CACHE_MAX_FALLBACK_AGE_MS) {
    safeRemoveKey("local", STORAGE_KEYS.CATALOG_CACHE);
    return null;
  }

  const problems = parsed.problems
    .map(sanitizeCachedProblem)
    .filter((p): p is Problem => Boolean(p));

  if (problems.length === 0) return null;

  return {
    version: 1,
    fetchedAt: parsed.fetchedAt,
    problems,
  };
}

export function savePublicCatalogCache(problems: Problem[], fetchedAt = Date.now()): void {
  if (problems.length === 0) return;
  safeWriteJson("local", STORAGE_KEYS.CATALOG_CACHE, {
    version: 1,
    fetchedAt,
    problems,
  } satisfies PublicCatalogCache);
}

export interface PublicContestCache {
  version: 1;
  fetchedAt: number;
  contests: Contest[];
  syncStatus: ContestSyncStatus | null;
}

export function loadContestCache(): PublicContestCache | null {
  const parsed = safeReadJson<Partial<PublicContestCache>>("local", STORAGE_KEYS.CONTEST_CACHE);
  if (
    parsed &&
    parsed.version === 1 &&
    typeof parsed.fetchedAt === "number" &&
    Array.isArray(parsed.contests)
  ) {
    const validContests = parsed.contests.filter(
      (item): item is Contest =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof item.id === "string" &&
        typeof item.title === "string" &&
        typeof item.contest_url === "string" &&
        typeof item.starts_at === "string" &&
        typeof item.ends_at === "string" &&
        (item.platform === "leetcode" || item.platform === "codechef" || item.platform === "codeforces")
    );
    return {
      version: 1,
      fetchedAt: parsed.fetchedAt,
      contests: validContests,
      syncStatus: parsed.syncStatus ?? null,
    };
  }
  return null;
}

export function saveContestCache(contests: Contest[], syncStatus: ContestSyncStatus | null, fetchedAt = Date.now()): void {
  safeWriteJson("local", STORAGE_KEYS.CONTEST_CACHE, {
    version: 1,
    fetchedAt,
    contests,
    syncStatus,
  } satisfies PublicContestCache);
}

export function clearPublicCatalogCache(): void {
  safeRemoveKey("local", STORAGE_KEYS.CATALOG_CACHE);
}

function isValidHistoryEntry(entry: unknown): entry is ImportHistoryEntry {
  if (!entry || typeof entry !== "object") return false;
  const e = entry as Partial<ImportHistoryEntry>;
  return (
    typeof e.id === "string" &&
    typeof e.timestamp === "string" &&
    typeof e.processed === "number" &&
    typeof e.added === "number" &&
    typeof e.updated === "number" &&
    typeof e.skipped === "number"
  );
}

export function loadImportHistory(): ImportHistoryEntry[] {
  const parsed = safeReadJson<{ version?: number; entries?: unknown[] }>("local", STORAGE_KEYS.IMPORT_HISTORY);
  if (parsed && parsed.version === 1 && Array.isArray(parsed.entries)) {
    return parsed.entries.filter(isValidHistoryEntry).slice(0, MAX_IMPORT_HISTORY);
  }

  // One-time cleanup & history migration from legacy dsa-lab-tracker:dataset:v1
  const legacy = safeReadJson<{ history?: unknown[] }>("local", STORAGE_KEYS.LEGACY_DATASET);
  if (legacy) {
    const migrated = Array.isArray(legacy.history)
      ? legacy.history.filter(isValidHistoryEntry).slice(0, MAX_IMPORT_HISTORY)
      : [];
    if (migrated.length > 0) {
      saveImportHistory(migrated);
    }
    safeRemoveKey("local", STORAGE_KEYS.LEGACY_DATASET);
    return migrated;
  }

  return [];
}

export function saveImportHistory(entries: ImportHistoryEntry[]): void {
  safeWriteJson("local", STORAGE_KEYS.IMPORT_HISTORY, {
    version: 1,
    entries: entries.slice(0, MAX_IMPORT_HISTORY),
  });
}

export function loadNavSession(): NavSessionState {
  const parsed = safeReadJson<Partial<NavSessionState>>("session", STORAGE_KEYS.NAV_SESSION);
  if (parsed && parsed.version === 1) {
    const scrollPositions: Record<string, number> = {};
    if (parsed.scrollPositions && typeof parsed.scrollPositions === "object") {
      for (const [k, v] of Object.entries(parsed.scrollPositions)) {
        if (typeof v === "number" && Number.isFinite(v) && v >= 0) {
          scrollPositions[k] = v;
        }
      }
    }
    return {
      version: 1,
      scrollPositions,
      selectedTopic: typeof parsed.selectedTopic === "string" ? parsed.selectedTopic : null,
      selectedLab: typeof parsed.selectedLab === "string" ? parsed.selectedLab : null,
    };
  }
  return {
    version: 1,
    scrollPositions: {},
    selectedTopic: null,
    selectedLab: null,
  };
}

export function saveNavSession(next: NavSessionState): void {
  const keys = Object.keys(next.scrollPositions);
  if (keys.length > MAX_SCROLL_ENTRIES) {
    const trimmed: Record<string, number> = {};
    for (const key of keys.slice(keys.length - MAX_SCROLL_ENTRIES)) {
      trimmed[key] = next.scrollPositions[key];
    }
    next = { ...next, scrollPositions: trimmed };
  }
  safeWriteJson("session", STORAGE_KEYS.NAV_SESSION, next);
}

export function saveRouteScrollPosition(scrollKey: string, scrollTop: number): void {
  if (!scrollKey || !Number.isFinite(scrollTop) || scrollTop < 0) return;
  const session = loadNavSession();
  session.scrollPositions[scrollKey] = Math.round(scrollTop);
  saveNavSession(session);
}

export function getRouteScrollPosition(scrollKey: string): number {
  if (!scrollKey) return 0;
  const session = loadNavSession();
  return session.scrollPositions[scrollKey] ?? 0;
}
