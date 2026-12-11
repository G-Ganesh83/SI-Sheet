export type DashboardWidgetId = "practice" | "revision" | "contests" | "topics";

export type ContestColumnSide = "left" | "right";

export const DEFAULT_SPLIT_RATIO = 0.62;
export const MIN_SPLIT_RATIO = 0.34;
export const MAX_SPLIT_RATIO = 0.68;
export const MIN_FULL_WIDTH_PCT = 55;
export const MAX_FULL_WIDTH_PCT = 100;

export interface DashboardLayoutConfig {
  version: 3;
  topFullWidth: DashboardWidgetId[];
  secondaryColumn: DashboardWidgetId[];
  bottomFullWidth: DashboardWidgetId[];
  contestsSide: ContestColumnSide;
  contestsFullWidth: boolean;
  splitRatio: number;
  fullWidthPct: Partial<Record<DashboardWidgetId, number>>;
}

export const ALL_DASHBOARD_WIDGETS: readonly DashboardWidgetId[] = [
  "practice",
  "revision",
  "contests",
  "topics",
] as const;

export const DASHBOARD_WIDGET_LABELS: Record<DashboardWidgetId, string> = {
  practice: "Continue Practicing",
  revision: "Revision Queue",
  contests: "This Week's Contests",
  topics: "Topics Overview",
};

export const DEFAULT_DASHBOARD_LAYOUT: DashboardLayoutConfig = {
  version: 3,
  topFullWidth: [],
  secondaryColumn: ["practice", "revision"],
  bottomFullWidth: ["topics"],
  contestsSide: "right",
  contestsFullWidth: false,
  splitRatio: DEFAULT_SPLIT_RATIO,
  fullWidthPct: {},
};

const VALID_WIDGET_SET: ReadonlySet<string> = new Set(ALL_DASHBOARD_WIDGETS);

function isWidgetId(val: unknown): val is DashboardWidgetId {
  return typeof val === "string" && VALID_WIDGET_SET.has(val);
}

function clampSplitRatio(val: unknown): number {
  if (typeof val !== "number" || !Number.isFinite(val)) return DEFAULT_SPLIT_RATIO;
  const clamped = Math.max(MIN_SPLIT_RATIO, Math.min(MAX_SPLIT_RATIO, val));
  return Math.round(clamped * 1000) / 1000;
}

function normalizeFullWidthPct(raw: unknown): Partial<Record<DashboardWidgetId, number>> {
  if (!raw || typeof raw !== "object") return {};
  const out: Partial<Record<DashboardWidgetId, number>> = {};
  for (const id of ALL_DASHBOARD_WIDGETS) {
    const val = (raw as Record<string, unknown>)[id];
    if (typeof val === "number" && Number.isFinite(val)) {
      const clamped = Math.round(Math.max(MIN_FULL_WIDTH_PCT, Math.min(MAX_FULL_WIDTH_PCT, val)));
      if (clamped < MAX_FULL_WIDTH_PCT) {
        out[id] = clamped;
      }
    }
  }
  return out;
}

/**
 * Validates and normalizes any persisted dashboard layout object.
 * Rejects unknown/duplicate widget IDs, fills missing widgets using defaults,
 * and migrates legacy v1 string preferences ("practice-first" | "contests-first") and v2 layouts.
 */
export function normalizeDashboardLayout(raw: unknown): DashboardLayoutConfig {
  if (raw === "contests-first") {
    return {
      ...DEFAULT_DASHBOARD_LAYOUT,
      topFullWidth: [...DEFAULT_DASHBOARD_LAYOUT.topFullWidth],
      secondaryColumn: [...DEFAULT_DASHBOARD_LAYOUT.secondaryColumn],
      bottomFullWidth: [...DEFAULT_DASHBOARD_LAYOUT.bottomFullWidth],
      contestsSide: "left",
      fullWidthPct: {},
    };
  }
  if (raw === "practice-first" || !raw || typeof raw !== "object") {
    return {
      ...DEFAULT_DASHBOARD_LAYOUT,
      topFullWidth: [...DEFAULT_DASHBOARD_LAYOUT.topFullWidth],
      secondaryColumn: [...DEFAULT_DASHBOARD_LAYOUT.secondaryColumn],
      bottomFullWidth: [...DEFAULT_DASHBOARD_LAYOUT.bottomFullWidth],
      fullWidthPct: {},
    };
  }

  const candidate = raw as Omit<Partial<DashboardLayoutConfig>, "version"> & { version?: number };
  if (candidate.version !== 2 && candidate.version !== 3) {
    return normalizeDashboardLayout(null);
  }

  const seen = new Set<DashboardWidgetId>();
  const takeUnique = (list: unknown, allowContests: boolean): DashboardWidgetId[] => {
    if (!Array.isArray(list)) return [];
    const result: DashboardWidgetId[] = [];
    for (const item of list) {
      if (!isWidgetId(item) || seen.has(item)) continue;
      if (item === "contests" && !allowContests) continue;
      seen.add(item);
      result.push(item);
    }
    return result;
  };

  const contestsFullWidth =
    candidate.version === 3 ? Boolean(candidate.contestsFullWidth) : false;
  const topFullWidth = takeUnique(candidate.topFullWidth, contestsFullWidth);
  const secondaryColumn = takeUnique(candidate.secondaryColumn, false);
  const bottomFullWidth = takeUnique(candidate.bottomFullWidth, contestsFullWidth);

  if (contestsFullWidth && !seen.has("contests")) {
    seen.add("contests");
    bottomFullWidth.unshift("contests");
  } else if (!contestsFullWidth) {
    seen.add("contests");
  }

  // Append any missing widgets into their default zones (future-proof migration)
  if (!seen.has("practice")) {
    secondaryColumn.unshift("practice");
    seen.add("practice");
  }
  if (!seen.has("revision")) {
    secondaryColumn.push("revision");
    seen.add("revision");
  }
  if (!seen.has("topics")) {
    bottomFullWidth.push("topics");
    seen.add("topics");
  }

  // If secondary column is completely empty while contests is side-by-side, promote contests to full-width
  const resolvedContestsFullWidth =
    contestsFullWidth || secondaryColumn.length === 0;

  if (resolvedContestsFullWidth && !topFullWidth.includes("contests") && !bottomFullWidth.includes("contests")) {
    bottomFullWidth.unshift("contests");
  }

  const contestsSide: ContestColumnSide =
    candidate.contestsSide === "left" ? "left" : "right";

  const splitRatio = clampSplitRatio(candidate.splitRatio);
  const fullWidthPct = normalizeFullWidthPct(candidate.fullWidthPct);

  return {
    version: 3,
    topFullWidth,
    secondaryColumn,
    bottomFullWidth,
    contestsSide,
    contestsFullWidth: resolvedContestsFullWidth,
    splitRatio,
    fullWidthPct,
  };
}

export function areDashboardLayoutsEqual(
  a: DashboardLayoutConfig,
  b: DashboardLayoutConfig
): boolean {
  if (
    a.contestsSide !== b.contestsSide ||
    a.contestsFullWidth !== b.contestsFullWidth ||
    Math.abs(a.splitRatio - b.splitRatio) > 0.001 ||
    a.topFullWidth.join(",") !== b.topFullWidth.join(",") ||
    a.secondaryColumn.join(",") !== b.secondaryColumn.join(",") ||
    a.bottomFullWidth.join(",") !== b.bottomFullWidth.join(",")
  ) {
    return false;
  }
  for (const id of ALL_DASHBOARD_WIDGETS) {
    if ((a.fullWidthPct[id] ?? MAX_FULL_WIDTH_PCT) !== (b.fullWidthPct[id] ?? MAX_FULL_WIDTH_PCT)) {
      return false;
    }
  }
  return true;
}

/**
 * Computes the linear visual/DOM/keyboard order of all 4 Dashboard widgets.
 */
export function getOrderedDashboardWidgets(config: DashboardLayoutConfig): DashboardWidgetId[] {
  const main: DashboardWidgetId[] = config.contestsFullWidth
    ? [...config.secondaryColumn]
    : config.contestsSide === "left"
      ? ["contests", ...config.secondaryColumn]
      : [...config.secondaryColumn, "contests"];

  return [...config.topFullWidth, ...main, ...config.bottomFullWidth];
}

export interface DashboardPlacement {
  zone: "top" | "secondary" | "bottom" | "contests-left" | "contests-right";
  index?: number;
}

/**
 * Moves a widget into a target zone/index while preserving valid asymmetric layout rules.
 */
export function moveDashboardWidget(
  config: DashboardLayoutConfig,
  widgetId: DashboardWidgetId,
  target: DashboardPlacement
): DashboardLayoutConfig {
  const next: DashboardLayoutConfig = {
    version: 3,
    topFullWidth: config.topFullWidth.filter((id) => id !== widgetId),
    secondaryColumn: config.secondaryColumn.filter((id) => id !== widgetId),
    bottomFullWidth: config.bottomFullWidth.filter((id) => id !== widgetId),
    contestsSide: config.contestsSide,
    contestsFullWidth: config.contestsFullWidth,
    splitRatio: config.splitRatio,
    fullWidthPct: { ...config.fullWidthPct },
  };

  if (widgetId === "contests") {
    if (target.zone === "contests-left" || target.zone === "contests-right") {
      next.contestsSide = target.zone === "contests-left" ? "left" : "right";
      next.contestsFullWidth = next.secondaryColumn.length === 0;
      if (next.contestsFullWidth) {
        next.topFullWidth.push("contests");
      }
      return normalizeDashboardLayout(next);
    }
    if (target.zone === "top") {
      const idx = Math.max(0, Math.min(target.index ?? next.topFullWidth.length, next.topFullWidth.length));
      next.topFullWidth.splice(idx, 0, "contests");
      next.contestsFullWidth = true;
      return normalizeDashboardLayout(next);
    }
    if (target.zone === "bottom") {
      const idx = Math.max(0, Math.min(target.index ?? 0, next.bottomFullWidth.length));
      next.bottomFullWidth.splice(idx, 0, "contests");
      next.contestsFullWidth = true;
      return normalizeDashboardLayout(next);
    }
    // Dropped onto secondary widget: swap side so contests takes that column
    next.contestsSide = config.contestsSide === "left" ? "right" : "left";
    next.contestsFullWidth = false;
    return normalizeDashboardLayout(next);
  }

  // Non-contest widgets (practice, revision, topics)
  if (target.zone === "top") {
    const idx = Math.max(0, Math.min(target.index ?? next.topFullWidth.length, next.topFullWidth.length));
    next.topFullWidth.splice(idx, 0, widgetId);
  } else if (target.zone === "bottom") {
    const idx = Math.max(0, Math.min(target.index ?? next.bottomFullWidth.length, next.bottomFullWidth.length));
    next.bottomFullWidth.splice(idx, 0, widgetId);
  } else if (target.zone === "secondary") {
    const idx = Math.max(0, Math.min(target.index ?? next.secondaryColumn.length, next.secondaryColumn.length));
    next.secondaryColumn.splice(idx, 0, widgetId);
  } else if (target.zone === "contests-left" || target.zone === "contests-right") {
    // Dropped onto Contests: swap columns cleanly
    next.contestsSide = target.zone === "contests-left" ? "right" : "left";
    next.secondaryColumn.push(widgetId);
    next.contestsFullWidth = false;
  }

  // If contests was previously forced full-width only because secondaryColumn became empty,
  // or if secondaryColumn now has items and contests wasn't explicitly full-width, keep consistent
  if (next.secondaryColumn.length === 0) {
    next.contestsFullWidth = true;
  } else if (
    config.contestsFullWidth &&
    !next.topFullWidth.includes("contests") &&
    !next.bottomFullWidth.includes("contests")
  ) {
    next.contestsFullWidth = false;
  }

  return normalizeDashboardLayout(next);
}

/**
 * Keyboard / menu step movement across the linear visual order.
 */
export function stepDashboardWidget(
  config: DashboardLayoutConfig,
  widgetId: DashboardWidgetId,
  direction: "up" | "down" | "swap-side"
): DashboardLayoutConfig {
  if (direction === "swap-side") {
    if (widgetId === "contests") {
      return moveDashboardWidget(config, "contests", {
        zone: config.contestsSide === "left" ? "contests-right" : "contests-left",
      });
    }
    // Flip contestsSide if widget is in secondary column
    if (config.secondaryColumn.includes(widgetId) && !config.contestsFullWidth) {
      return {
        ...config,
        contestsSide: config.contestsSide === "left" ? "right" : "left",
      };
    }
    return config;
  }

  const order = getOrderedDashboardWidgets(config);
  const idx = order.indexOf(widgetId);
  if (idx === -1) return config;

  if (direction === "up") {
    if (idx === 0) return config;
    const prevId = order[idx - 1];
    if (config.secondaryColumn.includes(widgetId) && config.secondaryColumn.includes(prevId)) {
      const secIdx = config.secondaryColumn.indexOf(widgetId);
      return moveDashboardWidget(config, widgetId, { zone: "secondary", index: secIdx - 1 });
    }
    if (config.bottomFullWidth.includes(widgetId)) {
      const bIdx = config.bottomFullWidth.indexOf(widgetId);
      if (bIdx > 0) {
        return moveDashboardWidget(config, widgetId, { zone: "bottom", index: bIdx - 1 });
      }
      return moveDashboardWidget(config, widgetId, { zone: "secondary", index: config.secondaryColumn.length });
    }
    if (config.secondaryColumn.includes(widgetId)) {
      return moveDashboardWidget(config, widgetId, { zone: "top", index: config.topFullWidth.length });
    }
    if (config.topFullWidth.includes(widgetId)) {
      const tIdx = config.topFullWidth.indexOf(widgetId);
      if (tIdx > 0) {
        return moveDashboardWidget(config, widgetId, { zone: "top", index: tIdx - 1 });
      }
    }
    if (widgetId === "contests") {
      return moveDashboardWidget(config, "contests", { zone: "top", index: config.topFullWidth.length });
    }
  }

  if (direction === "down") {
    if (idx === order.length - 1) return config;
    const nextId = order[idx + 1];
    if (config.secondaryColumn.includes(widgetId) && config.secondaryColumn.includes(nextId)) {
      const secIdx = config.secondaryColumn.indexOf(widgetId);
      return moveDashboardWidget(config, widgetId, { zone: "secondary", index: secIdx + 1 });
    }
    if (config.topFullWidth.includes(widgetId)) {
      const tIdx = config.topFullWidth.indexOf(widgetId);
      if (tIdx < config.topFullWidth.length - 1) {
        return moveDashboardWidget(config, widgetId, { zone: "top", index: tIdx + 1 });
      }
      return moveDashboardWidget(config, widgetId, { zone: "secondary", index: 0 });
    }
    if (config.secondaryColumn.includes(widgetId)) {
      return moveDashboardWidget(config, widgetId, { zone: "bottom", index: 0 });
    }
    if (config.bottomFullWidth.includes(widgetId)) {
      const bIdx = config.bottomFullWidth.indexOf(widgetId);
      if (bIdx < config.bottomFullWidth.length - 1) {
        return moveDashboardWidget(config, widgetId, { zone: "bottom", index: bIdx + 1 });
      }
    }
    if (widgetId === "contests") {
      return moveDashboardWidget(config, "contests", { zone: "bottom", index: 0 });
    }
  }

  return config;
}

export function isWidgetFullWidth(
  config: DashboardLayoutConfig,
  widgetId: DashboardWidgetId
): boolean {
  return config.topFullWidth.includes(widgetId) || config.bottomFullWidth.includes(widgetId);
}

export function setDashboardSplitRatio(
  config: DashboardLayoutConfig,
  ratio: number
): DashboardLayoutConfig {
  const splitRatio = clampSplitRatio(ratio);
  if (Math.abs(splitRatio - config.splitRatio) < 0.001) return config;
  return {
    ...config,
    splitRatio,
  };
}

export function setDashboardFullWidthPct(
  config: DashboardLayoutConfig,
  widgetId: DashboardWidgetId,
  pct: number
): DashboardLayoutConfig {
  const clamped = Math.round(Math.max(MIN_FULL_WIDTH_PCT, Math.min(MAX_FULL_WIDTH_PCT, pct)));
  const nextPct = { ...config.fullWidthPct };
  if (clamped >= MAX_FULL_WIDTH_PCT) {
    delete nextPct[widgetId];
  } else {
    nextPct[widgetId] = clamped;
  }
  return {
    ...config,
    fullWidthPct: nextPct,
  };
}

export function toggleDashboardFullWidth(
  config: DashboardLayoutConfig,
  widgetId: DashboardWidgetId
): DashboardLayoutConfig {
  if (widgetId === "contests") {
    if (config.contestsFullWidth) {
      return moveDashboardWidget(config, "contests", {
        zone: config.contestsSide === "left" ? "contests-left" : "contests-right",
      });
    }
    return moveDashboardWidget(config, "contests", { zone: "bottom", index: 0 });
  }

  if (isWidgetFullWidth(config, widgetId)) {
    return moveDashboardWidget(config, widgetId, {
      zone: "secondary",
      index: config.secondaryColumn.length,
    });
  }
  return moveDashboardWidget(config, widgetId, {
    zone: "bottom",
    index: 0,
  });
}

export function resetDashboardSectionSize(
  config: DashboardLayoutConfig,
  widgetId: DashboardWidgetId
): DashboardLayoutConfig {
  const nextFullWidthPct = { ...config.fullWidthPct };
  delete nextFullWidthPct[widgetId];
  return {
    ...config,
    splitRatio: isWidgetFullWidth(config, widgetId) ? config.splitRatio : DEFAULT_SPLIT_RATIO,
    fullWidthPct: nextFullWidthPct,
  };
}
