import { createJSONStorage, type StateStorage } from "zustand/middleware";

function createMemoryStorage(): StateStorage {
  const store = new Map<string, string>();
  return {
    getItem: (name) => store.get(name) ?? null,
    setItem: (name, value) => {
      store.set(name, value);
    },
    removeItem: (name) => {
      store.delete(name);
    },
  };
}

export function createSafeJSONStorage<T>(kind: "local" | "session") {
  const memoryStorage = createMemoryStorage();

  return createJSONStorage<T>(() => {
    if (typeof window === "undefined") {
      return memoryStorage;
    }

    try {
      return kind === "session"
        ? window.sessionStorage
        : window.localStorage;
    } catch {
      return memoryStorage;
    }
  });
}
