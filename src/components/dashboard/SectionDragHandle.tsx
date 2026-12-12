import React, { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowLeftRight, ArrowUp, GripVertical, Maximize2, RotateCcw } from "lucide-react";
import { SidebarTooltip } from "../common/SidebarTooltip";
import {
  areDashboardLayoutsEqual,
  DASHBOARD_WIDGET_LABELS,
  DEFAULT_DASHBOARD_LAYOUT,
  type DashboardLayoutConfig,
  type DashboardWidgetId,
} from "../../utils/dashboardLayout";
import styles from "./DashboardView.module.css";

interface SectionDragHandleProps {
  widgetId: DashboardWidgetId;
  layout: DashboardLayoutConfig;
  isDragging: boolean;
  isKeyboardPickedUp: boolean;
  compactGutter?: boolean;
  onPointerDragStart: (widgetId: DashboardWidgetId, e: React.PointerEvent<HTMLButtonElement>) => void;
  onKeyboardAction: (widgetId: DashboardWidgetId, key: string) => void;
  onMenuMove: (widgetId: DashboardWidgetId, action: "up" | "down" | "swap-side" | "full-width") => void;
  onResetLayout: () => void;
}

export const SectionDragHandle: React.FC<SectionDragHandleProps> = ({
  widgetId,
  layout,
  isDragging,
  isKeyboardPickedUp,
  compactGutter = false,
  onPointerDragStart,
  onKeyboardAction,
  onMenuMove,
  onResetLayout,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const suppressNextClickRef = useRef(false);
  const menuId = useId();

  const label = DASHBOARD_WIDGET_LABELS[widgetId];
  const isDefault = areDashboardLayoutsEqual(layout, DEFAULT_DASHBOARD_LAYOUT);

  useLayoutEffect(() => {
    if (!menuOpen || !buttonRef.current || !menuRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const menu = menuRef.current;
    const mRect = menu.getBoundingClientRect();
    const pad = 8;
    const left = Math.min(Math.max(pad, rect.left), window.innerWidth - mRect.width - pad);
    const top =
      rect.bottom + 6 + mRect.height > window.innerHeight - pad
        ? Math.max(pad, rect.top - 6 - mRect.height)
        : rect.bottom + 6;
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (buttonRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setMenuOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const inSecondary = layout.secondaryColumn.includes(widgetId);
  const isFullWidth =
    widgetId === "contests"
      ? layout.contestsFullWidth
      : layout.topFullWidth.includes(widgetId) || layout.bottomFullWidth.includes(widgetId);
  const canSwapSide = (widgetId === "contests" && !layout.contestsFullWidth) || (inSecondary && !layout.contestsFullWidth);

  return (
    <>
      <SidebarTooltip
        label="Drag to rearrange"
        placement="top"
        disabled={isDragging || menuOpen || isKeyboardPickedUp}
        inline
      >
        <button
          ref={buttonRef}
          type="button"
          className={`${styles.dashGripBtn} ${compactGutter ? styles.isCompactGutter : ""} ${
            isKeyboardPickedUp ? styles.isPickedUp : ""
          } ${menuOpen ? styles.isMenuOpen : ""}`}
          aria-label={`Drag to rearrange ${label}. Press Space or Enter to reorder with keyboard, or click for layout options.`}
          aria-pressed={isKeyboardPickedUp}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-controls={menuOpen ? menuId : undefined}
          onPointerDown={(e) => {
            if (e.button !== 0 && e.pointerType === "mouse") return;
            pointerStartRef.current = { x: e.clientX, y: e.clientY };
            suppressNextClickRef.current = false;
            onPointerDragStart(widgetId, e);
          }}
          onPointerUp={(e) => {
            if (!pointerStartRef.current) return;
            const dist = Math.hypot(
              e.clientX - pointerStartRef.current.x,
              e.clientY - pointerStartRef.current.y
            );
            if (dist >= 6) {
              suppressNextClickRef.current = true;
            }
            pointerStartRef.current = null;
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (suppressNextClickRef.current) {
              suppressNextClickRef.current = false;
              return;
            }
            setMenuOpen((prev) => !prev);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            setMenuOpen(true);
          }}
          onKeyDown={(e) => {
            if (
              e.key === " " ||
              e.key === "Enter" ||
              e.key === "ArrowUp" ||
              e.key === "ArrowDown" ||
              e.key === "ArrowLeft" ||
              e.key === "ArrowRight" ||
              e.key === "Escape"
            ) {
              e.preventDefault();
              setMenuOpen(false);
              onKeyboardAction(widgetId, e.key);
            }
          }}
        >
          <GripVertical size={14} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </SidebarTooltip>

      {menuOpen &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            className={`toolbar-popover-menu ${styles.dashHandleMenu}`}
            role="menu"
            aria-label={`${label} layout options`}
          >
            <button
              type="button"
              role="menuitem"
              className="toolbar-popover-option"
              onClick={() => {
                onMenuMove(widgetId, "up");
                setMenuOpen(false);
              }}
            >
              <span className={styles.dashHandleMenuItem}>
                <ArrowUp size={13} aria-hidden="true" />
                <span>Move up</span>
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              className="toolbar-popover-option"
              onClick={() => {
                onMenuMove(widgetId, "down");
                setMenuOpen(false);
              }}
            >
              <span className={styles.dashHandleMenuItem}>
                <ArrowDown size={13} aria-hidden="true" />
                <span>Move down</span>
              </span>
            </button>
            {canSwapSide && (
              <button
                type="button"
                role="menuitem"
                className="toolbar-popover-option"
                onClick={() => {
                  onMenuMove(widgetId, "swap-side");
                  setMenuOpen(false);
                }}
              >
                <span className={styles.dashHandleMenuItem}>
                  <ArrowLeftRight size={13} aria-hidden="true" />
                  <span>Move to opposite column</span>
                </span>
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              className="toolbar-popover-option"
              onClick={() => {
                onMenuMove(widgetId, "full-width");
                setMenuOpen(false);
              }}
            >
              <span className={styles.dashHandleMenuItem}>
                <Maximize2 size={13} aria-hidden="true" />
                <span>{isFullWidth ? "Restore column width" : "Expand full width"}</span>
              </span>
            </button>
            <div className={styles.dashHandleMenuSep} role="separator" />
            <button
              type="button"
              role="menuitem"
              className="toolbar-popover-option"
              disabled={isDefault}
              onClick={() => {
                onResetLayout();
                setMenuOpen(false);
              }}
            >
              <span className={styles.dashHandleMenuItem}>
                <RotateCcw size={13} aria-hidden="true" />
                <span>Reset layout</span>
              </span>
            </button>
          </div>,
          document.body
        )}
    </>
  );
};
