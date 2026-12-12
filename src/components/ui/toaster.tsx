"use client";

import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

import { useUiStore, type ToastType } from "@/stores/ui-store";

function getToastStyles(type: ToastType) {
  switch (type) {
    case "success":
      return {
        container: "border-green-200 bg-green-50 text-green-900",
        icon: <CheckCircle2 className="h-5 w-5 text-green-600 shrink-0" />,
      };
    case "error":
      return {
        container: "border-red-200 bg-red-50 text-red-900",
        icon: <AlertCircle className="h-5 w-5 text-red-600 shrink-0" />,
      };
    case "info":
      return {
        container: "border-blue-200 bg-blue-50 text-blue-900",
        icon: <Info className="h-5 w-5 text-blue-600 shrink-0" />,
      };
  }
}

export function Toaster() {
  const toasts = useUiStore((state) => state.toasts);
  const dismissToast = useUiStore((state) => state.dismissToast);

  if (toasts.length === 0) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
    >
      {toasts.map((toast) => {
        const styles = getToastStyles(toast.type);
        return (
          <div
            key={toast.id}
            role="status"
            className={`flex items-start gap-3 rounded-xl border px-4 py-3 shadow-lg ${styles.container}`}
          >
            {styles.icon}
            <p className="flex-1 text-sm font-medium">{toast.message}</p>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 opacity-70 transition-opacity hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
