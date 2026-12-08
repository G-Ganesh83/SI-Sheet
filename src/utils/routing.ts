import type { FilterState, ProblemStatus, ViewTab } from "../types/tracker";

export interface RouteState {
  tab: ViewTab;
  filters: FilterState;
  topicSelection: string | null;
  labSelection: string | null;
  contestStatus: "all" | "live";
}

export interface NavHistoryState {
  siSheetNav: true;
  scrollKey: string;
}

export const ADMIN_TABS: readonly ViewTab[] = ["import", "users", "footer-clicks"];

const TAB_TO_PATH: Record<ViewTab, string> = {
  dashboard: "/",
  problems: "/problems",
  topics: "/topics",
  labs: "/labs",
  revision: "/revision",
  contests: "/contests",
  import: "/admin/import",
  users: "/admin/users",
  "footer-clicks": "/admin/footer-clicks",
};

const PATH_TO_TAB: Record<string, ViewTab> = {
  "/": "dashboard",
  "/dashboard": "dashboard",
  "/problems": "problems",
  "/topics": "topics",
  "/labs": "labs",
  "/revision": "revision",
  "/contests": "contests",
  "/admin/import": "import",
  "/admin/users": "users",
  "/admin/footer-clicks": "footer-clicks",
};

const VALID_STATUSES: ReadonlySet<string> = new Set([
  "all",
  "not-started",
  "in-progress",
  "completed",
]);

const VALID_REVISIONS: ReadonlySet<string> = new Set([
  "all",
  "needs-revision",
  "no-revision",
]);

const VALID_SORTS: ReadonlySet<string> = new Set([
  "name-asc",
  "name-desc",
  "date-asc",
  "date-desc",
  "status",
  "topic",
  "platform",
]);

export function createInitialFilters(defaultSort: FilterState["sortBy"] = "date-asc"): FilterState {
  return {
    search: "",
    status: "all",
    revision: "all",
    topic: "all",
    labDate: "all",
    platform: "all",
    sortBy: defaultSort,
  };
}

export function getPathForTab(tab: ViewTab): string {
  return TAB_TO_PATH[tab] ?? "/";
}

export function getTabForPath(pathname: string): ViewTab {
  const normalized = pathname.replace(/\/+$/, "").toLowerCase() || "/";
  return PATH_TO_TAB[normalized] ?? "dashboard";
}

export function isAdminTab(tab: ViewTab): boolean {
  return ADMIN_TABS.includes(tab);
}

/**
 * Detect Supabase OAuth / PKCE callback parameters in the URL so we never
 * overwrite or strip them before Supabase Auth consumes them.
 */
export function hasAuthCallbackParams(search = window.location.search, hash = window.location.hash): boolean {
  const params = new URLSearchParams(search);
  if (params.has("code") || params.has("error") || params.has("error_description")) {
    return true;
  }
  if (hash && (hash.includes("access_token=") || hash.includes("refresh_token=") || hash.includes("error="))) {
    return true;
  }
  return false;
}

export function parseRouteFromLocation(
  defaultSort: FilterState["sortBy"] = "date-asc",
  pathname = window.location.pathname,
  search = window.location.search
): RouteState {
  const tab = getTabForPath(pathname);
  const params = new URLSearchParams(search);
  const filters = createInitialFilters(defaultSort);

  if (tab === "problems") {
    const q = params.get("q");
    if (q) filters.search = q;

    const status = params.get("status");
    if (status && VALID_STATUSES.has(status)) {
      filters.status = status as "all" | ProblemStatus;
    }

    const revision = params.get("revision");
    if (revision && VALID_REVISIONS.has(revision)) {
      filters.revision = revision as FilterState["revision"];
    }

    const topic = params.get("topic");
    if (topic) filters.topic = topic;

    const lab = params.get("lab");
    if (lab) filters.labDate = lab;

    const platform = params.get("platform");
    if (platform) filters.platform = platform;

    const sort = params.get("sort");
    if (sort && VALID_SORTS.has(sort)) {
      filters.sortBy = sort as FilterState["sortBy"];
    }
  }

  const topicSelection = tab === "topics" ? params.get("topic") : null;
  const labSelection = tab === "labs" ? params.get("lab") : null;
  const contestStatus =
    tab === "contests" && params.get("status") === "live" ? "live" : "all";

  return {
    tab,
    filters,
    topicSelection,
    labSelection,
    contestStatus,
  };
}

export function buildUrlForRoute(
  tab: ViewTab,
  filters: FilterState,
  defaultSort: FilterState["sortBy"],
  options?: {
    topicSelection?: string | null;
    labSelection?: string | null;
    contestStatus?: "all" | "live" | null;
  }
): string {
  const path = getPathForTab(tab);
  const params = new URLSearchParams();

  if (tab === "problems") {
    if (filters.search.trim()) params.set("q", filters.search);
    if (filters.status !== "all") params.set("status", filters.status);
    if (filters.revision !== "all") params.set("revision", filters.revision);
    if (filters.topic !== "all") params.set("topic", filters.topic);
    if (filters.labDate !== "all") params.set("lab", filters.labDate);
    if (filters.platform !== "all") params.set("platform", filters.platform);
    if (filters.sortBy !== defaultSort) params.set("sort", filters.sortBy);
  } else if (tab === "topics" && options?.topicSelection) {
    params.set("topic", options.topicSelection);
  } else if (tab === "labs" && options?.labSelection) {
    params.set("lab", options.labSelection);
  } else if (tab === "contests" && options?.contestStatus === "live") {
    params.set("status", "live");
  }

  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}

export function createScrollKey(): string {
  return `nav-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function getScrollKeyFromHistoryState(state: unknown): string {
  if (state && typeof state === "object" && "scrollKey" in state && typeof (state as NavHistoryState).scrollKey === "string") {
    return (state as NavHistoryState).scrollKey;
  }
  return "initial";
}
