import type { PersistStorage, StorageValue } from "zustand/middleware";
import { createJSONStorage } from "zustand/middleware";

// The whole game save is zustand `persist` stores in localStorage, under `tracer:*-store` keys.
// Two storages:
// - `saveStorage` writes on every change: stores that change on player actions.
// - `deferredSaveStorage` keeps the latest value in memory and writes it when the app is hidden
//   or closed, or on `flushSave()`: stores that change every animation frame (travel position,
//   NPC pursuit), so a frame never costs a localStorage write.

function browserStorage(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

export function saveStorage<S>(): PersistStorage<S> | undefined {
  return createJSONStorage<S>(() => browserStorage() as Storage);
}

const pending = new Map<string, StorageValue<unknown>>();
let listening = false;

export function flushSave(): void {
  const storage = browserStorage();
  if (!storage) return;
  for (const [name, value] of pending) {
    try {
      storage.setItem(name, JSON.stringify(value));
    } catch {
      // Quota or unavailable storage: the next flush tries again.
      continue;
    }
    pending.delete(name);
  }
}

function listen(): void {
  if (listening || typeof window === "undefined") return;
  listening = true;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushSave();
  });
  window.addEventListener("pagehide", flushSave);
}

export function deferredSaveStorage<S>(): PersistStorage<S> {
  return {
    getItem: (name) => {
      const held = pending.get(name);
      if (held) return held as StorageValue<S>;
      const raw = browserStorage()?.getItem(name);
      if (!raw) return null;
      try {
        return JSON.parse(raw) as StorageValue<S>;
      } catch {
        return null;
      }
    },
    setItem: (name, value) => {
      pending.set(name, value);
      listen();
    },
    removeItem: (name) => {
      pending.delete(name);
      browserStorage()?.removeItem(name);
    },
  };
}

/**
 * Saves from before the stores (`tracer:inventory`, `tracer:action`, `tracer:travel`,
 * `tracer:position`, `tracer:pursuit`) held raw JSON. Returns the old value once, the first time a
 * store loads without a save of its own, and deletes the old key.
 */
export function takeLegacySave<T>(legacyKey: string, storeKey: string): T | null {
  const storage = browserStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(legacyKey);
    if (raw === null) return null;
    storage.removeItem(legacyKey);
    if (storage.getItem(storeKey) !== null) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}
