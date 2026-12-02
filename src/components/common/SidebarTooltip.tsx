import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface SidebarTooltipProps {
  label: string;
  disabled?: boolean;
  delayMs?: number;
  children: React.ReactNode;
}

interface TooltipCoords {
  top: number;
  left: number;
}

export const SidebarTooltip: React.FC<SidebarTooltipProps> = ({
  label,
  disabled = false,
  delayMs = 200,
  children,
}) => {
  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState<TooltipCoords | null>(null);
  const triggerRef = useRef<HTMLDivElement | null>(null);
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

    const top = Math.min(Math.max(16, rect.top + rect.height / 2), window.innerHeight - 16);
    const left = rect.right + 10;
    setCoords({ top, left });
  }, []);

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
      className="sidebar-tooltip-trigger"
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
            id={tooltipId}
            role="tooltip"
            className="sidebar-tooltip"
            style={{ top: coords.top, left: coords.left }}
          >
            <span className="sidebar-tooltip-arrow" aria-hidden="true" />
            <span className="sidebar-tooltip-label">{label}</span>
          </div>,
          document.body
        )}
    </div>
  );
};
