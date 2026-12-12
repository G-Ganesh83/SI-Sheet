import React, { useEffect } from "react";
import { createPortal } from "react-dom";

export type ModalSize = "confirm" | "auth" | "notes" | "form";

export interface ModalShellProps {
  isOpen: boolean;
  onClose: () => void;
  labelledBy: string;
  size?: ModalSize;
  closeOnEscape?: boolean;
  closeOnBackdrop?: boolean;
  panelClassName?: string;
  children: React.ReactNode;
}

const SIZE_CLASSES: Record<ModalSize, string> = {
  confirm: "max-w-[380px]",
  auth: "max-w-[440px]",
  notes: "max-w-[460px]",
  form: "max-w-[480px] max-h-[90vh]",
};

export const ModalShell: React.FC<ModalShellProps> = ({
  isOpen,
  onClose,
  labelledBy,
  size = "confirm",
  closeOnEscape = true,
  closeOnBackdrop = true,
  panelClassName = "",
  children,
}) => {
  useEffect(() => {
    if (!isOpen || !closeOnEscape) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, closeOnEscape, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/55 backdrop-blur-[4px] animate-[fadeIn_var(--transition-fast)] motion-reduce:animate-none"
      onClick={closeOnBackdrop ? onClose : undefined}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
    >
      <div
        className={`w-full bg-elevated border border-border rounded-md shadow-lg flex flex-col overflow-hidden box-border animate-[scaleIn_var(--transition-fast)] motion-reduce:animate-none max-md:max-w-[min(100%,460px)] ${SIZE_CLASSES[size]} ${panelClassName}`.trim()}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body
  );
};
