import React, { useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  getFocusableElements,
  getNextFocusWrapTarget,
  isTopmostModal,
  registerOpenModal,
  unregisterOpenModal,
} from "../../utils/modalAccessibility";

export type ModalSize = "confirm" | "auth" | "notes" | "form";

export interface ModalShellProps {
  isOpen: boolean;
  onClose: () => void;
  labelledBy: string;
  describedBy?: string;
  size?: ModalSize;
  closeOnEscape?: boolean;
  closeOnBackdrop?: boolean;
  onEscape?: () => void;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  panelClassName?: string;
  children: React.ReactNode;
}

const SIZE_CLASSES: Record<ModalSize, string> = {
  confirm: "max-w-[380px]",
  auth: "max-w-[440px]",
  notes: "max-w-[460px]",
  form: "max-w-[480px]",
};

export const ModalShell: React.FC<ModalShellProps> = ({
  isOpen,
  onClose,
  labelledBy,
  describedBy,
  size = "confirm",
  closeOnEscape = true,
  closeOnBackdrop = true,
  onEscape,
  initialFocusRef,
  panelClassName = "",
  children,
}) => {
  const modalIdRef = useRef<symbol>(Symbol("modal-shell"));
  const panelRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const onEscapeRef = useRef(onEscape);

  useLayoutEffect(() => {
    onCloseRef.current = onClose;
    onEscapeRef.current = onEscape;
  });

  // Manage modal stack, scroll lock, background inert containment, initial focus, and restoration
  useEffect(() => {
    if (!isOpen) return;

    const id = modalIdRef.current;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    registerOpenModal(id);

    const panel = panelRef.current;
    if (panel) {
      const requested = initialFocusRef?.current;
      if (requested && panel.contains(requested)) {
        requested.focus();
      } else if (!panel.contains(document.activeElement)) {
        const focusables = getFocusableElements(panel);
        if (focusables.length > 0) {
          focusables[0].focus();
        } else {
          panel.focus();
        }
      }
    }

    return () => {
      unregisterOpenModal(id);
      const returnTarget = previousFocusRef.current;
      previousFocusRef.current = null;
      if (returnTarget && returnTarget.isConnected) {
        returnTarget.focus();
      }
    };
  }, [isOpen, initialFocusRef]);

  // Topmost Escape dismissal and Tab/Shift+Tab focus containment
  useEffect(() => {
    if (!isOpen) return;
    const id = modalIdRef.current;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isTopmostModal(id)) return;

      if (e.key === "Escape") {
        if (!closeOnEscape && !onEscapeRef.current) return;
        e.preventDefault();
        e.stopPropagation();
        if (onEscapeRef.current) {
          onEscapeRef.current();
        } else {
          onCloseRef.current();
        }
        return;
      }

      if (e.key === "Tab") {
        const panel = panelRef.current;
        if (!panel) return;
        const focusables = getFocusableElements(panel);
        if (focusables.length === 0) {
          e.preventDefault();
          panel.focus();
          return;
        }
        const active =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
        if (!active || !panel.contains(active)) {
          e.preventDefault();
          (e.shiftKey ? focusables[focusables.length - 1] : focusables[0]).focus();
          return;
        }
        const wrapTarget = getNextFocusWrapTarget(focusables, active, e.shiftKey);
        if (wrapTarget) {
          e.preventDefault();
          wrapTarget.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, closeOnEscape]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/55 backdrop-blur-[4px] animate-[fadeIn_var(--transition-fast)] motion-reduce:animate-none"
      onClick={closeOnBackdrop ? onClose : undefined}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`w-full max-h-[calc(100dvh-32px)] bg-elevated border border-border rounded-md shadow-lg flex flex-col overflow-hidden box-border outline-none animate-[scaleIn_var(--transition-fast)] motion-reduce:animate-none max-md:max-w-[min(100%,460px)] ${SIZE_CLASSES[size]} ${panelClassName}`.trim()}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body
  );
};
