import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type TooltipPlacement = "right" | "top" | "bottom";

interface SidebarTooltipProps {
  label: string;
  disabled?: boolean;
  delayMs?: number;
  placement?: TooltipPlacement;
  inline?: boolean;
  children: React.ReactNode;
}

interface TooltipCoords {
  top: number;
  left: number;
  resolvedPlacement: TooltipPlacement | "left";
}

export const SidebarTooltip: React.FC<SidebarTooltipProps> = ({
  label,
  disabled = false,
  delayMs = 220,
  placement = "right",
  inline = false,
  children,
}) => {
  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState<TooltipCoords | null>(null);
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const tooltipId = useId();

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const target = (el.firstElementChild as HTMLElement | null) ?? el;
    const rect = target.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;

    if (placement === "top" || placement === "bottom") {
      const preferBottom = placement === "bottom" || rect.top < 44;
      setCoords({
        top: preferBottom ? rect.bottom + 8 : rect.top - 8,
        left: rect.left + rect.width / 2,
        resolvedPlacement: preferBottom ? "bottom" : "top",
      });
      return;
    }

    const preferLeft = rect.right + 160 > window.innerWidth;
    setCoords({
      top: Math.min(Math.max(16, rect.top + rect.height / 2), window.innerHeight - 16),
      left: preferLeft ? rect.left - 10 : rect.right + 10,
      resolvedPlacement: preferLeft ? "left" : "right",
    });
  }, [placement]);

  // Clamp rendered tooltip cleanly inside viewport bounds
  useLayoutEffect(() => {
    if (!visible || !coords || !tooltipRef.current) return;
    const tip = tooltipRef.current;
    tip.style.top = `${coords.top}px`;
    tip.style.left = `${coords.left}px`;
    const r = tip.getBoundingClientRect();
    const pad = 8;

    let adjustedLeft = coords.left;
    let adjustedTop = coords.top;

    if (r.right > window.innerWidth - pad) {
      adjustedLeft -= r.right - (window.innerWidth - pad);
    }
    if (r.left < pad) {
      adjustedLeft += pad - r.left;
    }
    if (r.bottom > window.innerHeight - pad) {
      adjustedTop -= r.bottom - (window.innerHeight - pad);
    }
    if (r.top < pad) {
      adjustedTop += pad - r.top;
    }

    if (adjustedLeft !== coords.left) {
      tip.style.left = `${adjustedLeft}px`;
    }
    if (adjustedTop !== coords.top) {
      tip.style.top = `${adjustedTop}px`;
    }
  }, [visible, coords]);

  const hide = useCallback(() => {
    clearTimer();
    setVisible(false);
  }, [clearTimer]);

  const showWithDelay = useCallback(
    (delay: number) => {
      if (disabled) return;
      clearTimer();
      timerRef.current = window.setTimeout(() => {
        updatePosition();
        setVisible(true);
      }, delay);
    },
    [disabled, clearTimer, updatePosition]
  );

  useEffect(() => {
    if (disabled && visible) {
      queueMicrotask(() => setVisible(false));
    }
  }, [disabled, visible]);

  useEffect(() => {
    if (!visible) return;
    const handleDismiss = () => hide();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") hide();
    };
    window.addEventListener("scroll", handleDismiss, true);
    window.addEventListener("resize", handleDismiss);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("scroll", handleDismiss, true);
      window.removeEventListener("resize", handleDismiss);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [visible, hide]);

  useEffect(() => () => clearTimer(), [clearTimer]);

  return (
    <div
      ref={triggerRef}
      className={`sidebar-tooltip-trigger ${inline ? "is-inline" : ""}`}
      aria-describedby={!disabled && visible ? tooltipId : undefined}
      onPointerEnter={(e) => {
        if (e.pointerType === "touch" || disabled) return;
        showWithDelay(delayMs);
      }}
      onPointerLeave={() => hide()}
      onPointerDown={() => hide()}
      onFocus={() => {
        if (disabled) return;
        showWithDelay(0);
      }}
      onBlur={() => hide()}
    >
      {children}
      {!disabled &&
        visible &&
        coords &&
        createPortal(
          <div
            ref={tooltipRef}
            id={tooltipId}
            role="tooltip"
            className={`sidebar-tooltip is-${coords.resolvedPlacement}`}
            style={{ top: coords.top, left: coords.left }}
          >
            <span className="sidebar-tooltip-label">{label}</span>
          </div>,
          document.body
        )}
    </div>
  );
};
