import React from "react";
import type { ViewTab } from "../types/tracker";
import {
  bumpChunkRetryEpoch,
  registerChunkRetryReset,
  shouldSkipPrefetch,
} from "../utils/chunkRecovery";

type LazyModule<P extends object> = Promise<{ default: React.ComponentType<P> }>;

/**
 * Creates a module-scope React.lazy wrapper that keeps a stable lazy handle
 * during React Suspense error propagation and swaps to a fresh handle outside
 * render when chunkRetryEpoch advances (user Retry or leaving a failed route).
 */
export function lazyWithRetry<P extends object>(importer: () => LazyModule<P>): React.FC<P> {
  let hasFailed = false;

  const load = (): LazyModule<P> =>
    importer().catch((err) => {
      hasFailed = true;
      throw err;
    });

  let LazyComponent: React.LazyExoticComponent<React.ComponentType<P>> =
    React.lazy<React.ComponentType<P>>(load);

  registerChunkRetryReset(() => {
    if (hasFailed) {
      hasFailed = false;
      LazyComponent = React.lazy<React.ComponentType<P>>(load);
    }
  });

  const RetryableLazy: React.FC<P> = (props) => <LazyComponent {...props} />;
  return RetryableLazy;
}

export { bumpChunkRetryEpoch };

const loadProblemsView = () =>
  import("../components/problems/ProblemsView").then((m) => ({ default: m.ProblemsView }));
const loadTopicsView = () =>
  import("../components/topics/TopicsView").then((m) => ({ default: m.TopicsView }));
const loadLabsView = () =>
  import("../components/labs/LabsView").then((m) => ({ default: m.LabsView }));
const loadRevisionView = () =>
  import("../components/revision/RevisionView").then((m) => ({ default: m.RevisionView }));
const loadContestsView = () =>
  import("../components/contests/ContestsView").then((m) => ({ default: m.ContestsView }));
const loadImportView = () =>
  import("../components/import/ImportView").then((m) => ({ default: m.ImportView }));
const loadUsersView = () =>
  import("../components/admin/UsersView").then((m) => ({ default: m.UsersView }));
const loadFooterClicksView = () =>
  import("../components/admin/FooterClicksView").then((m) => ({ default: m.FooterClicksView }));

export const LazyProblemsView = lazyWithRetry(loadProblemsView);
export const LazyTopicsView = lazyWithRetry(loadTopicsView);
export const LazyLabsView = lazyWithRetry(loadLabsView);
export const LazyRevisionView = lazyWithRetry(loadRevisionView);
export const LazyContestsView = lazyWithRetry(loadContestsView);
export const LazyImportView = lazyWithRetry(loadImportView);
export const LazyUsersView = lazyWithRetry(loadUsersView);
export const LazyFooterClicksView = lazyWithRetry(loadFooterClicksView);

const loadProblemDrawer = () =>
  import("../components/common/ProblemDrawer").then((m) => ({ default: m.ProblemDrawer }));
const loadNotesModal = () =>
  import("../components/common/NotesPopover").then((m) => ({ default: m.NotesModal }));
const loadEditProblemModal = () =>
  import("../components/admin/EditProblemModal").then((m) => ({ default: m.EditProblemModal }));
const loadGuidedTour = () =>
  import("../components/onboarding/GuidedTour").then((m) => ({ default: m.GuidedTour }));

export const LazyProblemDrawer = lazyWithRetry(loadProblemDrawer);
export const LazyNotesModal = lazyWithRetry(loadNotesModal);
export const LazyEditProblemModal = lazyWithRetry(loadEditProblemModal);
export const LazyGuidedTour = lazyWithRetry(loadGuidedTour);

const ROUTE_PRELOADERS: Partial<Record<ViewTab, () => Promise<unknown>>> = {
  problems: loadProblemsView,
  topics: loadTopicsView,
  labs: loadLabsView,
  revision: loadRevisionView,
  contests: loadContestsView,
  import: loadImportView,
  users: loadUsersView,
  "footer-clicks": loadFooterClicksView,
};

const preloadedTabs = new Set<ViewTab>();

/**
 * Intent-based route preloader for navigation hover/focus.
 * Memoizes per route and skips constrained/Save-Data connections.
 */
export function preloadRoute(tab: ViewTab): void {
  if (tab === "dashboard" || preloadedTabs.has(tab) || shouldSkipPrefetch()) {
    return;
  }
  const loader = ROUTE_PRELOADERS[tab];
  if (!loader) return;
  preloadedTabs.add(tab);
  void loader().catch(() => {
    // Allow future hover or real navigation to retry after transient errors.
    preloadedTabs.delete(tab);
  });
}
