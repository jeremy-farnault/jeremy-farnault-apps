"use client";

import { ITEM_CATALOGUE } from "@/config/economy";
import { log } from "@/lib/log";
import { formatYen } from "@/lib/resolve-action";
import { useCharacterStore } from "@/stores/character-store";
import { useInventoryStore } from "@/stores/inventory-store";

function itemEffectLabel(hungerRestore: number, thirstRestore: number): string {
  const parts: string[] = [];
  if (hungerRestore > 0) parts.push(`+${hungerRestore} hunger`);
  if (thirstRestore > 0) parts.push(`+${thirstRestore} thirst`);
  return parts.join(" · ");
}

// The konbini: buy snacks and drinks into the inventory.
export function KonbiniModal({ onClose }: { onClose: () => void }) {
  const money = useCharacterStore((s) => s.money);
  const spendMoney = useCharacterStore((s) => s.spendMoney);
  const addInventoryItem = useInventoryStore((s) => s.add);
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center">
      <div className="w-80 rounded-card bg-(--hud-glass)/95 backdrop-blur-sm border border-(--hud-glass-strong) p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-(--hud-ink)">🏪 Konbini</p>
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-(--hud-text-muted) hover:text-(--hud-ink) transition-colors"
          >
            ✕
          </button>
        </div>
        <div className="flex flex-col gap-2">
          {ITEM_CATALOGUE.map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-base">{item.emoji}</span>
                <div>
                  <p className="text-xs font-semibold text-(--hud-ink)">{item.name}</p>
                  <p className="text-xs text-(--hud-text-muted)">
                    {itemEffectLabel(item.hungerRestore, item.thirstRestore)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={money < item.price}
                onClick={() => {
                  if (spendMoney(item.price)) {
                    addInventoryItem(item.id);
                    log({
                      category: "purchase",
                      message: `Bought ${item.name} · −${formatYen(item.price)}`,
                    });
                  }
                }}
                className="shrink-0 rounded-control bg-(--hud-danger) hover:bg-(--hud-danger-hover) disabled:opacity-40 disabled:cursor-not-allowed text-(--hud-ink) text-xs font-semibold px-3 py-1 transition-colors"
              >
                ¥{item.price}
              </button>
            </div>
          ))}
        </div>
        <p className="text-xs text-(--hud-text-muted) text-right tabular-nums">
          Balance: ¥{money.toLocaleString()}
        </p>
      </div>
    </div>
  );
}
