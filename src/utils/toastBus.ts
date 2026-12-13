export interface ToastMessage {
  id: string;
  type: "error" | "success" | "info";
  message: string;
}

type ToastListener = (toast: ToastMessage) => void;
const toastListeners = new Set<ToastListener>();

export function emitToast(message: string, type: "error" | "success" | "info" = "info"): void {
  const toast: ToastMessage = {
    id: `${Date.now()}-${Math.random()}`,
    type,
    message,
  };
  for (const listener of toastListeners) {
    listener(toast);
  }
}

export function subscribeToasts(listener: ToastListener): () => void {
  toastListeners.add(listener);
  return () => {
    toastListeners.delete(listener);
  };
}
