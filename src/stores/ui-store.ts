import { create } from "zustand";

export type ToastType = "success" | "error" | "info";

export interface ToastItem {
  id: string;
  type: ToastType;
  message: string;
}

interface AddToastInput {
  type: ToastType;
  message: string;
  durationMs?: number;
}

interface UiState {
  toasts: ToastItem[];
  addToast: (input: AddToastInput) => string;
  dismissToast: (id: string) => void;
  clearToasts: () => void;
}

const MAX_VISIBLE_TOASTS = 5;
const pendingTimers = new Map<string, ReturnType<typeof setTimeout>>();

function clearPendingTimer(id: string) {
  const timer = pendingTimers.get(id);
  if (timer) {
    clearTimeout(timer);
    pendingTimers.delete(id);
  }
}

export const useUiStore = create<UiState>()((set, get) => ({
  toasts: [],

  addToast: ({ type, message, durationMs = 4000 }) => {
    const id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `toast-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    set((state) => {
      const next = [...state.toasts, { id, type, message }];
      if (next.length > MAX_VISIBLE_TOASTS) {
        const dropped = next.slice(0, next.length - MAX_VISIBLE_TOASTS);
        for (const item of dropped) {
          clearPendingTimer(item.id);
        }
        return { toasts: next.slice(-MAX_VISIBLE_TOASTS) };
      }
      return { toasts: next };
    });

    if (durationMs > 0) {
      const timer = setTimeout(() => {
        pendingTimers.delete(id);
        get().dismissToast(id);
      }, durationMs);
      pendingTimers.set(id, timer);
    }

    return id;
  },

  dismissToast: (id) => {
    clearPendingTimer(id);
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    }));
  },

  clearToasts: () => {
    for (const timer of pendingTimers.values()) {
      clearTimeout(timer);
    }
    pendingTimers.clear();
    set({ toasts: [] });
  },
}));
