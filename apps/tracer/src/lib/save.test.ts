import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deferredSaveStorage, flushSave, takeLegacySave } from "./save";

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => {
      data.delete(k);
    },
    setItem: (k, v) => {
      data.set(k, v);
    },
  };
}

let storage: Storage;

beforeEach(() => {
  storage = memoryStorage();
  vi.stubGlobal("window", { localStorage: storage, addEventListener: vi.fn() });
  vi.stubGlobal("document", { addEventListener: vi.fn(), visibilityState: "visible" });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("deferredSaveStorage", () => {
  it("holds writes in memory until flushSave, and reads them back meanwhile", () => {
    const s = deferredSaveStorage<{ n: number }>();
    s.setItem("k", { state: { n: 1 }, version: 1 });
    s.setItem("k", { state: { n: 2 }, version: 1 });
    expect(storage.getItem("k")).toBeNull();
    expect(s.getItem("k")).toEqual({ state: { n: 2 }, version: 1 });

    flushSave();
    expect(JSON.parse(storage.getItem("k") ?? "")).toEqual({ state: { n: 2 }, version: 1 });
  });
});

describe("takeLegacySave", () => {
  it("returns an old raw save once and deletes its key", () => {
    storage.setItem("tracer:inventory", JSON.stringify([{ itemId: "onigiri", quantity: 2 }]));
    expect(takeLegacySave("tracer:inventory", "tracer:inventory-store")).toEqual([
      { itemId: "onigiri", quantity: 2 },
    ]);
    expect(storage.getItem("tracer:inventory")).toBeNull();
    expect(takeLegacySave("tracer:inventory", "tracer:inventory-store")).toBeNull();
  });

  it("drops the old save when the store already has its own", () => {
    storage.setItem("tracer:action", JSON.stringify({ type: "meal" }));
    storage.setItem("tracer:action-store", JSON.stringify({ state: { action: null } }));
    expect(takeLegacySave("tracer:action", "tracer:action-store")).toBeNull();
    expect(storage.getItem("tracer:action")).toBeNull();
  });
});
