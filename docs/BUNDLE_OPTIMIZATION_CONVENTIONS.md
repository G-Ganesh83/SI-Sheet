# SI Sheet — JavaScript Bundle & Code-Splitting Conventions

This document defines the bundle architecture and lazy-loading conventions for SI Sheet on React 19, TypeScript 6, and Vite 8 (Rolldown).

---

## 1. Eager vs. Lazy Boundaries

| Boundary | Strategy | Rationale |
| :--- | :--- | :--- |
| **App Shell & Default Route** (`AppLayout`, `Sidebar`, `DashboardView`, `AuthContext`, `TrackerContext`, `LoadingScreen`) | **Eager** | Required on initial `/` paint; keeping `DashboardView` eager avoids an extra route-chunk waterfall on entry. |
| **Small Critical Auth Dialogs** (`AuthPromptModal`, `SignOutConfirmModal`) | **Eager** (conditionally mounted) | Small (~1.2–3.4 kB min) and triggered across core controls; eager loading guarantees instant feedback and offline sign-out reliability. |
| **Footer Telemetry** (`src/services/footerTelemetry.ts`) | **Eager** (~0.37 kB min) | Invoked during outbound link navigation; keeping it eager avoids dynamic-import latency or dropped events while keeping `adminService.ts` out of the shell. |
| **Secondary & Admin Routes** (`ProblemsView`, `TopicsView`, `LabsView`, `RevisionView`, `ContestsView`, `ImportView`, `UsersView`, `FooterClicksView`) | **Lazy (`lazyWithRetry`)** | Keeps filtering, selectors, problem tables, `importer.ts` (901 lines), and `adminService.ts` out of initial `/` startup. |
| **Heavy / Conditional Overlays** (`ProblemDrawer`, `NotesModal`, `EditProblemModal`, `GuidedTour`) | **Lazy (`lazyWithRetry`)** | Loaded only on drawer open, notes/admin edit action, first-time logged-out onboarding, or Quick Guide replay. |
| **Vendor Chunks** (`vite.config.ts`) | **Split (`vendor-react`, `vendor-supabase`)** | Separates stable framework/auth packages (`react`, `react-dom`, `scheduler`, `@supabase/*`) from application code without changing runtime behavior. |

---

## 2. Route Loading, Scroll Restoration, and Preloading

- **Central Route Registry**: Declare all lazy route and overlay loaders at module scope in `src/routes/routeRegistry.tsx` using `lazyWithRetry`. Never call `React.lazy(...)` inside a render function.
- **Shell Preservation**: Route switching suspends inside `AppContent` via `RouteViewFallback` (`data-route-fallback="true"`), keeping `Sidebar` and `AppLayout` mounted without flashing `LoadingScreen`.
- **Scroll Restoration Synchronization**: `TrackerContext` queries `.view-container:not([data-route-fallback="true"])` and defers scroll restoration + listener attachment until `RouteContentReady` confirms the target route view has actually committed in the DOM.
- **Admin Route Gate**: `AppContent` holds admin routes behind `RouteViewFallback` while `isAuthLoading || !isAdmin` so unauthorized visitors never download admin chunks.
- **Intent Preloading**: Sidebar and mobile nav items call `preloadRoute(tab)` on `onMouseEnter` / `onFocus`. Preloading memoizes per tab, swallows transient failures, and skips when `navigator.connection?.saveData` is `true` or `effectiveType` is `2g` / `slow-2g`.

---

## 3. Error Recovery & Unsaved State Safety

- Wrap every lazy route in `RouteErrorBoundary` (`resetKey={activeTab}`) and every lazy modal/drawer in `<RouteErrorBoundary compact onDismiss={...}>` so a failed overlay chunk never tears down the parent table or unsaved form.
- Lazy loaders register with `registerChunkRetryReset` (`src/utils/chunkRecovery.ts`), allowing "Try again" or leaving a failed tab to issue a fresh `import()` without triggering React Suspense infinite retry loops.
- **Never auto-reload silently on chunk failure**: `trySafeChunkReload` is triggered only by explicit user click and enforces a 30s `sessionStorage` cooldown (`si-sheet:chunk-reload-ts`, degrading gracefully if storage is restricted) so unsaved notes, import drafts, or admin edits are never silently lost.

---

## 4. Guardrails Against Re-Coupling the Entry Bundle

- **Never import heavy feature/admin modules from core contexts or the shell**: Keep lightweight helpers (`src/utils/problemNormalize.ts`, `src/services/footerTelemetry.ts`) separate from heavy workflows (`src/data/importer.ts`, `src/services/adminService.ts`).
- **Keep dev-only checks dynamic**: Load dataset validation (`src/data/validator.ts`) dynamically inside `if (import.meta.env.DEV)` so Vite dead-code eliminates it in production.
- **Verify changes against production builds**: Check both **initial `/` JS** (entry + `<link rel="modulepreload">` chunks) and **total emitted JS** via `npm run build` (`tsc -b && vite build`), and verify with `vite preview` + DevTools network/timing checks separating cold-cache and warm-cache runs.
