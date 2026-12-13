import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { IconButton } from "../ui";
import { subscribeToasts, type ToastMessage } from "../../utils/toastBus";

export type { ToastMessage };

export const ToastHost: React.FC = () => {
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    return subscribeToasts((next) => setToast(next));
  }, []);

  const handleClose = useCallback(() => setToast(null), []);
  return <Toast toast={toast} onClose={handleClose} />;
};

interface ToastProps {
  toast: ToastMessage | null;
  onClose: () => void;
}

export const Toast: React.FC<ToastProps> = ({ toast, onClose }) => {
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      onClose();
    }, 4000);
    return () => clearTimeout(timer);
  }, [toast, onClose]);

  if (!toast) return null;

  const containerTone =
    toast.type === "error"
      ? "border-status-not-started-border"
      : toast.type === "success"
        ? "border-status-completed-border"
        : "border-border";

  const getIcon = () => {
    switch (toast.type) {
      case "error":
        return <AlertCircle size={16} className="text-status-not-started shrink-0" />;
      case "success":
        return <CheckCircle2 size={16} className="text-status-completed shrink-0" />;
      case "info":
      default:
        return <Info size={16} className="text-accent shrink-0" />;
    }
  };

  return (
    <aside
      className={`fixed bottom-6 right-6 z-[1000] flex items-center gap-[10px] px-[14px] py-[10px] rounded-md bg-elevated border shadow-lg text-[12.5px] font-sans max-w-[380px] box-border animate-[scaleIn_160ms_cubic-bezier(0.16,1,0.3,1)] motion-reduce:animate-none max-[480px]:bottom-[calc(64px+env(safe-area-inset-bottom,10px))] max-[480px]:left-3 max-[480px]:right-3 max-[480px]:max-w-[calc(100%-24px)] ${containerTone}`}
      role="status"
      aria-live="polite"
      aria-label={toast.message}
    >
      <div className="flex items-center gap-2 flex-1">
        {getIcon()}
        <span className="text-primary font-medium leading-[1.4]">{toast.message}</span>
      </div>
      <IconButton
        className="p-[3px] hover:bg-surface-subtle"
        onClick={onClose}
        aria-label="Dismiss notification"
      >
        <X size={14} />
      </IconButton>
    </aside>
  );
};
