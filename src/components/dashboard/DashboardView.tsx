import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  ChevronRight,
  Circle,
  ExternalLink,
  LogIn,
} from "lucide-react";
import { useAuth } from "../../context/useAuth";
import { useTracker } from "../../context/useTracker";
import { usePreferences } from "../../context/usePreferences";
import { useContests } from "../../hooks/useContests";
import type { ProblemStatus } from "../../types/tracker";
import {
  doesContestOverlapRange,
  getIstWeekRange,
  getWeekContestBreakdown,
} from "../../utils/contestUtils";
import { selectDashboardPracticeProblems, selectDashboardTopics } from "../../utils/dashboardUtils";
import { sanitizeHttpUrl } from "../../utils/url";
import {
  areDashboardLayoutsEqual,
  DASHBOARD_WIDGET_LABELS,
  getOrderedDashboardWidgets,
  isWidgetFullWidth,
  MAX_FULL_WIDTH_PCT,
  moveDashboardWidget,
  resetDashboardSectionSize,
  setDashboardFullWidthPct,
  setDashboardSplitRatio,
  stepDashboardWidget,
  toggleDashboardFullWidth,
  type DashboardLayoutConfig,
  type DashboardPlacement,
  type DashboardWidgetId,
} from "../../utils/dashboardLayout";
import { RevisionBookmark } from "../common/RevisionBookmark";
import { StatusBadge } from "../common/StatusBadge";
import { ContestPreview } from "../contests/ContestPreview";
import { SectionDragHandle } from "./SectionDragHandle";
import { Badge, ProgressBar, Skeleton, Tooltip, getIconButtonClasses } from "../ui";
import styles from "./DashboardView.module.css";

interface GridSlotStyle {
  gridColumn: string;
  gridRow: string;
  isTopAlignedRow?: boolean;
}

function computeSectionGridStyles(
  layout: DashboardLayoutConfig
): Record<DashboardWidgetId, GridSlotStyle> {
  const styles = {} as Record<DashboardWidgetId, GridSlotStyle>;
  let currentRow = 1;

  for (const id of layout.topFullWidth) {
    styles[id] = { gridColumn: "1 / -1", gridRow: String(currentRow) };
    currentRow += 1;
  }

  const secCount = layout.secondaryColumn.length;
  const mainSpan = Math.max(1, secCount);

  if (!layout.contestsFullWidth) {
    const contestCol = layout.contestsSide === "left" ? "1" : "2";
    const secondaryCol = layout.contestsSide === "left" ? "2" : "1";
    styles.contests = {
      gridColumn: contestCol,
      gridRow: `${currentRow} / span ${mainSpan}`,
    };
    layout.secondaryColumn.forEach((id, idx) => {
      styles[id] = {
        gridColumn: secondaryCol,
        gridRow: String(currentRow + idx),
        isTopAlignedRow: idx === 0,
      };
    });
    currentRow += mainSpan;
  } else {
    if (layout.secondaryColumn.length === 2) {
      styles[layout.secondaryColumn[0]] = {
        gridColumn: "1",
        gridRow: String(currentRow),
      };
      styles[layout.secondaryColumn[1]] = {
        gridColumn: "2",
        gridRow: String(currentRow),
      };
      currentRow += 1;
    } else {
      layout.secondaryColumn.forEach((id) => {
        styles[id] = {
          gridColumn: "1 / -1",
          gridRow: String(currentRow),
        };
        currentRow += 1;
      });
    }
  }

  for (const id of layout.bottomFullWidth) {
    styles[id] = { gridColumn: "1 / -1", gridRow: String(currentRow) };
    currentRow += 1;
  }

  return styles;
}

export const DashboardView: React.FC = () => {
  const [openStatusProblemId, setOpenStatusProblemId] = useState<string | null>(null);
  const { user, signInWithGoogle, showAuthPrompt } = useAuth();
  const {
    totalProblems,
    completedCount,
    inProgressCount,
    revisionCount,
    completionPercentage,
    inProgressProblems,
    recentWorkedProblems,
    revisionProblems,
    topicStats,
    problems,
    setSelectedProblemId,
    setActiveTab,
    selectTopicFilter,
    getProgress,
    updateStatus,
    toggleRevision,
    allTopics,
    allLabDates,
    isLoadingCatalog,
  } = useTracker();
  const { dashboardLayout, setDashboardLayout, resetDashboardLayout } = usePreferences();

  const contestStore = useContests();

  // Drag & Keyboard reorder state (pointer movement updates overlay DOM via rAF without React re-renders)
  const [activeDrag, setActiveDrag] = useState<{
    widgetId: DashboardWidgetId;
    initialX: number;
    initialY: number;
    offsetX: number;
    offsetY: number;
    width: number;
    height: number;
    sourceEl: HTMLElement;
  } | null>(null);
  const dragOverlayRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const overlay = dragOverlayRef.current;
    if (!overlay || !activeDrag) return;
    const cloned = activeDrag.sourceEl.cloneNode(true) as HTMLElement;
    if (cloned.hasAttribute("id")) cloned.removeAttribute("id");
    for (const el of cloned.querySelectorAll("[id]")) {
      el.removeAttribute("id");
    }
    overlay.replaceChildren(cloned);
    return () => {
      overlay.replaceChildren();
    };
  }, [activeDrag]);
  const dragPointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [previewLayout, setPreviewLayout] = useState<DashboardLayoutConfig | null>(null);
  const [resizingWidgetId, setResizingWidgetId] = useState<DashboardWidgetId | null>(null);
  const [keyboardPickedUp, setKeyboardPickedUp] = useState<DashboardWidgetId | null>(null);
  const [announcement, setAnnouncement] = useState<string>("");

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const sectionRefs = useRef<Record<DashboardWidgetId, HTMLDivElement | null>>({
    practice: null,
    revision: null,
    contests: null,
    topics: null,
  });
  const prevRectsRef = useRef<Record<string, DOMRect>>({});
  const preDragLayoutRef = useRef<DashboardLayoutConfig>(dashboardLayout);
  const previewLayoutRef = useRef<DashboardLayoutConfig | null>(null);
  const activeInteractionCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      activeInteractionCleanupRef.current?.();
      activeInteractionCleanupRef.current = null;
    };
  }, []);

  const effectiveLayout = previewLayout ?? dashboardLayout;
  const orderedWidgets = useMemo(
    () => getOrderedDashboardWidgets(effectiveLayout),
    [effectiveLayout]
  );
  const gridStyles = useMemo(
    () => computeSectionGridStyles(effectiveLayout),
    [effectiveLayout]
  );

  // Capture bounding boxes before layout updates for smooth FLIP transitions
  const captureRects = useCallback(() => {
    const rects: Record<string, DOMRect> = {};
    for (const id of ["practice", "revision", "contests", "topics"] as DashboardWidgetId[]) {
      const el = sectionRefs.current[id];
      if (el) rects[id] = el.getBoundingClientRect();
    }
    prevRectsRef.current = rects;
  }, []);

  useLayoutEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      prevRectsRef.current = {};
      return;
    }
    const prev = prevRectsRef.current;
    prevRectsRef.current = {};
    if (Object.keys(prev).length === 0) return;

    for (const id of ["practice", "revision", "contests", "topics"] as DashboardWidgetId[]) {
      if (activeDrag?.widgetId === id || resizingWidgetId) continue;
      const el = sectionRefs.current[id];
      const oldRect = prev[id];
      if (!el || !oldRect) continue;
      const newRect = el.getBoundingClientRect();
      const dx = oldRect.left - newRect.left;
      const dy = oldRect.top - newRect.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;

      el.style.transition = "none";
      el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      void el.offsetHeight;
      el.style.transition = "transform 195ms cubic-bezier(0.22, 1, 0.36, 1)";
      el.style.transform = "translate3d(0, 0, 0)";

      const clearTransition = () => {
        el.style.transition = "";
        el.style.transform = "";
      };
      el.addEventListener("transitionend", clearTransition, { once: true });
    }
  }, [effectiveLayout, activeDrag?.widgetId, resizingWidgetId]);

  const computeDropPlacement = useCallback(
    (
      draggedId: DashboardWidgetId,
      clientX: number,
      clientY: number,
      currentLayout: DashboardLayoutConfig
    ): DashboardPlacement | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const canvasRect = canvas.getBoundingClientRect();

      // Outside valid canvas bounds -> cancel target
      if (
        clientX < canvasRect.left - 24 ||
        clientX > canvasRect.right + 24 ||
        clientY < canvasRect.top - 24 ||
        clientY > canvasRect.bottom + 24
      ) {
        return null;
      }

      // Top full-width drop zone (top 12px of canvas)
      if (clientY <= canvasRect.top + 12) {
        return { zone: "top", index: 0 };
      }
      // Bottom full-width drop zone (bottom 14px of canvas)
      if (clientY >= canvasRect.bottom - 14) {
        return { zone: "bottom", index: currentLayout.bottomFullWidth.length };
      }

      // Hit-test against sibling sections
      for (const id of ["practice", "revision", "contests", "topics"] as DashboardWidgetId[]) {
        if (id === draggedId) continue;
        const el = sectionRefs.current[id];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          if (draggedId === "contests") {
            if (currentLayout.topFullWidth.includes(id)) {
              return { zone: "top", index: currentLayout.topFullWidth.indexOf(id) };
            }
            if (currentLayout.bottomFullWidth.includes(id)) {
              return { zone: "bottom", index: currentLayout.bottomFullWidth.indexOf(id) };
            }
            const midX = canvasRect.left + canvasRect.width / 2;
            return { zone: clientX < midX ? "contests-left" : "contests-right" };
          }

          if (id === "contests") {
            if (currentLayout.contestsFullWidth) {
              const inTop = currentLayout.topFullWidth.includes("contests");
              return { zone: inTop ? "top" : "bottom", index: 0 };
            }
            return {
              zone: currentLayout.contestsSide === "left" ? "contests-left" : "contests-right",
            };
          }

          if (currentLayout.topFullWidth.includes(id)) {
            const idx = currentLayout.topFullWidth.indexOf(id);
            const after = clientY > rect.top + rect.height / 2;
            return { zone: "top", index: after ? idx + 1 : idx };
          }

          if (currentLayout.bottomFullWidth.includes(id)) {
            const idx = currentLayout.bottomFullWidth.indexOf(id);
            const after = clientY > rect.top + rect.height / 2;
            return { zone: "bottom", index: after ? idx + 1 : idx };
          }

          if (currentLayout.secondaryColumn.includes(id)) {
            const idx = currentLayout.secondaryColumn.indexOf(id);
            const after = clientY > rect.top + rect.height / 2;
            return { zone: "secondary", index: after ? idx + 1 : idx };
          }
        }
      }

      // If dragging Contests horizontally on desktop
      if (draggedId === "contests" && canvasRect.width > 720) {
        const midX = canvasRect.left + canvasRect.width / 2;
        return { zone: clientX < midX ? "contests-left" : "contests-right" };
      }

      return currentLayout === preDragLayoutRef.current ? null : undefined as never;
    },
    []
  );

  const handlePointerDragStart = useCallback(
    (widgetId: DashboardWidgetId, e: React.PointerEvent<HTMLButtonElement>) => {
      const sectionEl = sectionRefs.current[widgetId];
      if (!sectionEl) return;
      const startX = e.clientX;
      const startY = e.clientY;
      const rect = sectionEl.getBoundingClientRect();
      const offsetX = startX - rect.left;
      const offsetY = startY - rect.top;
      let draggingStarted = false;
      let rafAutoScroll: number | null = null;
      let rafMove: number | null = null;
      let lastClientY = startY;

      const stepAutoScroll = () => {
        const scroller = canvasRef.current?.closest(".view-container") as HTMLElement | null;
        if (!scroller) return;
        const sRect = scroller.getBoundingClientRect();
        const edge = 60;
        if (lastClientY < sRect.top + edge) {
          scroller.scrollTop -= 8;
        } else if (lastClientY > sRect.bottom - edge) {
          scroller.scrollTop += 8;
        }
        rafAutoScroll = window.requestAnimationFrame(stepAutoScroll);
      };

      const cleanup = () => {
        if (rafAutoScroll !== null) window.cancelAnimationFrame(rafAutoScroll);
        if (rafMove !== null) window.cancelAnimationFrame(rafMove);
        activeInteractionCleanupRef.current = null;
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        window.removeEventListener("pointermove", handleMove);
        window.removeEventListener("pointerup", handleUp);
        window.removeEventListener("pointercancel", handleCancel);
        window.removeEventListener("keydown", handleKeyCancel);
      };

      const handleCancel = () => {
        cleanup();
        if (draggingStarted) {
          captureRects();
          previewLayoutRef.current = null;
          setPreviewLayout(null);
          setActiveDrag(null);
          setAnnouncement(`Cancelled moving ${DASHBOARD_WIDGET_LABELS[widgetId]}.`);
        }
      };

      const handleKeyCancel = (ev: KeyboardEvent) => {
        if (ev.key === "Escape") {
          ev.preventDefault();
          handleCancel();
        }
      };

      const applyDragFrame = () => {
        rafMove = null;
        const { x: px, y: py } = dragPointerRef.current;
        if (dragOverlayRef.current) {
          dragOverlayRef.current.style.transform = `translate3d(${px - offsetX}px, ${py - offsetY}px, 0)`;
        }

        const baseLayout = previewLayoutRef.current ?? dashboardLayout;
        const placement = computeDropPlacement(widgetId, px, py, baseLayout);
        if (placement === null) {
          if (
            previewLayoutRef.current &&
            !areDashboardLayoutsEqual(previewLayoutRef.current, preDragLayoutRef.current)
          ) {
            captureRects();
            previewLayoutRef.current = preDragLayoutRef.current;
            setPreviewLayout(preDragLayoutRef.current);
          }
          return;
        }
        if (placement) {
          const next = moveDashboardWidget(baseLayout, widgetId, placement);
          if (!areDashboardLayoutsEqual(next, baseLayout)) {
            captureRects();
            previewLayoutRef.current = next;
            setPreviewLayout(next);
          }
        }
      };

      const handleMove = (ev: PointerEvent) => {
        lastClientY = ev.clientY;
        dragPointerRef.current.x = ev.clientX;
        dragPointerRef.current.y = ev.clientY;

        if (!draggingStarted) {
          const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
          if (dist < 6) return;
          draggingStarted = true;
          preDragLayoutRef.current = dashboardLayout;
          previewLayoutRef.current = dashboardLayout;
          document.body.style.cursor = "grabbing";
          document.body.style.userSelect = "none";
          setActiveDrag({
            widgetId,
            initialX: ev.clientX,
            initialY: ev.clientY,
            offsetX,
            offsetY,
            width: rect.width,
            height: rect.height,
            sourceEl: sectionEl,
          });
          setPreviewLayout(dashboardLayout);
          rafAutoScroll = window.requestAnimationFrame(stepAutoScroll);
          setAnnouncement(`Dragging ${DASHBOARD_WIDGET_LABELS[widgetId]}.`);
          applyDragFrame();
        } else if (rafMove === null) {
          rafMove = window.requestAnimationFrame(applyDragFrame);
        }
      };

      const handleUp = (ev: PointerEvent) => {
        cleanup();
        if (!draggingStarted) return;
        const baseForDrop = previewLayoutRef.current ?? dashboardLayout;
        const placement = computeDropPlacement(
          widgetId,
          ev.clientX,
          ev.clientY,
          baseForDrop
        );
        const finalCandidate = placement
          ? moveDashboardWidget(baseForDrop, widgetId, placement)
          : previewLayoutRef.current;
        if (placement !== null && finalCandidate) {
          setDashboardLayout(finalCandidate);
          setAnnouncement(`Moved ${DASHBOARD_WIDGET_LABELS[widgetId]}. Layout saved.`);
        } else {
          captureRects();
          setAnnouncement(`Restored ${DASHBOARD_WIDGET_LABELS[widgetId]} to original position.`);
        }
        previewLayoutRef.current = null;
        setPreviewLayout(null);
        setActiveDrag(null);
      };

      activeInteractionCleanupRef.current = cleanup;
      window.addEventListener("pointermove", handleMove);
      window.addEventListener("pointerup", handleUp);
      window.addEventListener("pointercancel", handleCancel);
      window.addEventListener("keydown", handleKeyCancel);
    },
    [captureRects, computeDropPlacement, dashboardLayout, setDashboardLayout]
  );

  const handleKeyboardAction = useCallback(
    (widgetId: DashboardWidgetId, key: string) => {
      const label = DASHBOARD_WIDGET_LABELS[widgetId];
      if (key === " " || key === "Enter") {
        if (keyboardPickedUp === widgetId) {
          const finalLayout = previewLayoutRef.current ?? dashboardLayout;
          setDashboardLayout(finalLayout);
          previewLayoutRef.current = null;
          setPreviewLayout(null);
          setKeyboardPickedUp(null);
          setAnnouncement(`Dropped ${label}. Layout saved.`);
        } else {
          preDragLayoutRef.current = dashboardLayout;
          previewLayoutRef.current = dashboardLayout;
          setPreviewLayout(dashboardLayout);
          setKeyboardPickedUp(widgetId);
          setAnnouncement(
            `Picked up ${label}. Use Arrow keys to move, Space or Enter to drop, Escape to cancel.`
          );
        }
        return;
      }

      if (key === "Escape" && keyboardPickedUp === widgetId) {
        captureRects();
        previewLayoutRef.current = null;
        setPreviewLayout(null);
        setKeyboardPickedUp(null);
        setAnnouncement(`Cancelled moving ${label}.`);
        return;
      }

      if (keyboardPickedUp === widgetId) {
        const current = previewLayoutRef.current ?? dashboardLayout;
        let next = current;
        if (key === "ArrowUp") next = stepDashboardWidget(current, widgetId, "up");
        else if (key === "ArrowDown") next = stepDashboardWidget(current, widgetId, "down");
        else if (key === "ArrowLeft" || key === "ArrowRight") {
          next = stepDashboardWidget(current, widgetId, "swap-side");
        }
        if (!areDashboardLayoutsEqual(next, current)) {
          captureRects();
          previewLayoutRef.current = next;
          setPreviewLayout(next);
          setAnnouncement(`Moved ${label} preview. Press Space or Enter to drop.`);
        }
      }
    },
    [captureRects, dashboardLayout, keyboardPickedUp, setDashboardLayout]
  );

  const handleMenuMove = useCallback(
    (widgetId: DashboardWidgetId, action: "up" | "down" | "swap-side" | "full-width") => {
      captureRects();
      let next = dashboardLayout;
      if (action === "full-width") {
        next = toggleDashboardFullWidth(dashboardLayout, widgetId);
      } else {
        next = stepDashboardWidget(dashboardLayout, widgetId, action);
      }
      if (!areDashboardLayoutsEqual(next, dashboardLayout)) {
        setDashboardLayout(next);
        setAnnouncement(`Moved ${DASHBOARD_WIDGET_LABELS[widgetId]}. Layout saved.`);
      }
    },
    [captureRects, dashboardLayout, setDashboardLayout]
  );

  const handleReset = useCallback(() => {
    captureRects();
    resetDashboardLayout();
    setAnnouncement("Dashboard layout reset to default.");
  }, [captureRects, resetDashboardLayout]);

  const getResizeEdge = useCallback(
    (widgetId: DashboardWidgetId, layout: DashboardLayoutConfig): "left" | "right" => {
      if (isWidgetFullWidth(layout, widgetId)) return "right";
      if (widgetId === "contests") {
        return layout.contestsSide === "right" ? "left" : "right";
      }
      if (layout.contestsFullWidth && layout.secondaryColumn.length === 2) {
        return layout.secondaryColumn[0] === widgetId ? "right" : "left";
      }
      return layout.contestsSide === "right" ? "right" : "left";
    },
    []
  );

  const handleResizePointerDown = useCallback(
    (widgetId: DashboardWidgetId, e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      e.preventDefault();
      e.stopPropagation();

      const canvasWidth = Math.max(320, canvas.getBoundingClientRect().width);
      const startX = e.clientX;
      const startLayout = dashboardLayout;
      const edge = getResizeEdge(widgetId, startLayout);
      const isFull = isWidgetFullWidth(startLayout, widgetId);
      const startPct = startLayout.fullWidthPct[widgetId] ?? MAX_FULL_WIDTH_PCT;

      preDragLayoutRef.current = startLayout;
      previewLayoutRef.current = startLayout;
      setResizingWidgetId(widgetId);
      setPreviewLayout(startLayout);

      let latestClientX = startX;
      let rafResize: number | null = null;

      const computeNextResizeLayout = (clientX: number): DashboardLayoutConfig => {
        const dx = clientX - startX;
        if (isFull) {
          const deltaPct = (dx / canvasWidth) * 100;
          return setDashboardFullWidthPct(startLayout, widgetId, startPct + deltaPct);
        }
        const deltaRatio = dx / canvasWidth;
        // Moving the divider right increases the left column's fraction
        const leftIsSecondary =
          startLayout.contestsFullWidth
            ? true
            : startLayout.contestsSide === "right";
        const nextSplit = leftIsSecondary
          ? startLayout.splitRatio + deltaRatio
          : startLayout.splitRatio - deltaRatio;
        return setDashboardSplitRatio(startLayout, nextSplit);
      };

      const applyResizeFrame = () => {
        rafResize = null;
        const next = computeNextResizeLayout(latestClientX);
        const current = previewLayoutRef.current ?? startLayout;
        if (!areDashboardLayoutsEqual(next, current)) {
          previewLayoutRef.current = next;
          setPreviewLayout(next);
        }
      };

      const onPointerMove = (moveEvt: PointerEvent) => {
        latestClientX = moveEvt.clientX;
        if (rafResize === null) {
          rafResize = window.requestAnimationFrame(applyResizeFrame);
        }
      };

      let cancelled = false;
      const cleanup = () => {
        if (rafResize !== null) {
          window.cancelAnimationFrame(rafResize);
          rafResize = null;
        }
        activeInteractionCleanupRef.current = null;
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        window.removeEventListener("pointercancel", onPointerCancel);
        window.removeEventListener("keydown", onKeyDown);
      };

      const cancelResize = () => {
        cancelled = true;
        cleanup();
        previewLayoutRef.current = null;
        setPreviewLayout(null);
        setResizingWidgetId(null);
        setAnnouncement(`Cancelled resizing ${DASHBOARD_WIDGET_LABELS[widgetId]}.`);
      };

      const onPointerCancel = () => {
        cancelResize();
      };

      const onKeyDown = (keyEvt: KeyboardEvent) => {
        if (keyEvt.key === "Escape") {
          cancelResize();
        }
      };

      const onPointerUp = (upEvt: PointerEvent) => {
        cleanup();
        if (cancelled) return;
        const finalLayout = computeNextResizeLayout(upEvt.clientX);
        previewLayoutRef.current = null;
        setPreviewLayout(null);
        setResizingWidgetId(null);
        if (!areDashboardLayoutsEqual(finalLayout, startLayout)) {
          setDashboardLayout(finalLayout);
          setAnnouncement(`Resized ${DASHBOARD_WIDGET_LABELS[widgetId]}. Layout saved.`);
        }
      };

      activeInteractionCleanupRef.current = cleanup;
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
      window.addEventListener("pointercancel", onPointerCancel);
      window.addEventListener("keydown", onKeyDown);
      void edge;
    },
    [dashboardLayout, getResizeEdge, setDashboardLayout]
  );

  const handleResizeKeyDown = useCallback(
    (widgetId: DashboardWidgetId, e: React.KeyboardEvent<HTMLButtonElement>) => {
      const label = DASHBOARD_WIDGET_LABELS[widgetId];
      const isFull = isWidgetFullWidth(dashboardLayout, widgetId);
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        const dir = e.key === "ArrowRight" ? 1 : -1;
        let next = dashboardLayout;
        if (isFull) {
          const currentPct = dashboardLayout.fullWidthPct[widgetId] ?? MAX_FULL_WIDTH_PCT;
          next = setDashboardFullWidthPct(dashboardLayout, widgetId, currentPct + dir * 5);
        } else {
          const leftIsSecondary =
            dashboardLayout.contestsFullWidth || dashboardLayout.contestsSide === "right";
          const delta = (leftIsSecondary ? 1 : -1) * dir * 0.04;
          next = setDashboardSplitRatio(dashboardLayout, dashboardLayout.splitRatio + delta);
        }
        if (!areDashboardLayoutsEqual(next, dashboardLayout)) {
          setDashboardLayout(next);
          const pctLabel = isFull
            ? `${next.fullWidthPct[widgetId] ?? MAX_FULL_WIDTH_PCT}%`
            : `${Math.round((widgetId === "contests" ? 1 - next.splitRatio : next.splitRatio) * 100)}%`;
          setAnnouncement(`${label} width set to ${pctLabel}.`);
        }
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        captureRects();
        const next = toggleDashboardFullWidth(dashboardLayout, widgetId);
        if (!areDashboardLayoutsEqual(next, dashboardLayout)) {
          setDashboardLayout(next);
          setAnnouncement(
            `${label} ${isWidgetFullWidth(next, widgetId) ? "expanded to full width" : "restored to column width"}.`
          );
        }
      } else if (e.key === "Home") {
        e.preventDefault();
        const next = resetDashboardSectionSize(dashboardLayout, widgetId);
        if (!areDashboardLayoutsEqual(next, dashboardLayout)) {
          setDashboardLayout(next);
          setAnnouncement(`${label} width reset to default.`);
        }
      }
    },
    [captureRects, dashboardLayout, setDashboardLayout]
  );

  const canvasStyle = useMemo<React.CSSProperties>(() => {
    const split = effectiveLayout.splitRatio;
    const contestsPct = Math.round((1 - split) * 1000) / 1000;
    if (!effectiveLayout.contestsFullWidth && effectiveLayout.contestsSide === "left") {
      return {
        gridTemplateColumns: `minmax(0, ${contestsPct}fr) minmax(0, ${split}fr)`,
      };
    }
    return {
      gridTemplateColumns: `minmax(0, ${split}fr) minmax(0, ${contestsPct}fr)`,
    };
  }, [effectiveLayout.contestsFullWidth, effectiveLayout.contestsSide, effectiveLayout.splitRatio]);

  const currentWeek = useMemo(
    () => getIstWeekRange(contestStore.nowMs, 0),
    [contestStore.nowMs]
  );

  const contestBreakdown = useMemo(() => {
    const weekContests = contestStore.contests.filter((contest) =>
      doesContestOverlapRange(contest, currentWeek.weekStartMs, currentWeek.weekEndMs)
    );
    return getWeekContestBreakdown(weekContests, contestStore.nowMs);
  }, [contestStore.contests, contestStore.nowMs, currentWeek.weekStartMs, currentWeek.weekEndMs]);

  const practiceProblems = useMemo(
    () =>
      selectDashboardPracticeProblems({
        isAuthenticated: Boolean(user),
        problems,
        inProgressProblems,
        recentWorkedProblems,
        getProgress,
        limit: 4,
      }),
    [user, problems, inProgressProblems, recentWorkedProblems, getProgress]
  );

  const visibleTopics = useMemo(
    () => selectDashboardTopics(topicStats, Boolean(user), 8),
    [topicStats, user]
  );

  const handleStatusChange = (problemId: string, status: ProblemStatus) => {
    if (!user) {
      showAuthPrompt();
      return;
    }
    updateStatus(problemId, status);
  };

  const handleRevisionToggle = (problemId: string) => {
    if (!user) {
      showAuthPrompt();
      return;
    }
    toggleRevision(problemId);
  };

  const isContestLoading = contestStore.loading && contestStore.contests.length === 0;
  const upcomingContestMetricValue = isContestLoading
    ? "—"
    : String(contestBreakdown.upcomingCount);

  const renderSectionContent = (widgetId: DashboardWidgetId) => {
    const dragHandle = (
      <SectionDragHandle
        widgetId={widgetId}
        layout={effectiveLayout}
        isDragging={activeDrag?.widgetId === widgetId}
        isKeyboardPickedUp={keyboardPickedUp === widgetId}
        compactGutter={widgetId === "contests"}
        onPointerDragStart={handlePointerDragStart}
        onKeyboardAction={handleKeyboardAction}
        onMenuMove={handleMenuMove}
        onResetLayout={handleReset}
      />
    );

    if (widgetId === "practice") {
      return (
        <section
          className={styles.dashOpenSection}
          aria-labelledby="dash-practice-heading"
        >
          <div className={styles.dashOpenHeader}>
            <div className={styles.dashOpenTitleGroup}>
              {dragHandle}
              <h2 className={styles.dashOpenTitle} id="dash-practice-heading">
                {user ? "Continue practicing" : "Suggested to start"}
              </h2>
            </div>
            <button
              type="button"
              className="section-action"
              onClick={() => setActiveTab("problems")}
            >
              <span>All problems</span>
              <ArrowRight size={12} aria-hidden="true" />
            </button>
          </div>

          {isLoadingCatalog && problems.length === 0 ? (
            <div className={styles.dashListSkeletons} aria-busy="true" aria-label="Loading problems">
              {Array.from({ length: 4 }).map((_, idx) => (
                <Skeleton key={idx} variant="row" />
              ))}
            </div>
          ) : practiceProblems.length > 0 ? (
            <div className={styles.dashHairlineList}>
              {practiceProblems.map((p, index) => {
                const progress = getProgress(p.id);
                const isDropdownOpen = openStatusProblemId === p.id;
                return (
                  <div
                    key={p.id}
                    className={`${styles.dashProblemRow} ${isDropdownOpen ? "dropdown-open" : ""}`}
                    data-tour-id={index === 0 ? "progress-controls" : undefined}
                    onClick={() => setSelectedProblemId(p.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedProblemId(p.id);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    title="Open problem details & notes"
                  >
                    <div className={styles.dashProblemLeft}>
                      {user ? (
                        <div
                          className="compact-status-control"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <StatusBadge
                            status={progress.status}
                            onChange={(s) => handleStatusChange(p.id, s)}
                            compact={true}
                            onOpenChange={(isOpen) =>
                              setOpenStatusProblemId(isOpen ? p.id : null)
                            }
                          />
                        </div>
                      ) : (
                        <Circle
                          size={11}
                          className={styles.dashAnonBullet}
                          aria-hidden="true"
                        />
                      )}
                      <span className={styles.dashProblemTitle}>{p.title}</span>
                    </div>

                    <div className={styles.dashProblemRight}>
                      {p.topics[0] && (
                        <span className={styles.dashProblemTopic}>{p.topics[0]}</span>
                      )}
                      {user && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          style={{ display: "inline-flex" }}
                        >
                          <RevisionBookmark
                            checked={progress.revision}
                            onChange={() => handleRevisionToggle(p.id)}
                            compact={true}
                          />
                        </div>
                      )}
                      <Tooltip label={`Open on ${p.platform}`} placement="top" inline>
                        <a
                          href={sanitizeHttpUrl(p.url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={getIconButtonClasses({ className: styles.dashRowExt })}
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`Open ${p.title} on ${p.platform}`}
                        >
                          <ExternalLink size={12} aria-hidden="true" />
                        </a>
                      </Tooltip>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className={styles.dashCompactEmpty}>
              <span>All catalog problems are completed.</span>
              <button
                type="button"
                className="section-action"
                onClick={() => setActiveTab("problems")}
              >
                Review catalog
              </button>
            </div>
          )}
        </section>
      );
    }

    if (widgetId === "revision") {
      return (
        <section
          className={styles.dashOpenSection}
          aria-labelledby="dash-revision-heading"
        >
          <div className={styles.dashOpenHeader}>
            <div className={styles.dashOpenTitleGroup}>
              {dragHandle}
              <h2 className={styles.dashOpenTitle} id="dash-revision-heading">
                Revision queue
              </h2>
              {user && (
                <Badge variant="muted-count">{revisionCount}</Badge>
              )}
            </div>

            {user && (
              <button
                type="button"
                className="section-action"
                onClick={() => setActiveTab("revision")}
              >
                <span>Open queue</span>
                <ArrowRight size={12} aria-hidden="true" />
              </button>
            )}
          </div>

          {user && revisionProblems.length > 0 ? (
            <div className={styles.dashHairlineList}>
              {revisionProblems.slice(0, 3).map((p) => {
                const progress = getProgress(p.id);
                const isDropdownOpen = openStatusProblemId === p.id;
                return (
                  <div
                    key={p.id}
                    className={`${styles.dashProblemRow} ${isDropdownOpen ? "dropdown-open" : ""}`}
                    onClick={() => setSelectedProblemId(p.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedProblemId(p.id);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    title="Inspect problem & notes"
                  >
                    <div className={styles.dashProblemLeft}>
                      <div
                        className="compact-status-control"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <StatusBadge
                          status={progress.status}
                          onChange={(s) => handleStatusChange(p.id, s)}
                          compact={true}
                          onOpenChange={(isOpen) =>
                            setOpenStatusProblemId(isOpen ? p.id : null)
                          }
                        />
                      </div>
                      <span className={styles.dashProblemTitle}>{p.title}</span>
                    </div>

                    <div className={styles.dashProblemRight}>
                      {p.topics[0] && (
                        <span className={styles.dashProblemTopic}>{p.topics[0]}</span>
                      )}
                      <Tooltip label={`Open on ${p.platform}`} placement="top" inline>
                        <a
                          href={sanitizeHttpUrl(p.url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={getIconButtonClasses({ className: styles.dashRowExt })}
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`Open ${p.title} on ${p.platform}`}
                        >
                          <ExternalLink size={12} aria-hidden="true" />
                        </a>
                      </Tooltip>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className={styles.dashCompactEmpty}>
              <span>
                {user
                  ? "No problems flagged yet. Bookmark any problem to review it here."
                  : "Sign in to bookmark tricky problems for targeted interview review."}
              </span>
            </div>
          )}
        </section>
      );
    }

    if (widgetId === "contests") {
      return (
        <ContestPreview
          contests={contestStore.contests}
          syncStatus={contestStore.syncStatus}
          loading={contestStore.loading}
          error={contestStore.error}
          nowMs={contestStore.nowMs}
          onRefresh={contestStore.refresh}
          dragHandle={dragHandle}
        />
      );
    }

    return (
      <section
        className={styles.dashTopicsBand}
        aria-labelledby="dash-topics-heading"
      >
        <div className={styles.dashTopicsHeader}>
          <div className={styles.dashOpenTitleGroup}>
            {dragHandle}
            <h2 className={styles.dashTopicsTitle} id="dash-topics-heading">
              Topics overview
            </h2>
          </div>
          <button
            type="button"
            className="section-action"
            onClick={() => setActiveTab("topics")}
          >
            <span>Explore all {topicStats.length} topics</span>
            <ArrowRight size={12} aria-hidden="true" />
          </button>
        </div>

        {isLoadingCatalog && problems.length === 0 ? (
          <div className={styles.dashTopicGrid} aria-busy="true" aria-label="Loading topics">
            {Array.from({ length: 8 }).map((_, idx) => (
              <Skeleton key={idx} variant="row" />
            ))}
          </div>
        ) : (
          <div className={styles.dashTopicGrid}>
            {visibleTopics.map((t) => {
              const pct = t.total > 0 ? Math.round((t.completed / t.total) * 100) : 0;
              return (
                <button
                  key={t.topic}
                  type="button"
                  className={styles.dashTopicRow}
                  onClick={() => selectTopicFilter(t.topic)}
                  title={`Filter problems by ${t.topic}`}
                >
                  <span className={styles.dashTopicName}>{t.topic}</span>

                  <div className={styles.dashTopicMeta}>
                    {user ? (
                      <>
                        <span className={styles.dashTopicCount}>
                          {t.completed} / {t.total}
                        </span>
                        <ProgressBar
                          value={pct}
                          height="md"
                          className={styles.dashTopicBar}
                        />
                      </>
                    ) : (
                      <>
                        <span className={styles.dashTopicCount}>{t.total} problems</span>
                        <ChevronRight
                          size={13}
                          className={styles.dashTopicChevron}
                          aria-hidden="true"
                        />
                      </>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    );
  };

  return (
    <div className="view-container">
      <div className={styles.dashboardContentShell}>
        <div className={styles.srOnly} aria-live="polite" aria-atomic="true">
          {announcement}
        </div>

        {/* Top Command Header (Fixed) */}
        <header className={styles.dashHeader}>
          <div className={styles.dashHeaderRow}>
            <div className={styles.dashHeadingStack}>
              <h1 className={styles.dashPageTitle}>Dashboard</h1>
            </div>

            <div className={styles.dashHeaderActions}>
              {!user && (
                <button
                  type="button"
                  className={styles.dashSigninBtn}
                  onClick={() => void signInWithGoogle()}
                >
                  <LogIn size={13} aria-hidden="true" />
                  <span>Sign in</span>
                </button>
              )}
              <button
                type="button"
                className={styles.dashBrowseLink}
                onClick={() => setActiveTab("problems")}
              >
                <span>Browse Problems</span>
                <ArrowRight size={13} aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>

        {/* Level 1: Open Overview Metrics Strip (Fixed) */}
        <section className={styles.dashMetricsBand} aria-label="Workspace overview metrics">
          <div className={styles.dashMetricsStrip}>
            {user ? (
              <>
                <div className={styles.dashMetricCell}>
                  <span className={styles.dashMetricLabel}>Solved</span>
                  <div className={styles.dashMetricValueRow}>
                    <span className={styles.dashMetricValue}>
                      {completedCount}
                      <span className={styles.dashMetricDenom}> / {totalProblems}</span>
                    </span>
                    {inProgressCount > 0 && (
                      <span className={styles.dashMetricAside}>{inProgressCount} active</span>
                    )}
                  </div>
                </div>

                <div className={styles.dashMetricCell}>
                  <span className={styles.dashMetricLabel}>Completion</span>
                  <div className={styles.dashMetricValueRow}>
                    <span className={styles.dashMetricValue}>{completionPercentage}%</span>
                  </div>
                  <ProgressBar
                    value={completionPercentage}
                    height="md"
                    label="Overall problem completion"
                    className="max-w-[168px] mt-[5px] self-start"
                  />
                </div>

                <div className={styles.dashMetricCell}>
                  <span className={styles.dashMetricLabel}>Revision queue</span>
                  <div className={styles.dashMetricValueRow}>
                    <span className={styles.dashMetricValue}>{revisionCount}</span>
                  </div>
                </div>

                <div className={styles.dashMetricCell}>
                  <span className={styles.dashMetricLabel}>Upcoming contests</span>
                  <div className={styles.dashMetricValueRow}>
                    <span className={styles.dashMetricValue}>{upcomingContestMetricValue}</span>
                    {!isContestLoading && contestBreakdown.liveCount > 0 && (
                      <button
                        type="button"
                        className={styles.dashMetricLiveBtn}
                        onClick={() => setActiveTab("contests", { contestStatus: "live" })}
                        title={`View ${contestBreakdown.liveCount} currently running contest${
                          contestBreakdown.liveCount === 1 ? "" : "s"
                        }`}
                        aria-label={`View ${contestBreakdown.liveCount} live contest${
                          contestBreakdown.liveCount === 1 ? "" : "s"
                        }`}
                      >
                        <span>{contestBreakdown.liveCount} live</span>
                      </button>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className={styles.dashMetricCell}>
                  <span className={styles.dashMetricLabel}>Problems</span>
                  <div className={styles.dashMetricValueRow}>
                    <span className={styles.dashMetricValue}>{totalProblems}</span>
                  </div>
                </div>

                <div className={styles.dashMetricCell}>
                  <span className={styles.dashMetricLabel}>Topics</span>
                  <div className={styles.dashMetricValueRow}>
                    <span className={styles.dashMetricValue}>{allTopics.length}</span>
                  </div>
                </div>

                <div className={styles.dashMetricCell}>
                  <span className={styles.dashMetricLabel}>Lab sessions</span>
                  <div className={styles.dashMetricValueRow}>
                    <span className={styles.dashMetricValue}>{allLabDates.length}</span>
                  </div>
                </div>

                <div className={styles.dashMetricCell}>
                  <span className={styles.dashMetricLabel}>Upcoming contests</span>
                  <div className={styles.dashMetricValueRow}>
                    <span className={styles.dashMetricValue}>{upcomingContestMetricValue}</span>
                    {!isContestLoading && contestBreakdown.liveCount > 0 && (
                      <button
                        type="button"
                        className={styles.dashMetricLiveBtn}
                        onClick={() => setActiveTab("contests", { contestStatus: "live" })}
                        title={`View ${contestBreakdown.liveCount} currently running contest${
                          contestBreakdown.liveCount === 1 ? "" : "s"
                        }`}
                        aria-label={`View ${contestBreakdown.liveCount} live contest${
                          contestBreakdown.liveCount === 1 ? "" : "s"
                        }`}
                      >
                        <span>{contestBreakdown.liveCount} live</span>
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </section>

        {/* Flat 4-Section Sortable CSS Grid Canvas (Keyed siblings never unmount!) */}
        <div
          ref={canvasRef}
          className={`${styles.dashLayoutCanvas} ${
            effectiveLayout.contestsSide === "left" && !effectiveLayout.contestsFullWidth
              ? styles.isContestsLeft
              : ""
          } ${activeDrag ? styles.isDraggingActive : ""} ${
            resizingWidgetId ? styles.isResizingActive : ""
          }`}
          style={canvasStyle}
        >
          {orderedWidgets.map((widgetId) => {
            const slot = gridStyles[widgetId];
            const isPlaceholder = activeDrag?.widgetId === widgetId;
            const isPicked = keyboardPickedUp === widgetId;
            const isResizing = resizingWidgetId === widgetId;
            const resizeEdge = getResizeEdge(widgetId, effectiveLayout);
            const isFull = isWidgetFullWidth(effectiveLayout, widgetId);
            const customWidthPct = isFull ? effectiveLayout.fullWidthPct[widgetId] : undefined;
            return (
              <div
                key={widgetId}
                ref={(el) => {
                  sectionRefs.current[widgetId] = el;
                }}
                data-widget-id={widgetId}
                className={`${styles.dashSectionShell} ${
                  slot.isTopAlignedRow ? styles.isTopAlignedRow : ""
                } ${isPlaceholder ? styles.isDragPlaceholder : ""} ${
                  isPicked ? styles.isKeyboardPicked : ""
                } ${isResizing ? styles.isResizing : ""}`}
                style={{
                  gridColumn: slot.gridColumn,
                  gridRow: slot.gridRow,
                  width: customWidthPct ? `${customWidthPct}%` : undefined,
                }}
              >
                {renderSectionContent(widgetId)}
                <Tooltip
                  label="Drag to resize · Double-click for full width"
                  placement="top"
                  disabled={Boolean(resizingWidgetId || activeDrag)}
                  inline
                >
                  <button
                    type="button"
                    className={`${styles.dashResizeHandle} ${
                      resizeEdge === "left" ? styles.isLeft : styles.isRight
                    } ${isResizing ? styles.isActive : ""}`}
                    aria-label={`Resize ${DASHBOARD_WIDGET_LABELS[widgetId]}. Use Left or Right Arrow keys to adjust width, Enter to toggle full width, Home to reset.`}
                    onPointerDown={(e) => handleResizePointerDown(widgetId, e)}
                    onKeyDown={(e) => handleResizeKeyDown(widgetId, e)}
                    onDoubleClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      captureRects();
                      const next = toggleDashboardFullWidth(dashboardLayout, widgetId);
                      if (!areDashboardLayoutsEqual(next, dashboardLayout)) {
                        setDashboardLayout(next);
                        setAnnouncement(
                          `${DASHBOARD_WIDGET_LABELS[widgetId]} ${
                            isWidgetFullWidth(next, widgetId)
                              ? "expanded to full width"
                              : "restored to column width"
                          }.`
                        );
                      }
                    }}
                  />
                </Tooltip>
              </div>
            );
          })}
        </div>

        {/* Floating Drag Overlay following the pointer */}
        {activeDrag &&
          createPortal(
            <div
              ref={dragOverlayRef}
              className={styles.dashDragOverlay}
              aria-hidden="true"
              style={{
                width: activeDrag.width,
                height: activeDrag.height,
                transform: `translate3d(${activeDrag.initialX - activeDrag.offsetX}px, ${
                  activeDrag.initialY - activeDrag.offsetY
                }px, 0)`,
              }}
            />,
            document.body
          )}
      </div>
    </div>
  );
};
