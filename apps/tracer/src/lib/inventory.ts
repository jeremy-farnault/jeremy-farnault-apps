export type InventoryItem = {
  itemId: string;
  quantity: number;
};

export function addItem(items: InventoryItem[], itemId: string): InventoryItem[] {
  if (!items.some((i) => i.itemId === itemId)) return [...items, { itemId, quantity: 1 }];
  return items.map((i) => (i.itemId === itemId ? { ...i, quantity: i.quantity + 1 } : i));
}

export function removeItem(items: InventoryItem[], itemId: string): InventoryItem[] {
  return items
    .map((i) => (i.itemId === itemId ? { ...i, quantity: i.quantity - 1 } : i))
    .filter((i) => i.quantity > 0);
}
