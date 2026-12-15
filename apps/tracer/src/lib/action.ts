import {
  CONFRONT_CONFIG,
  EXPLORE_CONFIG,
  MEAL_CONFIG,
  REST_CONFIG,
  STUDY_CONFIG,
  TRAIN_MIGHT_CONFIG,
  TRAIN_VIGOR_CONFIG,
} from "@/config/economy";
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

export type ActionParams = Omit<TimedActionState, "startedAt">;

// What starting an action needs beyond its type: the job for a shift, the station for an
// exploration, the NPC for a fight.
export type ActionInput = {
  job?: { shiftDuration: number; ratePerHour: number };
  unlocksRegionId?: RegionId;
  npcId?: string;
  forced?: boolean;
  offline?: boolean;
};

type ActionDef = {
  // Shown on the HUD while the action runs.
  busyLabel: string;
  params: (input: ActionInput) => Omit<ActionParams, "type" | "seed">;
};

// The one table of actions: how long each takes, what it costs up front and its two maxima.
export const ACTION_TABLE: Record<ActionType, ActionDef> = {
  meal: {
    busyLabel: "Eating",
    params: () => ({
      duration: MEAL_CONFIG.duration,
      prepaidCost: MEAL_CONFIG.cost,
      maxStatA: MEAL_CONFIG.maxHungerRestore,
      maxStatB: MEAL_CONFIG.maxThirstRestore,
    }),
  },
  work: {
    busyLabel: "Working",
    params: ({ job }) => ({
      duration: job?.shiftDuration ?? 0,
      prepaidCost: 0,
      maxStatA: job ? job.ratePerHour * (job.shiftDuration / 3600) : 0,
      maxStatB: 0,
    }),
  },
  explore: {
    busyLabel: "Exploring…",
    params: ({ unlocksRegionId }) => ({
      duration: EXPLORE_CONFIG.duration,
      prepaidCost: 0,
      maxStatA: 0,
      maxStatB: 0,
      ...(unlocksRegionId ? { unlocksRegionId } : {}),
    }),
  },
  study: {
    busyLabel: "Studying…",
    params: () => ({
      duration: STUDY_CONFIG.duration,
      prepaidCost: 0,
      maxStatA: STUDY_CONFIG.maxAttributeGain,
      maxStatB: 0,
    }),
  },
  "train-vigor": {
    busyLabel: "Training…",
    params: () => ({
      duration: TRAIN_VIGOR_CONFIG.duration,
      prepaidCost: TRAIN_VIGOR_CONFIG.cost,
      maxStatA: TRAIN_VIGOR_CONFIG.maxAttributeGain,
      maxStatB: 0,
    }),
  },
  "train-might": {
    busyLabel: "Training…",
    params: () => ({
      duration: TRAIN_MIGHT_CONFIG.duration,
      prepaidCost: TRAIN_MIGHT_CONFIG.cost,
      maxStatA: TRAIN_MIGHT_CONFIG.maxAttributeGain,
      maxStatB: 0,
    }),
  },
  rest: {
    busyLabel: "Resting…",
    params: () => ({
      duration: REST_CONFIG.duration,
      prepaidCost: REST_CONFIG.cost,
      maxStatA: REST_CONFIG.maxShieldRestore,
      maxStatB: REST_CONFIG.maxHealthRestore,
    }),
  },
  confront: {
    busyLabel: "Confronting…",
    params: ({ npcId, forced, offline }) => ({
      duration: CONFRONT_CONFIG.duration,
      prepaidCost: CONFRONT_CONFIG.cost,
      maxStatA: 0,
      maxStatB: 0,
      ...(npcId ? { npcId } : {}),
      ...(forced ? { forced } : {}),
      ...(offline ? { offline } : {}),
    }),
  },
};

export function actionParams(type: ActionType, input: ActionInput, seed: number): ActionParams {
  return { type, ...ACTION_TABLE[type].params(input), seed };
}
