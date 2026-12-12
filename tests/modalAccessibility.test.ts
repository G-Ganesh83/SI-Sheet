import assert from "node:assert/strict";
import {
  FOCUSABLE_SELECTOR,
  getActiveModalCount,
  getFocusableElements,
  getNextFocusWrapTarget,
  isTopmostModal,
  registerOpenModal,
  unregisterOpenModal,
} from "../src/utils/modalAccessibility";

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

runTest("Stacked modal registry tracks topmost modal accurately across nested open/close", () => {
  const first = Symbol("first-modal");
  const second = Symbol("second-modal");

  assert.equal(getActiveModalCount(), 0);

  registerOpenModal(first);
  assert.equal(getActiveModalCount(), 1);
  assert.equal(isTopmostModal(first), true);

  registerOpenModal(second);
  assert.equal(getActiveModalCount(), 2);
  assert.equal(isTopmostModal(first), false);
  assert.equal(isTopmostModal(second), true);

  // Idempotent re-registering should not duplicate stack entries
  registerOpenModal(second);
  assert.equal(getActiveModalCount(), 2);

  unregisterOpenModal(second);
  assert.equal(getActiveModalCount(), 1);
  assert.equal(isTopmostModal(first), true);

  unregisterOpenModal(first);
  assert.equal(getActiveModalCount(), 0);
  assert.equal(isTopmostModal(first), false);
});

runTest("getNextFocusWrapTarget wraps Tab and Shift+Tab cleanly within focusable ring", () => {
  const controls = ["closeBtn", "cancelBtn", "confirmBtn"] as const;

  // Forward Tab on last element wraps to first
  assert.equal(getNextFocusWrapTarget(controls, "confirmBtn", false), "closeBtn");
  // Forward Tab in middle allows normal browser progression
  assert.equal(getNextFocusWrapTarget(controls, "closeBtn", false), null);
  assert.equal(getNextFocusWrapTarget(controls, "cancelBtn", false), null);
  // Forward Tab when focus escaped outside ring focuses first
  assert.equal(getNextFocusWrapTarget(controls, null, false), "closeBtn");

  // Shift+Tab on first element wraps to last
  assert.equal(getNextFocusWrapTarget(controls, "closeBtn", true), "confirmBtn");
  // Shift+Tab in middle allows normal progression
  assert.equal(getNextFocusWrapTarget(controls, "confirmBtn", true), null);
  // Shift+Tab when focus is not in ring focuses last
  assert.equal(getNextFocusWrapTarget(controls, null, true), "confirmBtn");

  // Empty ring returns null cleanly
  assert.equal(getNextFocusWrapTarget([], null, false), null);
});

runTest("getFocusableElements filters out disabled, hidden, aria-hidden, and negative tabindex controls", () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = undefined;

  try {
    const visibleBtn = {
      tabIndex: 0,
      hasAttribute: () => false,
      getAttribute: () => null,
    } as unknown as HTMLElement;
    const hiddenAttrBtn = {
      tabIndex: 0,
      hasAttribute: (attr: string) => attr === "hidden",
      getAttribute: () => null,
    } as unknown as HTMLElement;
    const ariaHiddenBtn = {
      tabIndex: 0,
      hasAttribute: () => false,
      getAttribute: (attr: string) => (attr === "aria-hidden" ? "true" : null),
    } as unknown as HTMLElement;
    const negativeTabBtn = {
      tabIndex: -1,
      hasAttribute: () => false,
      getAttribute: () => null,
    } as unknown as HTMLElement;

    let capturedSelector = "";
    const fakeContainer = {
      querySelectorAll: (selector: string) => {
        capturedSelector = selector;
        return [visibleBtn, hiddenAttrBtn, ariaHiddenBtn, negativeTabBtn];
      },
    } as unknown as HTMLElement;

    const result = getFocusableElements(fakeContainer);
    assert.equal(capturedSelector, FOCUSABLE_SELECTOR);
    assert.deepEqual(result, [visibleBtn]);
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});
