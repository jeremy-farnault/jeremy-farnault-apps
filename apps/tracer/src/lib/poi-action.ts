import { MEAL_CONFIG, TRAIN_MIGHT_CONFIG, TRAIN_VIGOR_CONFIG } from "@/config/economy";
import type { Poi } from "@/config/game";
import { formatYen } from "@/lib/resolve-action";

export type PoiActionKind =
  | "rest"
  | "confront"
  | "konbini"
  | "equipment-shop"
  | "meal"
  | "work"
  | "explore"
  | "study"
  | "train-vigor"
  | "train-might";

export type PoiAction = {
  kind: PoiActionKind;
  label: "Shop" | "Eat" | "Work" | "Explore" | "Study" | "Train" | "Rest" | "Confront";
  disabled?: boolean;
  hint?: string;
};

/** The button a POI's popup offers when the player stands there with nothing else going on. */
export function poiActionFor(
  poi: Poi,
  player: { money: number; knowledge: number; health: number }
): PoiAction | null {
  switch (poi.category) {
    case "home":
      return { kind: "rest", label: "Rest" };
    case "npc":
      return player.health <= 0
        ? {
            kind: "confront",
            label: "Confront",
            disabled: true,
            hint: "Health too low — rest first",
          }
        : { kind: "confront", label: "Confront" };
    case "konbini":
      return { kind: "konbini", label: "Shop" };
    case "blackmarket":
    case "garage":
      return { kind: "equipment-shop", label: "Shop" };
    case "ramen":
      return player.money >= MEAL_CONFIG.cost ? { kind: "meal", label: "Eat" } : null;
    case "work": {
      const { knowledgeThreshold, ratePerHour, shiftDuration } = poi.job;
      if (player.knowledge < knowledgeThreshold) {
        return {
          kind: "work",
          label: "Work",
          disabled: true,
          hint: `Requires Knowledge ≥ ${knowledgeThreshold}`,
        };
      }
      return { kind: "work", label: "Work", hint: formatYen(ratePerHour * (shiftDuration / 3600)) };
    }
    case "station":
      return { kind: "explore", label: "Explore" };
    case "school":
      return { kind: "study", label: "Study" };
    case "gym":
      return player.money >= TRAIN_VIGOR_CONFIG.cost
        ? { kind: "train-vigor", label: "Train" }
        : null;
    case "dojo":
      return player.money >= TRAIN_MIGHT_CONFIG.cost
        ? { kind: "train-might", label: "Train" }
        : null;
    default:
      return null;
  }
}
