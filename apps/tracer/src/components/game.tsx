"use client";

import { FiltersPanel } from "@/components/filters-panel";
import { GameMap } from "@/components/game-map";
import { LoadoutPanel } from "@/components/loadout-panel";
import { LogPanel } from "@/components/log-panel";
import { ITEM_CATALOGUE } from "@/config/economy";
import { activeWeaponMight } from "@/config/equipment";
import { useCharacterDecay } from "@/hooks/use-character-decay";
import { log } from "@/lib/log";
import { useCharacterStore } from "@/stores/character-store";
import { PLAYER_ACTOR_ID, useEquipmentStore } from "@/stores/equipment-store";
import { useInventoryStore } from "@/stores/inventory-store";
import { useSelectionStore } from "@/stores/selection-store";
import { useEffect, useState } from "react";

/** The whole game: the map and its HUD. Browser-only (see the page), as it reads saved state and the clock. */
export function Game() {
  useCharacterDecay();
  const health = useCharacterStore((s) => s.health);
  const hunger = useCharacterStore((s) => s.hunger);
  const thirst = useCharacterStore((s) => s.thirst);
  const knowledge = useCharacterStore((s) => s.knowledge);
  const vigor = useCharacterStore((s) => s.vigor);
  const might = useCharacterStore((s) => s.might);
  const money = useCharacterStore((s) => s.money);
  const equipmentItems = useEquipmentStore((s) => s.items);
  const weaponMight = activeWeaponMight(equipmentItems, PLAYER_ACTOR_ID);
  const restoreStats = useCharacterStore((s) => s.restoreStats);
  const requestCharacterFocus = useSelectionStore((s) => s.requestCharacterFocus);
  const [characterSelected, setCharacterSelected] = useState(false);
  const [inventoryExpanded, setInventoryExpanded] = useState(false);
  const inventory = useInventoryStore((s) => s.items);
  const removeFromInventory = useInventoryStore((s) => s.remove);
  const [time, setTime] = useState(() => new Date().toLocaleTimeString());

  const itemMap = Object.fromEntries(ITEM_CATALOGUE.map((i) => [i.id, i]));

  useEffect(() => {
    const id = setInterval(() => setTime(new Date().toLocaleTimeString()), 1000);
    return () => clearInterval(id);
  }, []);

  const isCritical = hunger === 0 || thirst === 0;

  function handleConsume(itemId: string) {
    const item = itemMap[itemId];
    if (!item) return;
    removeFromInventory(itemId);
    const before = useCharacterStore.getState();
    restoreStats(item.hungerRestore, item.thirstRestore);
    const after = useCharacterStore.getState();
    const gains = [
      after.hunger - before.hunger >= 1
        ? `+${Math.round(after.hunger - before.hunger)} hunger`
        : null,
      after.thirst - before.thirst >= 1
        ? `+${Math.round(after.thirst - before.thirst)} thirst`
        : null,
    ].filter(Boolean);
    const segments = [`Consumed ${item.name}`];
    if (gains.length) segments.push(gains.join(", "));
    log({ category: "consume", message: segments.join(" · ") });
  }

  return (
    <div className="relative w-full h-screen overflow-hidden">
      <GameMap characterSelected={characterSelected} />

      {/* In-game time */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 z-10 px-4 py-1.5 rounded-control bg-(--hud-glass)/90 backdrop-blur-sm border border-(--hud-glass-strong)">
        <p className="text-xs font-medium tabular-nums text-(--hud-text)">{time}</p>
      </div>

      {/* Filters panel (top-right, below app header) */}
      <div className="absolute top-20 right-4 z-10 w-56">
        <FiltersPanel />
      </div>

      {/* Bottom-left panel stack */}
      <div className="absolute bottom-20 left-4 z-10 flex flex-col gap-2 w-56">
        {/* Inventory panel */}
        <button
          type="button"
          className="rounded-card bg-(--hud-glass)/90 backdrop-blur-sm border border-(--error) cursor-pointer select-none text-left w-full"
          onClick={() => setInventoryExpanded((v) => !v)}
        >
          <div className="flex items-center justify-between p-4">
            <p className="text-xs font-semibold text-(--hud-text-muted) uppercase tracking-wider">
              🎒 Inventory
            </p>
          </div>

          {inventoryExpanded && (
            <div className="px-4 pb-4 flex flex-col gap-2">
              {inventory.length === 0 ? (
                <p className="text-xs text-(--hud-text-muted) italic">Nothing here</p>
              ) : (
                inventory.map((entry) => {
                  const item = itemMap[entry.itemId];
                  if (!item) return null;
                  return (
                    <div key={entry.itemId} className="flex items-center justify-between">
                      <span className="text-xs text-(--hud-text)">
                        {item.emoji} {item.name}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleConsume(entry.itemId);
                        }}
                        className="text-xs text-(--hud-text-muted) hover:text-(--hud-ink) tabular-nums transition-colors"
                      >
                        ×{entry.quantity}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </button>

        {/* Character panel */}
        <button
          type="button"
          className="rounded-card bg-(--hud-glass)/90 backdrop-blur-sm border border-(--error) cursor-pointer select-none text-left w-full"
          onClick={() => {
            setCharacterSelected((v) => !v);
            requestCharacterFocus();
          }}
        >
          <div className="flex items-center justify-between p-4">
            <p className="text-xs font-semibold text-(--hud-text-muted) uppercase tracking-wider">
              Character
            </p>
            {isCritical && !characterSelected && (
              <span className="w-2 h-2 rounded-full bg-(--hud-alert)" />
            )}
          </div>

          {characterSelected && (
            <div className="px-4 pb-4 flex flex-col gap-2">
              <StatRow label="❤️ Health" value={`${Math.floor(health)}`} />
              <StatRow label="🍚 Hunger" value={`${Math.floor(hunger)}`} critical={hunger === 0} />
              <StatRow label="💧 Thirst" value={`${Math.floor(thirst)}`} critical={thirst === 0} />
              <StatRow label="📚 Knowledge" value={`${knowledge}`} />
              <StatRow label="🛡️ Vigor" value={`${vigor}`} />
              <StatRow
                label="👊 Might"
                value={weaponMight > 0 ? `${might} (+${weaponMight})` : `${might}`}
              />
              <StatRow label="💴 Money" value={`¥${money.toLocaleString()}`} />
            </div>
          )}
        </button>

        <LoadoutPanel />
      </div>

      {/* Bottom-right: activity log */}
      <div className="absolute bottom-20 right-4 z-10 w-56">
        <LogPanel />
      </div>
    </div>
  );
}

function StatRow({
  label,
  value,
  critical,
}: {
  label: string;
  value: string;
  critical?: boolean;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-xs text-(--hud-text-muted)">{label}</span>
      <span
        className={`text-xs font-medium tabular-nums ${critical ? "text-(--error)" : "text-(--hud-text)"}`}
      >
        {value}
      </span>
    </div>
  );
}
