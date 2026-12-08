import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, ChevronLeft, ChevronRight } from "lucide-react";
import { useAuth } from "../../context/useAuth";
import { useTracker } from "../../context/useTracker";
import { loadOnboardingState, saveOnboardingState } from "../../utils/storage";

interface TourStep {
  id: string;
  title: string;
  description: string;
  targetSelector: string;
}

const AUTO_TOUR_STEPS: TourStep[] = [
  {
    id: "sign-in",
    title: "Sign in",
    description: "Sign in to track your progress, save notes and manage revisions across devices.",
    targetSelector: '[data-tour-id="signin-cta"]',
  },
  {
    id: "problems",
    title: "Problems",
    description: "Browse, search and filter coding problems.",
    targetSelector: '[data-tour-id="nav-problems"]',
  },
  {
    id: "topics-labs",
    title: "Topics and Labs",
    description: "Practice by topic or lab session.",
    targetSelector: '[data-tour-id="nav-topics-labs"]',
  },
  {
    id: "progress-controls",
    title: "Progress controls",
    description: "Mark problems as solved, save notes and plan revisions after signing in.",
    targetSelector: '[data-tour-id="progress-controls"]',
  },
];

const MANUAL_TOUR_STEPS: TourStep[] = [
  ...AUTO_TOUR_STEPS.slice(0, 3),
  {
    id: "contests",
    title: "Contests",
    description: "Discover upcoming coding contests and plan your competitive programming practice.",
    targetSelector: '[data-tour-id="nav-contests"]',
  },
  AUTO_TOUR_STEPS[3],
];

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

function findVisibleTarget(selector: string): HTMLElement | null {
  if (typeof document === "undefined") return null;
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(selector));
  for (const el of candidates) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return el;
    }
  }
  return null;
}

interface GuidedTourProps {
  ready: boolean;
}

export const GuidedTour: React.FC<GuidedTourProps> = ({ ready }) => {
  const { user, isLoading: isAuthLoading } = useAuth();
  const { manualTourTrigger, isLoadingCatalog } = useTracker();

  const [isOpen, setIsOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [isManualReplay, setIsManualReplay] = useState(false);
  const [targetRect, setTargetRect] = useState<RectBox | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ top: number; left: number; centered: boolean }>({
    top: 0,
    left: 0,
    centered: true,
  });

  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const lastManualTriggerRef = useRef(manualTourTrigger);
  const hasAutoEvaluatedRef = useRef(false);

  // Auto-start once for first-time logged-out visitors after auth, layout, and catalog are ready
  useEffect(() => {
    if (hasAutoEvaluatedRef.current) return;
    if (!ready || isAuthLoading || isLoadingCatalog) return;

    hasAutoEvaluatedRef.current = true;
    if (user) return;
    if (loadOnboardingState() !== null) return;

    const timer = window.setTimeout(() => {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      setIsManualReplay(false);
      setStepIndex(0);
      setIsOpen(true);
    }, 120);

    return () => window.clearTimeout(timer);
  }, [ready, isAuthLoading, isLoadingCatalog, user]);

  // Manual replay via Quick Guide button
  useEffect(() => {
    if (manualTourTrigger === lastManualTriggerRef.current) return;
    lastManualTriggerRef.current = manualTourTrigger;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    setIsManualReplay(true);
    setStepIndex(0);
    setIsOpen(true);
  }, [manualTourTrigger]);

  // Stop automatic onboarding immediately if user signs in
  useEffect(() => {
    if (user && isOpen && !isManualReplay) {
      saveOnboardingState("dismissed");
      queueMicrotask(() => {
        setIsOpen(false);
      });
    }
  }, [user, isOpen, isManualReplay]);

  const closeTour = useCallback((status: "completed" | "dismissed") => {
    if (!loadOnboardingState() || status === "completed") {
      saveOnboardingState(status);
    }
    setIsOpen(false);
    const prev = previousFocusRef.current;
    if (prev && typeof prev.focus === "function") {
      window.requestAnimationFrame(() => prev.focus());
    }
  }, []);

  const activeSteps = isManualReplay ? MANUAL_TOUR_STEPS : AUTO_TOUR_STEPS;
  const currentStep = activeSteps[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === activeSteps.length - 1;

  const measureTarget = useCallback(() => {
    if (!isOpen || !currentStep) return;
    const el = findVisibleTarget(currentStep.targetSelector);
    if (!el) {
      setTargetRect(null);
      return;
    }

    const rect = el.getBoundingClientRect();
    const pad = 4;
    setTargetRect({
      top: Math.max(4, rect.top - pad),
      left: Math.max(4, rect.left - pad),
      width: rect.width + pad * 2,
      height: rect.height + pad * 2,
    });
  }, [isOpen, currentStep]);

  // Scroll target gently into view if needed and track layout changes
  useLayoutEffect(() => {
    if (!isOpen || !currentStep) return;
    const el = findVisibleTarget(currentStep.targetSelector);
    if (el) {
      const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "nearest",
        inline: "nearest",
      });
    }

    const rafId = window.requestAnimationFrame(() => measureTarget());
    window.addEventListener("resize", measureTarget);
    window.addEventListener("scroll", measureTarget, true);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", measureTarget);
      window.removeEventListener("scroll", measureTarget, true);
    };
  }, [isOpen, currentStep, measureTarget]);

  // Position tooltip smartly next to spotlighted target (or center if missing)
  useLayoutEffect(() => {
    if (!isOpen) return;
    const tooltipEl = tooltipRef.current;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const tooltipW = tooltipEl ? tooltipEl.offsetWidth : Math.min(312, vw - margin * 2);
    const tooltipH = tooltipEl ? tooltipEl.offsetHeight : 168;

    if (!targetRect) {
      setTooltipPos({
        top: Math.max(margin, Math.round((vh - tooltipH) / 2)),
        left: Math.max(margin, Math.round((vw - tooltipW) / 2)),
        centered: true,
      });
      return;
    }

    const gap = 12;
    const spaceRight = vw - (targetRect.left + targetRect.width);
    const spaceBelow = vh - (targetRect.top + targetRect.height);
    const spaceAbove = targetRect.top;

    let top = margin;
    let left = margin;

    if (spaceRight >= tooltipW + gap + margin && vw > 768) {
      // Place to the right of sidebar items on desktop
      left = targetRect.left + targetRect.width + gap;
      top = Math.min(Math.max(margin, targetRect.top - 6), vh - tooltipH - margin);
    } else if (spaceBelow >= tooltipH + gap + margin) {
      // Place below target
      top = targetRect.top + targetRect.height + gap;
      left = Math.min(Math.max(margin, targetRect.left), vw - tooltipW - margin);
    } else if (spaceAbove >= tooltipH + gap + margin) {
      // Place above target (e.g. mobile bottom nav or bottom sidebar CTA)
      top = targetRect.top - tooltipH - gap;
      left = Math.min(Math.max(margin, targetRect.left), vw - tooltipW - margin);
    } else {
      // Fallback centered
      top = Math.max(margin, Math.round((vh - tooltipH) / 2));
      left = Math.max(margin, Math.round((vw - tooltipW) / 2));
    }

    setTooltipPos({ top, left, centered: false });
  }, [isOpen, targetRect, stepIndex]);

  // Focus tooltip on open and support Escape / arrow keyboard navigation
  useEffect(() => {
    if (!isOpen) return;
    tooltipRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeTour("dismissed");
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (isLast) {
          closeTour("completed");
        } else {
          setStepIndex((i) => Math.min(activeSteps.length - 1, i + 1));
        }
      } else if (e.key === "ArrowLeft" && !isFirst) {
        e.preventDefault();
        setStepIndex((i) => Math.max(0, i - 1));
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isFirst, isLast, closeTour, activeSteps.length]);

  if (!isOpen || !currentStep) return null;

  return createPortal(
    <div className="tour-layer" role="presentation">
      {/* Click-away layer */}
      <div
        className={targetRect ? "tour-click-shield" : "tour-backdrop-fallback"}
        onClick={() => closeTour("dismissed")}
        aria-hidden="true"
      />

      {/* Spotlight ring around target */}
      {targetRect && (
        <div
          className="tour-spotlight"
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
          }}
          aria-hidden="true"
        />
      )}

      {/* Compact Tooltip */}
      <div
        ref={tooltipRef}
        className="tour-tooltip"
        style={{
          top: tooltipPos.top,
          left: tooltipPos.left,
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-step-title"
        aria-describedby="tour-step-desc"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="tour-tooltip-header">
          <span className="tour-step-indicator">
            {stepIndex + 1} / {activeSteps.length}
          </span>
          <button
            type="button"
            className="btn-icon tour-close-btn"
            onClick={() => closeTour("dismissed")}
            aria-label="Close quick guide"
          >
            <X size={13} />
          </button>
        </div>

        <h3 id="tour-step-title" className="tour-tooltip-title">
          {currentStep.title}
        </h3>
        <p id="tour-step-desc" className="tour-tooltip-desc">
          {currentStep.description}
        </p>

        <div className="tour-tooltip-footer">
          {!isLast ? (
            <button
              type="button"
              className="tour-skip-btn"
              onClick={() => closeTour("dismissed")}
            >
              Skip
            </button>
          ) : (
            <span />
          )}

          <div className="tour-nav-actions">
            {!isFirst && (
              <button
                type="button"
                className="btn-secondary tour-btn-sm"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              >
                <ChevronLeft size={13} />
                <span>Back</span>
              </button>
            )}
            <button
              type="button"
              className="btn-primary tour-btn-sm"
              onClick={() => {
                if (isLast) {
                  closeTour("completed");
                } else {
                  setStepIndex((i) => Math.min(activeSteps.length - 1, i + 1));
                }
              }}
            >
              <span>{isLast ? "Finish" : "Next"}</span>
              {!isLast && <ChevronRight size={13} />}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
