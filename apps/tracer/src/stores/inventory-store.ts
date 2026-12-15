"use client";

import { type InventoryItem, addItem, removeItem } from "@/lib/inventory";
import { saveStorage, takeLegacySave } from "@/lib/save";
import { create } from "zustand";
import { persist } from "zustand/middleware";

// The inventory, shared by the shop that adds to it and the panel that shows it.
type InventoryState = {
  items: InventoryItem[];
  add: (itemId: string) => void;
  remove: (itemId: string) => void;
};

const KEY = "tracer:inventory-store";

export const useInventoryStore = create<InventoryState>()(
  persist(
    (set) => ({
      items: [],
      add: (itemId) => set((s) => ({ items: addItem(s.items, itemId) })),
      remove: (itemId) => set((s) => ({ items: removeItem(s.items, itemId) })),
    }),
    {
      name: KEY,
      version: 1,
      storage: saveStorage<Pick<InventoryState, "items">>(),
      partialize: (s) => ({ items: s.items }),
    }
  )
);

const legacy = takeLegacySave<InventoryItem[]>("tracer:inventory", KEY);
if (legacy) useInventoryStore.setState({ items: legacy });
