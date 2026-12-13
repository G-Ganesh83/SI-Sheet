import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import type {
  Problem,
  ProblemStatus,
  UserProblemState,
  ImportHistoryEntry,
  TopicStat,
  LabStat,
  ViewTab,
  FilterState,
} from "../types/tracker";
import { PROBLEMS } from "../data/problems";
import { TrackerContext } from "./TrackerContextBase";
import { normalizePlatform, normalizeTitle } from "../utils/problemNormalize";
import { useAuth } from "./useAuth";
import {
  loadUserProgress,
  saveStatus,
  saveRevision,
  saveNotesToDb,
  deleteAllUserProgress,
  invalidateCatalogCache,
  fetchLiveCatalogProblems,
  type DbProblem,
} from "../services/progressService";
import { ToastHost } from "../components/common/Toast";
import { emitToast } from "../utils/toastBus";
import { usePreferencesActions } from "./usePreferences";
import {
  applyProgressFieldUpdate,
  createKeyedWriteQueue,
  defaultUserProgress as sharedDefaultUserProgress,
  reconcileFieldMutationResult,
  type FieldSeqState,
  type ProgressField,
} from "../utils/progressState";
import {
  loadImportHistory,
  loadNavSession,
  loadPreferences,
  loadPublicCatalogCache,
  resolveTheme,
  saveImportHistory,
  saveNavSession,
  savePublicCatalogCache,
  saveRouteScrollPosition,
  getRouteScrollPosition,
} from "../utils/storage";
import {
  buildUrlForRoute,
  createInitialFilters,
  createScrollKey,
  getScrollKeyFromHistoryState,
  hasAuthCallbackParams,
  isAdminTab,
  parseRouteFromLocation,
} from "../utils/routing";

export type CatalogStatus = "loading" | "live" | "stale-cache" | "offline-fallback" | "error";

export interface TrackerContextValue {
  // Navigation & Routing
  activeTab: ViewTab;
  setActiveTab: (
    tab: ViewTab,
    options?: { replace?: boolean; contestStatus?: "all" | "live" }
  ) => void;
  notifyRouteReady: (tab: ViewTab) => void;
  selectedTopic: string;
  setSelectedTopic: (topic: string) => void;
  selectedLab: string;
  setSelectedLab: (lab: string) => void;

  // Selected Problem Drawer
  selectedProblemId: string | null;
  setSelectedProblemId: (id: string | null) => void;

  // Catalog & Live Revalidation
  problems: Problem[];
  isLoadingCatalog: boolean;
  catalogStatus: CatalogStatus;
  catalogError: string | null;
  retryCatalogFetch: () => Promise<void>;
  allTopics: string[];
  allLabDates: string[];
  allPlatforms: string[];
  getProgress: (problemId: string) => UserProblemState;

  // Loading & Error States for Progress
  isLoadingProgress: boolean;
  progressError: string | null;
  retryProgressFetch: () => Promise<void>;

  // Progress Mutations
  updateStatus: (problemId: string, status: ProblemStatus) => Promise<void> | void;
  toggleRevision: (problemId: string) => Promise<void> | void;
  saveNotes: (problemId: string, notes: string) => Promise<{ ok: boolean; error?: string }>;
  resetAllProgress: () => Promise<void> | void;
  exportData: () => void;
  importData: (jsonData: string) => boolean;
  exportDataset: () => void;
  importHistory: ImportHistoryEntry[];
  recordImportHistory: (entry: Omit<ImportHistoryEntry, "id" | "timestamp">) => void;
  showToast: (message: string, type?: "error" | "success" | "info") => void;
  refreshImportedProblems: () => Promise<number>;

  // Quick Guide / Onboarding Replay
  manualTourTrigger: number;
  triggerQuickGuide: () => void;

  // Computed Metrics
  totalProblems: number;
  completedCount: number;
  inProgressCount: number;
  notStartedCount: number;
  revisionCount: number;
  completionPercentage: number;

  // Filtered queries & sections
  inProgressProblems: Problem[];
  recentWorkedProblems: Problem[];
  revisionProblems: Problem[];
  topicStats: TopicStat[];
  labStats: LabStat[];

  // Global filters
  filters: FilterState;
  setFilters: React.Dispatch<React.SetStateAction<FilterState>>;
  resetFilters: () => void;
  selectTopicFilter: (topic: string) => void;
  selectLabFilter: (labDate: string) => void;
}

const defaultUserProgress: UserProblemState = sharedDefaultUserProgress;

const BASE_PROBLEM_BY_URL = new Map<string, Problem>();
const BASE_PROBLEM_BY_TITLE_PLATFORM = new Map<string, Problem>();
for (const p of PROBLEMS) {
  BASE_PROBLEM_BY_URL.set(p.url.trim().toLowerCase(), p);
  BASE_PROBLEM_BY_TITLE_PLATFORM.set(
    `${normalizeTitle(p.title)}\0${normalizePlatform(p.platform)}`,
    p
  );
}

function mapDbCatalogToProblems(catalogProblems: DbProblem[]): Problem[] {
  return catalogProblems.map((dbProblem) => {
    const urlKey = dbProblem.url.trim().toLowerCase();
    const dbPlatform = normalizePlatform(dbProblem.platform ?? "Unknown");
    const baseProb =
      BASE_PROBLEM_BY_URL.get(urlKey) ??
      BASE_PROBLEM_BY_TITLE_PLATFORM.get(`${normalizeTitle(dbProblem.title)}\0${dbPlatform}`);

    return {
      id: baseProb ? baseProb.id : dbProblem.id,
      title: dbProblem.title,
      url: dbProblem.url,
      platform: dbProblem.platform ?? "Unknown",
      topics:
        dbProblem.topics && dbProblem.topics.length > 0
          ? dbProblem.topics
          : baseProb?.topics ?? ["Imported"],
      labDates:
        dbProblem.labDates && dbProblem.labDates.length > 0
          ? dbProblem.labDates
          : [],
    };
  });
}

function normalizeProblemState(value: unknown): UserProblemState {
  const item = value && typeof value === "object" ? (value as Partial<UserProblemState>) : {};
  return {
    status:
      item.status === "completed" || item.status === "in-progress"
        ? item.status
        : "not-started",
    revision: item.revision === true,
    notes: typeof item.notes === "string" ? item.notes : "",
    updatedAt: typeof item.updatedAt === "string" ? item.updatedAt : undefined,
  };
}

function normalizeProgressMap(
  raw: Record<string, UserProblemState>
): Record<string, UserProblemState> {
  const normalized: Record<string, UserProblemState> = {};
  for (const [id, entry] of Object.entries(raw)) {
    normalized[id] = normalizeProblemState(entry);
  }
  return normalized;
}

function getActiveViewContainer(): Element | null {
  if (typeof document === "undefined") return null;
  return document.querySelector('.view-container:not([data-route-fallback="true"])');
}

function readCurrentScrollTop(): number {
  const container = getActiveViewContainer();
  return container ? container.scrollTop : 0;
}

function applyScrollTop(scrollTop: number): void {
  if (typeof document === "undefined") return;
  window.requestAnimationFrame(() => {
    const container = getActiveViewContainer();
    if (container) {
      container.scrollTop = scrollTop;
    }
  });
}

export const TrackerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, profile, isLoading: isAuthLoading, showAuthPrompt } = useAuth();
  const { setProblemSortPreference } = usePreferencesActions();

  useEffect(() => {
    if (import.meta.env.DEV) {
      void import("../data/validator").then(({ runDevDatasetValidation }) => {
        runDevDatasetValidation();
      });
    }
  }, []);

  // Progress state: strictly Supabase-backed in-memory state (never localStorage)
  const [progress, setProgress] = useState<Record<string, UserProblemState>>({});
  const [isLoadingProgress, setIsLoadingProgress] = useState<boolean>(false);
  const [progressError, setProgressError] = useState<string | null>(null);
  const activeUserIdRef = useRef<string | null>(null);

  const showToast = useCallback((message: string, type: "error" | "success" | "info" = "info") => {
    emitToast(message, type);
  }, []);

  // Quick Guide manual trigger counter
  const [manualTourTrigger, setManualTourTrigger] = useState<number>(0);
  const triggerQuickGuide = useCallback(() => {
    setManualTourTrigger((n) => n + 1);
  }, []);

  // Initial route & session navigation context
  const initialDefaultSort = useMemo(() => loadPreferences().problemSort, []);
  const initialRoute = useMemo(
    () => parseRouteFromLocation(initialDefaultSort),
    [initialDefaultSort]
  );
  const initialNavSession = useMemo(() => loadNavSession(), []);

  const [activeTab, setActiveTabState] = useState<ViewTab>(initialRoute.tab);
  const [routeReady, setRouteReady] = useState<{ tab: ViewTab; seq: number }>({
    tab: initialRoute.tab,
    seq: 0,
  });
  const notifyRouteReady = useCallback((tab: ViewTab) => {
    setRouteReady((prev) => ({ tab, seq: prev.seq + 1 }));
  }, []);
  const [filters, setFiltersState] = useState<FilterState>(initialRoute.filters);
  const [selectedTopic, setSelectedTopicState] = useState<string>(
    initialRoute.topicSelection ?? initialNavSession.selectedTopic ?? ""
  );
  const [selectedLab, setSelectedLabState] = useState<string>(
    initialRoute.labSelection ?? initialNavSession.selectedLab ?? ""
  );
  const [selectedProblemId, setSelectedProblemId] = useState<string | null>(null);

  const currentScrollKeyRef = useRef<string>(
    typeof window !== "undefined" ? getScrollKeyFromHistoryState(window.history.state) : "initial"
  );
  const initialSavedScroll = useMemo(
    () =>
      typeof window !== "undefined"
        ? getRouteScrollPosition(getScrollKeyFromHistoryState(window.history.state))
        : 0,
    []
  );
  const pendingScrollRestoreRef = useRef<number | null>(
    initialSavedScroll > 0 ? initialSavedScroll : null
  );
  const hasRestoredInitialScrollRef = useRef<boolean>(initialSavedScroll <= 0);
  const activeTabRef = useRef<ViewTab>(activeTab);
  const filtersRef = useRef<FilterState>(filters);
  const defaultSortRef = useRef<FilterState["sortBy"]>(initialDefaultSort);
  const selectedTopicRef = useRef<string>(selectedTopic);
  const selectedLabRef = useRef<string>(selectedLab);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);
  useEffect(() => {
    filtersRef.current = filters;
  }, [filters]);
  useEffect(() => {
    selectedTopicRef.current = selectedTopic;
  }, [selectedTopic]);
  useEffect(() => {
    selectedLabRef.current = selectedLab;
  }, [selectedLab]);

  // Catalog state: network-first with short-lived temporary cache fallback
  const initialCache = useMemo(() => loadPublicCatalogCache(), []);
  const [problems, setProblems] = useState<Problem[]>(() => initialCache?.problems ?? []);
  const [catalogStatus, setCatalogStatus] = useState<CatalogStatus>(() =>
    initialCache ? "stale-cache" : "loading"
  );
  const [isLoadingCatalog, setIsLoadingCatalog] = useState<boolean>(() => !initialCache);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const catalogRequestSeqRef = useRef<number>(0);
  const hasLiveCatalogRef = useRef<boolean>(false);

  const [importHistory, setImportHistory] = useState<ImportHistoryEntry[]>(() =>
    loadImportHistory()
  );

  // Save current scroll position on scroll (debounced) and before unloading
  useEffect(() => {
    if (typeof window === "undefined") return;
    // Tag initial history entry with scrollKey cleanly without adding a new history entry
    if (!window.history.state || !window.history.state.scrollKey) {
      const key = currentScrollKeyRef.current;
      window.history.replaceState(
        { ...(window.history.state ?? {}), siSheetNav: true, scrollKey: key },
        "",
        window.location.href
      );
    }

    const flushScroll = () => {
      if (!hasRestoredInitialScrollRef.current || pendingScrollRestoreRef.current !== null) {
        return;
      }
      saveRouteScrollPosition(currentScrollKeyRef.current, readCurrentScrollTop());
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushScroll();
      }
    };

    window.addEventListener("pagehide", flushScroll);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", flushScroll);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  // Track .view-container scroll position continuously (debounced) without overwriting pending restores
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (routeReady.tab !== activeTab) return;
    const container = getActiveViewContainer();
    if (!container) return;

    let timerId: number | null = null;
    const handleScroll = () => {
      if (!hasRestoredInitialScrollRef.current || pendingScrollRestoreRef.current !== null) {
        return;
      }
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
      timerId = window.setTimeout(() => {
        saveRouteScrollPosition(currentScrollKeyRef.current, container.scrollTop);
      }, 100);
    };

    container.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
      container.removeEventListener("scroll", handleScroll);
    };
  }, [activeTab, routeReady]);

  // Restore scroll position once catalog AND lazy route view content have rendered
  useEffect(() => {
    if (isLoadingCatalog) return;
    if (routeReady.tab !== activeTab) return;
    if (pendingScrollRestoreRef.current === null) {
      hasRestoredInitialScrollRef.current = true;
      return;
    }

    const target = pendingScrollRestoreRef.current;
    pendingScrollRestoreRef.current = null;
    applyScrollTop(target);
    const rafDone = window.requestAnimationFrame(() => {
      hasRestoredInitialScrollRef.current = true;
    });
    return () => window.cancelAnimationFrame(rafDone);
  }, [activeTab, routeReady, isLoadingCatalog, problems.length]);

  // Listen to browser Back / Forward (popstate)
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handlePopState = (event: PopStateEvent) => {
      // Save scroll of the view we are leaving if it had settled
      if (hasRestoredInitialScrollRef.current && pendingScrollRestoreRef.current === null) {
        saveRouteScrollPosition(currentScrollKeyRef.current, readCurrentScrollTop());
      }

      const nextScrollKey = getScrollKeyFromHistoryState(event.state);
      currentScrollKeyRef.current = nextScrollKey;
      pendingScrollRestoreRef.current = getRouteScrollPosition(nextScrollKey);
      hasRestoredInitialScrollRef.current = false;

      const nextRoute = parseRouteFromLocation(defaultSortRef.current);
      setActiveTabState(nextRoute.tab);
      setFiltersState(nextRoute.filters);

      if (nextRoute.topicSelection) {
        setSelectedTopicState(nextRoute.topicSelection);
      }
      if (nextRoute.labSelection) {
        setSelectedLabState(nextRoute.labSelection);
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Navigate to a tab using real Browser History entries
  const navigateTo = useCallback(
    (
      nextTab: ViewTab,
      options?: {
        replace?: boolean;
        nextFilters?: FilterState;
        topicSelection?: string | null;
        labSelection?: string | null;
        contestStatus?: "all" | "live" | null;
      }
    ) => {
      const nextFilters = options?.nextFilters ?? filtersRef.current;
      const nextTopic =
        options?.topicSelection !== undefined ? options.topicSelection : selectedTopicRef.current;
      const nextLab =
        options?.labSelection !== undefined ? options.labSelection : selectedLabRef.current;

      const targetUrl = buildUrlForRoute(nextTab, nextFilters, defaultSortRef.current, {
        topicSelection: nextTopic || null,
        labSelection: nextLab || null,
        contestStatus: options?.contestStatus ?? null,
      });

      const currentUrl = `${window.location.pathname}${window.location.search}`;
      const isSameTab = nextTab === activeTabRef.current;

      if (!options?.replace && isSameTab && targetUrl === currentUrl) {
        return;
      }

      // Persist scroll position for the outgoing history entry
      if (hasRestoredInitialScrollRef.current && pendingScrollRestoreRef.current === null) {
        saveRouteScrollPosition(currentScrollKeyRef.current, readCurrentScrollTop());
      }

      if (options?.replace) {
        window.history.replaceState(
          { siSheetNav: true, scrollKey: currentScrollKeyRef.current },
          "",
          targetUrl
        );
      } else {
        const nextScrollKey = createScrollKey();
        currentScrollKeyRef.current = nextScrollKey;
        pendingScrollRestoreRef.current = 0;
        hasRestoredInitialScrollRef.current = false;
        window.history.pushState({ siSheetNav: true, scrollKey: nextScrollKey }, "", targetUrl);
      }

      setActiveTabState(nextTab);
      if (options?.nextFilters) {
        setFiltersState(options.nextFilters);
      }
      if (options?.topicSelection !== undefined && options.topicSelection !== null) {
        setSelectedTopicState(options.topicSelection);
      }
      if (options?.labSelection !== undefined && options.labSelection !== null) {
        setSelectedLabState(options.labSelection);
      }
    },
    []
  );

  const setActiveTab = useCallback(
    (tab: ViewTab, options?: { replace?: boolean; contestStatus?: "all" | "live" }) => {
      navigateTo(tab, {
        replace: options?.replace,
        contestStatus: options?.contestStatus,
      });
    },
    [navigateTo]
  );

  // Sync Problems filters to URL via replaceState (never creates keystroke history entries)
  const syncUrlTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (hasAuthCallbackParams()) return;
    if (activeTab !== "problems") return;

    const targetUrl = buildUrlForRoute("problems", filters, defaultSortRef.current);
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (targetUrl === currentUrl) return;

    if (syncUrlTimerRef.current !== null) {
      window.clearTimeout(syncUrlTimerRef.current);
    }

    syncUrlTimerRef.current = window.setTimeout(() => {
      if (hasAuthCallbackParams()) return;
      window.history.replaceState(
        { siSheetNav: true, scrollKey: currentScrollKeyRef.current },
        "",
        targetUrl
      );
    }, filters.search ? 200 : 0);

    return () => {
      if (syncUrlTimerRef.current !== null) {
        window.clearTimeout(syncUrlTimerRef.current);
      }
    };
  }, [activeTab, filters]);

  // Persist selected sort preference when changed in Problems view and reset scroll on filter change
  const pendingFilterScrollResetRef = useRef(false);
  const setFilters: React.Dispatch<React.SetStateAction<FilterState>> = useCallback((updater) => {
    pendingFilterScrollResetRef.current = true;
    setFiltersState(updater);
  }, []);

  useEffect(() => {
    if (filters.sortBy !== defaultSortRef.current) {
      defaultSortRef.current = filters.sortBy;
      setProblemSortPreference(filters.sortBy);
    }
    if (pendingFilterScrollResetRef.current) {
      pendingFilterScrollResetRef.current = false;
      if (activeTabRef.current === "problems") {
        saveRouteScrollPosition(currentScrollKeyRef.current, 0);
        applyScrollTop(0);
      }
    }
  }, [filters, setProblemSortPreference]);

  const setSelectedTopic = useCallback((topic: string) => {
    setSelectedTopicState(topic);
    const session = loadNavSession();
    session.selectedTopic = topic;
    saveNavSession(session);

    if (activeTabRef.current === "topics" && !hasAuthCallbackParams()) {
      const nextUrl = buildUrlForRoute("topics", filtersRef.current, defaultSortRef.current, {
        topicSelection: topic || null,
      });
      window.history.replaceState(
        { siSheetNav: true, scrollKey: currentScrollKeyRef.current },
        "",
        nextUrl
      );
    }
  }, []);

  const setSelectedLab = useCallback((lab: string) => {
    setSelectedLabState(lab);
    const session = loadNavSession();
    session.selectedLab = lab;
    saveNavSession(session);

    if (activeTabRef.current === "labs" && !hasAuthCallbackParams()) {
      const nextUrl = buildUrlForRoute("labs", filtersRef.current, defaultSortRef.current, {
        labSelection: lab || null,
      });
      window.history.replaceState(
        { siSheetNav: true, scrollKey: currentScrollKeyRef.current },
        "",
        nextUrl
      );
    }
  }, []);

  // Protect admin routes once auth loading settles (replaceState so Back isn't trapped)
  const isAdmin = profile?.role === "admin";
  useEffect(() => {
    if (isAuthLoading) return;
    if (!isAdmin && isAdminTab(activeTab)) {
      navigateTo("dashboard", { replace: true });
    }
  }, [isAuthLoading, isAdmin, activeTab, navigateTo]);

  // Derived catalog lists
  const allLabDates = useMemo(() => {
    const dates = Array.from(new Set(problems.flatMap((problem) => problem.labDates)));
    return dates.sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
  }, [problems]);

  const allTopics = useMemo(
    () => Array.from(new Set(problems.flatMap((problem) => problem.topics))).sort(),
    [problems]
  );

  const allPlatforms = useMemo(
    () => Array.from(new Set(problems.map((problem) => problem.platform))).sort(),
    [problems]
  );

  // Keep selectedTopic / selectedLab valid once catalog loads
  useEffect(() => {
    if (allTopics.length > 0 && (!selectedTopic || !allTopics.includes(selectedTopic))) {
      setSelectedTopicState(allTopics[0]);
    }
  }, [allTopics, selectedTopic]);

  useEffect(() => {
    if (allLabDates.length > 0 && (!selectedLab || !allLabDates.includes(selectedLab))) {
      setSelectedLabState(allLabDates[0]);
    }
  }, [allLabDates, selectedLab]);

  // Network-first catalog fetch with stale-response protection
  const fetchAndSyncCatalog = useCallback(async (forceRefresh = true): Promise<number> => {
    const seq = ++catalogRequestSeqRef.current;
    if (!hasLiveCatalogRef.current && problems.length === 0) {
      setIsLoadingCatalog(true);
    }

    if (forceRefresh) {
      invalidateCatalogCache();
    }

    const { problems: dbProblems, error } = await fetchLiveCatalogProblems(forceRefresh);

    // Ignore out-of-order responses
    if (seq !== catalogRequestSeqRef.current) {
      return 0;
    }

    if (!error && dbProblems.length > 0) {
      const mapped = mapDbCatalogToProblems(dbProblems);
      hasLiveCatalogRef.current = true;
      setProblems(mapped);
      setCatalogStatus("live");
      setCatalogError(null);
      setIsLoadingCatalog(false);
      savePublicCatalogCache(mapped);
      return mapped.length;
    }

    // Network failed or returned empty
    setIsLoadingCatalog(false);
    if (hasLiveCatalogRef.current) {
      setCatalogStatus("stale-cache");
      setCatalogError("Unable to refresh live catalog. Showing previously loaded data.");
      return 0;
    }

    const cached = loadPublicCatalogCache();
    if (cached && cached.problems.length > 0) {
      setProblems(cached.problems);
      setCatalogStatus("stale-cache");
      setCatalogError("Showing cached catalog because the live server could not be reached.");
      return 0;
    }

    // Last-resort temporary fallback if offline with no cache
    setProblems(PROBLEMS);
    setCatalogStatus(error ? "offline-fallback" : "error");
    setCatalogError("Unable to load live catalog from Supabase. Showing bundled fallback.");
    return 0;
  }, [problems.length]);

  const refreshImportedProblems = useCallback(async (): Promise<number> => {
    return fetchAndSyncCatalog(true);
  }, [fetchAndSyncCatalog]);

  const retryCatalogFetch = useCallback(async (): Promise<void> => {
    setCatalogError(null);
    if (problems.length === 0) {
      setIsLoadingCatalog(true);
    }
    await fetchAndSyncCatalog(true);
  }, [fetchAndSyncCatalog, problems.length]);

  // Fetch live public catalog on mount for both logged-out and logged-in visitors
  useEffect(() => {
    let isMounted = true;
    queueMicrotask(() => {
      if (isMounted) {
        void fetchAndSyncCatalog(true);
      }
    });
    return () => {
      isMounted = false;
    };
    // Run once on mount; manual refreshes call fetchAndSyncCatalog explicitly
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auth & Progress synchronization (strictly user-scoped, zero localStorage progress)
  const fetchProgressForUser = useCallback(
    async (userId: string) => {
      setIsLoadingProgress(true);
      setProgressError(null);

      try {
        const { data, error } = await loadUserProgress(userId);
        if (activeUserIdRef.current !== userId) return;

        if (error) {
          console.error("[TrackerContext] Error loading user progress from Supabase:", error);
          setProgressError("Could not load your progress from Supabase.");
          showToast("Failed to load your personal progress from Supabase.", "error");
        } else {
          const normalizedAll = normalizeProgressMap(data);
          progressRef.current = normalizedAll;
          fieldMutationSeqRef.current.clear();
          setProgress(normalizedAll);
        }
      } catch (err) {
        if (activeUserIdRef.current !== userId) return;
        console.error("[TrackerContext] Unexpected exception loading progress:", err);
        setProgressError("Failed to connect to progress service.");
      } finally {
        if (activeUserIdRef.current === userId) {
          setIsLoadingProgress(false);
        }
      }
    },
    [showToast]
  );

  const retryProgressFetch = useCallback(async () => {
    if (!user) return;
    await fetchProgressForUser(user.id);
  }, [user, fetchProgressForUser]);

  useEffect(() => {
    let isSubscribed = true;

    if (!user) {
      activeUserIdRef.current = null;
      queueMicrotask(() => {
        if (isSubscribed) {
          progressRef.current = {};
          fieldMutationSeqRef.current.clear();
          setProgress((prev) => (Object.keys(prev).length === 0 ? prev : {}));
          setIsLoadingProgress(false);
          setProgressError(null);
        }
      });
      return () => {
        isSubscribed = false;
      };
    }

    if (activeUserIdRef.current !== user.id) {
      activeUserIdRef.current = user.id;
      queueMicrotask(() => {
        if (isSubscribed) {
          progressRef.current = {};
          fieldMutationSeqRef.current.clear();
          setProgress({});
        }
      });
    }

    queueMicrotask(() => {
      if (isSubscribed && activeUserIdRef.current === user.id) {
        void fetchProgressForUser(user.id);
      }
    });

    return () => {
      isSubscribed = false;
    };
  }, [user, fetchProgressForUser]);

  const problemsRef = useRef(problems);
  const progressRef = useRef(progress);
  const fieldMutationSeqRef = useRef<Map<string, FieldSeqState>>(new Map());
  const problemWriteQueueRef = useRef(createKeyedWriteQueue());
  const resetEpochRef = useRef(0);
  useEffect(() => {
    problemsRef.current = problems;
  }, [problems]);
  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  const nextFieldSeq = useCallback((problemId: string, field: ProgressField): number => {
    const current = fieldMutationSeqRef.current.get(problemId) ?? {
      status: 0,
      revision: 0,
      notes: 0,
    };
    const next = current[field] + 1;
    fieldMutationSeqRef.current.set(problemId, { ...current, [field]: next });
    return next;
  }, []);

  const isLatestFieldSeq = useCallback((problemId: string, field: ProgressField, seq: number): boolean => {
    const current = fieldMutationSeqRef.current.get(problemId);
    return current ? current[field] === seq : true;
  }, []);

  const commitProgressEntry = useCallback((problemId: string, nextEntry: UserProblemState) => {
    const updatedMap = {
      ...progressRef.current,
      [problemId]: nextEntry,
    };
    progressRef.current = updatedMap;
    setProgress((prev) => ({
      ...prev,
      [problemId]: nextEntry,
    }));
  }, []);

  const getProgress = useCallback(
    (problemId: string): UserProblemState => progress[problemId] ?? defaultUserProgress,
    [progress]
  );

  const updateStatus = useCallback(
    async (problemId: string, status: ProblemStatus) => {
      if (!user) {
        showAuthPrompt();
        return;
      }

      const problem = problemsRef.current.find((p) => p.id === problemId);
      const prevProgress = progressRef.current[problemId] ?? defaultUserProgress;
      const prevStatus = prevProgress.status;
      const seq = nextFieldSeq(problemId, "status");

      const optimisticState = applyProgressFieldUpdate(
        prevProgress,
        "status",
        status,
        new Date().toISOString()
      );
      commitProgressEntry(problemId, optimisticState);

      const startResetEpoch = resetEpochRef.current;
      await problemWriteQueueRef.current.enqueue(problemId, async () => {
        if (activeUserIdRef.current !== user.id || resetEpochRef.current !== startResetEpoch) return;

        const latestBase = progressRef.current[problemId] ?? prevProgress;
        const { data, error } = await saveStatus(
          user.id,
          problemId,
          status,
          latestBase,
          problem?.url,
          problem?.title
        );

        if (activeUserIdRef.current !== user.id || resetEpochRef.current !== startResetEpoch) return;

        const reconciled = reconcileFieldMutationResult({
          current: progressRef.current[problemId],
          field: "status",
          previousValue: prevStatus,
          serverData: data ? normalizeProblemState(data) : null,
          hadError: Boolean(error),
          isLatestForField: isLatestFieldSeq(problemId, "status", seq),
        });

        if (error) {
          console.error(`[TrackerContext] Failed to save status for ${problemId}:`, error);
          if (reconciled) commitProgressEntry(problemId, reconciled);
          showToast("Failed to update status on server. Please try again.", "error");
        } else if (reconciled) {
          commitProgressEntry(problemId, reconciled);
        }
      });
    },
    [user, showAuthPrompt, showToast, nextFieldSeq, isLatestFieldSeq, commitProgressEntry]
  );

  const toggleRevision = useCallback(
    async (problemId: string) => {
      if (!user) {
        showAuthPrompt();
        return;
      }

      const problem = problemsRef.current.find((p) => p.id === problemId);
      const prevProgress = progressRef.current[problemId] ?? defaultUserProgress;
      const prevRevision = prevProgress.revision;
      const nextRevision = !prevRevision;
      const seq = nextFieldSeq(problemId, "revision");

      const optimisticState = applyProgressFieldUpdate(
        prevProgress,
        "revision",
        nextRevision,
        new Date().toISOString()
      );
      commitProgressEntry(problemId, optimisticState);

      const startResetEpoch = resetEpochRef.current;
      await problemWriteQueueRef.current.enqueue(problemId, async () => {
        if (activeUserIdRef.current !== user.id || resetEpochRef.current !== startResetEpoch) return;

        const latestBase = progressRef.current[problemId] ?? prevProgress;
        const { data, error } = await saveRevision(
          user.id,
          problemId,
          nextRevision,
          latestBase,
          problem?.url,
          problem?.title
        );

        if (activeUserIdRef.current !== user.id || resetEpochRef.current !== startResetEpoch) return;

        const reconciled = reconcileFieldMutationResult({
          current: progressRef.current[problemId],
          field: "revision",
          previousValue: prevRevision,
          serverData: data ? normalizeProblemState(data) : null,
          hadError: Boolean(error),
          isLatestForField: isLatestFieldSeq(problemId, "revision", seq),
        });

        if (error) {
          console.error(`[TrackerContext] Failed to save revision for ${problemId}:`, error);
          if (reconciled) commitProgressEntry(problemId, reconciled);
          showToast("Failed to update revision status. Please try again.", "error");
        } else if (reconciled) {
          commitProgressEntry(problemId, reconciled);
        }
      });
    },
    [user, showAuthPrompt, showToast, nextFieldSeq, isLatestFieldSeq, commitProgressEntry]
  );

  const saveNotes = useCallback(
    async (problemId: string, notes: string): Promise<{ ok: boolean; error?: string }> => {
      if (!user) {
        showAuthPrompt();
        return { ok: false, error: "Sign in required to save personal notes." };
      }

      const problem = problemsRef.current.find((p) => p.id === problemId);
      const prevProgress = progressRef.current[problemId] ?? defaultUserProgress;
      const prevNotes = prevProgress.notes;
      const seq = nextFieldSeq(problemId, "notes");

      const optimisticState = applyProgressFieldUpdate(
        prevProgress,
        "notes",
        notes,
        new Date().toISOString()
      );
      commitProgressEntry(problemId, optimisticState);

      const startResetEpoch = resetEpochRef.current;
      return problemWriteQueueRef.current.enqueue(problemId, async () => {
        if (activeUserIdRef.current !== user.id || resetEpochRef.current !== startResetEpoch) {
          return { ok: false, error: "Notes save was cancelled." };
        }

        const latestBase = progressRef.current[problemId] ?? prevProgress;
        const { data, error } = await saveNotesToDb(
          user.id,
          problemId,
          notes,
          latestBase,
          problem?.url,
          problem?.title
        );

        if (activeUserIdRef.current !== user.id || resetEpochRef.current !== startResetEpoch) {
          return { ok: false, error: "Notes save was cancelled." };
        }

        const reconciled = reconcileFieldMutationResult({
          current: progressRef.current[problemId],
          field: "notes",
          previousValue: prevNotes,
          serverData: data ? normalizeProblemState(data) : null,
          hadError: Boolean(error),
          isLatestForField: isLatestFieldSeq(problemId, "notes", seq),
        });

        if (error) {
          console.error(`[TrackerContext] Failed to save notes for ${problemId}:`, error);
          if (reconciled) commitProgressEntry(problemId, reconciled);
          showToast("Failed to save personal notes to server.", "error");
          return {
            ok: false,
            error: error.message || "Failed to save personal notes to server.",
          };
        }

        if (reconciled) commitProgressEntry(problemId, reconciled);
        showToast("Notes saved.", "success");
        return { ok: true };
      });
    },
    [user, showAuthPrompt, showToast, nextFieldSeq, isLatestFieldSeq, commitProgressEntry]
  );

  const resetAllProgress = useCallback(async () => {
    if (!user) {
      showAuthPrompt();
      return;
    }

    if (!window.confirm("Are you sure you want to reset all problem progress and notes? This cannot be undone.")) {
      return;
    }

    const previousProgress = progressRef.current;
    resetEpochRef.current += 1;
    problemWriteQueueRef.current.clear();
    progressRef.current = {};
    fieldMutationSeqRef.current.clear();
    setProgress({});

    const { error } = await deleteAllUserProgress(user.id);
    if (error) {
      console.error("[TrackerContext] Failed to reset progress in Supabase:", error);
      progressRef.current = previousProgress;
      setProgress(previousProgress);
      showToast("Failed to reset progress. Please try again.", "error");
    } else {
      showToast("All personal progress has been reset.", "info");
    }
  }, [user, showAuthPrompt, showToast]);

  const exportData = useCallback(() => {
    const dataStr =
      "data:text/json;charset=utf-8," +
      encodeURIComponent(
        JSON.stringify(
          {
            version: 1,
            progress: progressRef.current,
            theme: resolveTheme(loadPreferences().theme),
          },
          null,
          2
        )
      );
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `dsa-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  }, []);

  const importData = useCallback((): boolean => {
    console.warn("[TrackerContext] importData is disabled. Supabase user_progress is the authoritative store.");
    return false;
  }, []);

  const exportDataset = useCallback(() => {
    const dataStr =
      "data:text/json;charset=utf-8," +
      encodeURIComponent(JSON.stringify({ schemaVersion: 1, problems: problemsRef.current }, null, 2));
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `dsa-tracker-dataset-${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  }, []);

  const recordImportHistory = useCallback((entry: Omit<ImportHistoryEntry, "id" | "timestamp">) => {
    const newEntry: ImportHistoryEntry = {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      timestamp: new Date().toISOString(),
    };
    setImportHistory((prev) => {
      const next = [newEntry, ...prev].slice(0, 10);
      saveImportHistory(next);
      return next;
    });
  }, []);

  const resetFilters = useCallback(() => {
    setFiltersState(createInitialFilters(defaultSortRef.current));
  }, []);

  const selectTopicFilter = useCallback(
    (topic: string) => {
      const nextFilters: FilterState = {
        ...filtersRef.current,
        topic,
      };
      navigateTo("problems", { nextFilters });
    },
    [navigateTo]
  );

  const selectLabFilter = useCallback(
    (labDate: string) => {
      const nextFilters: FilterState = {
        ...filtersRef.current,
        labDate,
      };
      navigateTo("problems", { nextFilters });
    },
    [navigateTo]
  );

  // Computed metrics
  const {
    totalProblems,
    completedCount,
    inProgressCount,
    notStartedCount,
    revisionCount,
    completionPercentage,
    inProgressProblems,
    recentWorkedProblems,
    revisionProblems,
  } = useMemo(() => {
    const total = problems.length;
    let completed = 0;
    let inProgress = 0;
    let notStarted = 0;
    let revision = 0;

    const inProgressList: Problem[] = [];
    const revisionList: Problem[] = [];
    const updatedWithTime: { problem: Problem; updatedAt: string }[] = [];

    for (const p of problems) {
      const state = normalizeProblemState(progress[p.id]);
      if (state.status === "completed") {
        completed++;
      } else if (state.status === "in-progress") {
        inProgress++;
        inProgressList.push(p);
      } else {
        notStarted++;
      }

      if (state.revision) {
        revision++;
        revisionList.push(p);
      }

      if (state.updatedAt) {
        updatedWithTime.push({ problem: p, updatedAt: state.updatedAt });
      }
    }

    updatedWithTime.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    const recentWorked = updatedWithTime.map((item) => item.problem).slice(0, 5);
    const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;

    return {
      totalProblems: total,
      completedCount: completed,
      inProgressCount: inProgress,
      notStartedCount: notStarted,
      revisionCount: revision,
      completionPercentage: percentage,
      inProgressProblems: inProgressList,
      recentWorkedProblems: recentWorked,
      revisionProblems: revisionList,
    };
  }, [problems, progress]);

  const { topicStats, labStats } = useMemo(() => {
    const topicMap = new Map<string, TopicStat>();
    for (const topic of allTopics) {
      topicMap.set(topic, {
        topic,
        total: 0,
        completed: 0,
        inProgress: 0,
        notStarted: 0,
        revision: 0,
      });
    }

    const labMap = new Map<string, LabStat>();
    for (const date of allLabDates) {
      labMap.set(date, {
        date,
        total: 0,
        completed: 0,
        inProgress: 0,
        notStarted: 0,
        problems: [],
      });
    }

    for (const p of problems) {
      const state = progress[p.id] ?? defaultUserProgress;
      const isCompleted = state.status === "completed";
      const isInProgress = state.status === "in-progress";
      const isNotStarted = !isCompleted && !isInProgress;

      for (const topic of p.topics) {
        const stat = topicMap.get(topic);
        if (!stat) continue;
        stat.total += 1;
        if (isCompleted) stat.completed += 1;
        else if (isInProgress) stat.inProgress += 1;
        else stat.notStarted += 1;
        if (state.revision) stat.revision += 1;
      }

      for (const date of p.labDates) {
        const stat = labMap.get(date);
        if (!stat) continue;
        stat.total += 1;
        if (isCompleted) stat.completed += 1;
        else if (isInProgress) stat.inProgress += 1;
        else if (isNotStarted) stat.notStarted += 1;
        stat.problems.push(p);
      }
    }

    const computedTopics = Array.from(topicMap.values()).sort(
      (a, b) => b.total - a.total || a.topic.localeCompare(b.topic)
    );
    const computedLabs = allLabDates.map((date) => labMap.get(date)!);
    return { topicStats: computedTopics, labStats: computedLabs };
  }, [allTopics, allLabDates, problems, progress]);

  const value = useMemo<TrackerContextValue>(
    () => ({
      activeTab,
      setActiveTab,
      notifyRouteReady,
      selectedTopic,
      setSelectedTopic,
      selectedLab,
      setSelectedLab,
      selectedProblemId,
      setSelectedProblemId,
      problems,
      isLoadingCatalog,
      catalogStatus,
      catalogError,
      retryCatalogFetch,
      allTopics,
      allLabDates,
      allPlatforms,
      getProgress,
      isLoadingProgress,
      progressError,
      retryProgressFetch,
      updateStatus,
      toggleRevision,
      saveNotes,
      resetAllProgress,
      exportData,
      importData,
      exportDataset,
      importHistory,
      recordImportHistory,
      showToast,
      refreshImportedProblems,
      manualTourTrigger,
      triggerQuickGuide,
      totalProblems,
      completedCount,
      inProgressCount,
      notStartedCount,
      revisionCount,
      completionPercentage,
      inProgressProblems,
      recentWorkedProblems,
      revisionProblems,
      topicStats,
      labStats,
      filters,
      setFilters,
      resetFilters,
      selectTopicFilter,
      selectLabFilter,
    }),
    [
      activeTab,
      setActiveTab,
      notifyRouteReady,
      selectedTopic,
      setSelectedTopic,
      selectedLab,
      setSelectedLab,
      selectedProblemId,
      problems,
      isLoadingCatalog,
      catalogStatus,
      catalogError,
      retryCatalogFetch,
      allTopics,
      allLabDates,
      allPlatforms,
      getProgress,
      isLoadingProgress,
      progressError,
      retryProgressFetch,
      updateStatus,
      toggleRevision,
      saveNotes,
      resetAllProgress,
      exportData,
      importData,
      exportDataset,
      importHistory,
      recordImportHistory,
      showToast,
      refreshImportedProblems,
      manualTourTrigger,
      triggerQuickGuide,
      totalProblems,
      completedCount,
      inProgressCount,
      notStartedCount,
      revisionCount,
      completionPercentage,
      inProgressProblems,
      recentWorkedProblems,
      revisionProblems,
      topicStats,
      labStats,
      filters,
      setFilters,
      resetFilters,
      selectTopicFilter,
      selectLabFilter,
    ]
  );

  return (
    <TrackerContext.Provider value={value}>
      {children}
      <ToastHost />
    </TrackerContext.Provider>
  );
};
