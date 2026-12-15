import type { RegionId } from "@/config/game";

export type ActionType =
  | "meal"
  | "work"
  | "explore"
  | "study"
  | "train-vigor"
  | "train-might"
  | "rest"
  | "confront";

export type TimedActionState = {
  type: ActionType;
  startedAt: number; // wall timestamp
  duration: number; // seconds
  prepaidCost: number;
  maxStatA: number; // hunger (meal), earnings (work), attribute gain (training), or shield restore (rest)
  maxStatB: number; // thirst (meal), health restore (rest), or 0 (work / training / confront)
  unlocksRegionId?: RegionId; // explore only
  npcId?: string; // confront only — which NPC is being fought
  forced?: boolean; // confront only — true when the NPC initiated it (caught the player), false/absent for player-initiated
  offline?: boolean; // confront only — true when resolved from an offline catch (surfaced as "While away…")
  seed?: number; // the fight's dice: set when the action starts, so its outcome is fixed and replayable
};

export function getActionProgress(
  state: TimedActionState,
  now: number = Date.now()
): { elapsed: number; t: number } {
  const elapsed = (now - state.startedAt) / 1000;
  const t = Math.min(elapsed / state.duration, 1);
  return { elapsed, t };
}
