"use client";

import { type InventoryItem, addItem, loadInventory, removeItem } from "@/lib/inventory";
import { create } from "zustand";

// The inventory, shared by the shop that adds to it and the panel that shows it, so a purchase
// shows at once. Storage stays in lib/inventory.ts (same key and format as before).
type InventoryState = {
  items: InventoryItem[];
  add: (itemId: string) => void;
  remove: (itemId: string) => void;
};

export const useInventoryStore = create<InventoryState>()((set) => ({
  items: loadInventory(),
  add: (itemId) => set({ items: addItem(itemId) }),
  remove: (itemId) => set({ items: removeItem(itemId) }),
}));
