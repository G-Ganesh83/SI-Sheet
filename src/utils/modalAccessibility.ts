/**
 * Focus management, Tab wrapping, and stacked overlay coordination for ModalShell.
 */

export const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  '[contenteditable="true"]',
].join(", ");

const activeModalStack: symbol[] = [];
let previousBodyOverflow: string | null = null;
let previousRootInert: boolean | null = null;

function isElementVisible(el: HTMLElement): boolean {
  if (el.hasAttribute("hidden")) return false;
  if (el.getAttribute("aria-hidden") === "true") return false;
  if (typeof window !== "undefined") {
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") {
      return false;
    }
  }
  return true;
}

export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const candidates = Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
  );
  return candidates.filter((el) => el.tabIndex >= 0 && isElementVisible(el));
}

export function getNextFocusWrapTarget<T>(
  focusables: readonly T[],
  activeElement: T | null,
  shiftKey: boolean
): T | null {
  if (focusables.length === 0) return null;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const currentIndex = activeElement ? focusables.indexOf(activeElement) : -1;

  if (shiftKey) {
    if (currentIndex <= 0) return last;
    return null;
  }

  if (currentIndex === -1 || currentIndex >= focusables.length - 1) {
    return first;
  }

  return null;
}

export function registerOpenModal(id: symbol): void {
  if (!activeModalStack.includes(id)) {
    activeModalStack.push(id);
  }

  if (activeModalStack.length === 1 && typeof document !== "undefined") {
    previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const rootEl = document.getElementById("root") as (HTMLElement & { inert?: boolean }) | null;
    if (rootEl && "inert" in HTMLElement.prototype) {
      previousRootInert = Boolean(rootEl.inert);
      rootEl.inert = true;
    }
  }
}

export function unregisterOpenModal(id: symbol): void {
  const idx = activeModalStack.indexOf(id);
  if (idx !== -1) {
    activeModalStack.splice(idx, 1);
  }

  if (activeModalStack.length === 0 && typeof document !== "undefined") {
    if (previousBodyOverflow !== null) {
      document.body.style.overflow = previousBodyOverflow;
      previousBodyOverflow = null;
    }

    const rootEl = document.getElementById("root") as (HTMLElement & { inert?: boolean }) | null;
    if (rootEl && "inert" in HTMLElement.prototype && previousRootInert !== null) {
      rootEl.inert = previousRootInert;
      previousRootInert = null;
    }
  }
}

export function isTopmostModal(id: symbol): boolean {
  return activeModalStack[activeModalStack.length - 1] === id;
}

export function getActiveModalCount(): number {
  return activeModalStack.length;
}
