import React, { useEffect, useRef } from "react";
import { Loader2, X } from "lucide-react";
import { IconButton, ModalShell, type ModalSize } from "../ui";

interface OverlayLoadingFallbackProps {
  variant: "modal" | "drawer";
  label: string;
  onCancel: () => void;
  modalSize?: ModalSize;
}

/**
 * Accessible loading placeholder for deferred modals and the problem drawer.
 * Prevents duplicate clicks and background interaction while chunks download
 * and restores trigger focus cleanly if cancelled before resolution.
 */
export const OverlayLoadingFallback: React.FC<OverlayLoadingFallbackProps> = ({
  variant,
  label,
  onCancel,
  modalSize = "notes",
}) => {
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (variant !== "drawer") return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        previousFocusRef.current?.focus();
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [variant, onCancel]);

  if (variant === "drawer") {
    return (
      <div
        className="drawer-overlay"
        onClick={() => {
          previousFocusRef.current?.focus();
          onCancel();
        }}
        role="dialog"
        aria-modal="true"
        aria-busy="true"
        aria-label={label}
      >
        <div className="drawer-content" onClick={(e) => e.stopPropagation()}>
          <div className="drawer-header">
            <div className="drawer-header-top">
              <div className="flex items-center gap-2 text-sm text-secondary">
                <Loader2 size={15} className="animate-spin text-muted" />
                <span>{label}</span>
              </div>
              <IconButton
                ref={closeBtnRef}
                onClick={() => {
                  previousFocusRef.current?.focus();
                  onCancel();
                }}
                aria-label={`Cancel ${label.toLowerCase()}`}
              >
                <X size={16} />
              </IconButton>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <ModalShell
      isOpen={true}
      onClose={onCancel}
      labelledBy="overlay-loading-title"
      size={modalSize}
    >
      <div className="px-4 py-[11px] border-b border-border-subtle flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Loader2 size={14} className="animate-spin text-muted" />
          <span
            id="overlay-loading-title"
            className="text-[13px] font-semibold text-primary tracking-[-0.01em]"
          >
            {label}
          </span>
        </div>
        <IconButton onClick={onCancel} aria-label={`Cancel ${label.toLowerCase()}`}>
          <X size={15} />
        </IconButton>
      </div>
      <div className="px-4 py-6 text-xs text-muted" aria-live="polite" aria-busy="true">
        Fetching module…
      </div>
    </ModalShell>
  );
};
