# SI Sheet — Frontend Styling & UI Engineering Conventions

This document defines the styling architecture and component conventions established across Phases 0–5 on top of React, TypeScript, Vite 8, Tailwind CSS v4, CSS Modules, and centralized CSS custom properties.

---

## 1. Styling Layer Responsibilities

| Layer | Where it lives | When to use |
| --- | --- | --- |
| **Design Tokens** | `src/styles/tokens.css` (`:root`, `[data-theme="light"]`), bridged via `@theme` / `@theme inline` in `src/index.css` | All colors, surfaces, borders, text hierarchy, typography, spacing rhythm, radii, elevation, and transitions. |
| **Tailwind CSS v4** | Utility classes in TSX (`src/components/**`) | Standard component layout (flex/grid), typography, spacing, forms, buttons, icon buttons, badges, empty states, modals, and responsive tweaks (`max-md:`). |
| **CSS Modules** | Co-located `*.module.css` | Complex components with non-trivial state/container rules, drag-and-drop overlays, container queries, sticky/fixed-layout tables, or specialized animations. |
| **Global CSS** | `src/styles/*.css` (`layer(base)` / `layer(components)`) | Application-wide resets, `@font-face`, shared `.view-container`/`.view-header` layout, cross-cutting interaction keyframes, `.is-theme-transitioning` fallbacks, and remaining domain CSS (`contests.css`, `admin.css`, `modals.css` drawer, `forms.css` popovers/import). |

### CSS Modules Retained
- `Sidebar.module.css` — Floating charcoal rail, synchronized icon/label grid, collapsed width transitions.
- `AppLayout.module.css` — Viewport shell, mobile fixed header and bottom navigation bar.
- `DashboardView.module.css` — 62:38 grid canvas, drag handles, resize handles, drag overlay, `@container` rules.
- `ContestPreview.module.css` — `@container contest-panel` responsive featured card and agenda rows.
- `ProgressSelector.module.css` — Equal-height Topics & Labs flat selector grid and selected track contrast tokens.
- `ProblemTable.module.css` — Fixed-layout table (`table-layout: fixed`), sticky headers, alternating rows, compact density, and mobile card transforms.
- `LoadingScreen.module.css` — Metallic `silverShimmer` gradient sweep text animation.

---

## 2. Cascade Rules & Preflight Exclusion

1. **Cascade layers** are declared in `src/index.css`:
   `@layer theme, base, components, utilities;`
2. **Tailwind Preflight is excluded** (`tailwindcss/theme.css` + `tailwindcss/utilities.css` only) so existing semantic headings, buttons, tables, and form resets in `src/styles/base.css` (`layer(base)`) remain intact.
3. **Unlayered CSS Modules beat `@layer utilities`** for normal declarations, while `!important` inside earlier layers (`animations.css` reduced-motion guards) retains precedence over later layers. Never resolve specificity issues by escalating `!important` across utilities.
4. Keep Tailwind class strings **static and statically discoverable** (no runtime string concatenation of partial class names like `` `text-${color}` ``).

---

## 3. Semantic Design Tokens

- **Always consume semantic tokens**, never raw hex or `rgba(...)` values in components or feature stylesheets.
- Dark mode is `:root` default; light mode overrides variables under `[data-theme="light"]`. Do not create a second theme system or duplicate color palettes in JS.
- Error & destructive alerts use `--accent` / `--accent-text` / `--accent-subtle` / `--accent-border` (crimson red in both themes), while progress/completion states use `--status-completed*` (green) and warnings use `--status-in-progress*` (amber).
- Avoid circular `@theme inline` custom properties: theme-invariant font/type/radius literals belong in `@theme`, while `[data-theme="light"]`-reactive colors, spacing, and `--elevation-*` shadows map in `@theme inline`.

---

## 4. Reusable UI Primitives (`src/components/ui/`)

Always reuse or extend these primitives before creating one-off JSX or CSS classes:

- **`Button`** (`variant="primary" | "secondary"`, `size="default" | "sm"`, forwards `ref`, defaults `type="button"`).
- **`IconButton`** (`tone="muted" | "secondary"`, optional `tooltip`, `tooltipPlacement`, forwards `ref`, defaults `type="button"`). Must always carry an `aria-label`.
- **`getButtonClasses` / `getIconButtonClasses`** (`buttonStyles.ts`): use on external `<a target="_blank">` links that visually match `Button` or `IconButton` while preserving native anchor semantics.
- **`Badge`** (`variant="count" | "muted-count" | "pill" | "pill-muted" | "subtle"`). Keep stateful domain selectors like `StatusBadge` and `RevisionBookmark` separate.
- **`ProgressBar`** (`value`, `height="sm" | "md"`, optional `label` for `role="progressbar"` semantics; clamps `0–100` safely for non-finite inputs and renders `<span>` so it is valid inside `<button>`).
- **`EmptyState`** (`variant="default" | "card"`, `iconVariant="plain" | "box" | "accent-box"`, `titleAs="h2" | "h3" | "span"`).
- **`Tooltip`** (`placement="right" | "top" | "bottom"`, `inline`, viewport-clamped portal, Escape/scroll dismissal, `aria-describedby`).
- **`ModalShell`** (`size="confirm" | "auth" | "notes" | "form"`, portal to `document.body`, Escape/backdrop control, stacked modal tracking, Tab/Shift+Tab focus containment, background `#root` `inert`, body scroll lock, focus restoration on close/unmount).
- **`FormField` + `FIELD_INPUT_CLASS` / `FIELD_SELECT_CLASS`**: labeled inputs with optional helper hints.
- **`Skeleton`** (`variant="row" | "card"`).

---

## 5. Accessibility & Responsive Rules

- All modals using `ModalShell` that guard unsaved drafts (`NotesModal`) must pass `onEscape` / `onClose` handlers to trigger confirmation rather than discarding silently.
- Use `max-md:` (`< 768px`) for standard Tailwind responsive adaptations and `@container` queries inside CSS Modules where layout responds to panel width (e.g., Dashboard resize / Contest panel).
- When retiring legacy global CSS rules, verify **all** JSX callers, dynamic expressions, portal elements, `animations.css`, `responsive.css`, and CSS Module `:global(...)` hooks before deleting selectors.
