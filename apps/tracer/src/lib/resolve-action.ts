import { CONFRONT_CONFIG } from "@/config/economy";
import type { RegionId } from "@/config/game";
import type { ZoneId } from "@/config/zones";
import type { TimedActionState } from "@/lib/action";
import type { ToastTone } from "@/lib/log";
import { type Rng, seededRng } from "@/lib/rng";
import {
  type ActorStats,
  applyDamage,
  pumpAttribute,
  restVitals,
  restoreVitals,
} from "@/lib/stats";
import type { LogCategory } from "@/stores/log-store";

export type ActionLog = { category: LogCategory; message: string; toast?: ToastTone };

// What the world looks like when an action ends, as far as resolving it goes.
export type ResolveInput = {
  action: TimedActionState;
  // How far it got: 1 when it ran to the end, less when the player stopped it.
  finalT: number;
  stats: ActorStats;
  // Might added by the active weapon.
  weaponMight: number;
  discoveredRegionIds: readonly RegionId[];
  // The fight's opponent, looked up by the caller from `action.npcId`.
  npc?: { id: string; might: number; zoneId?: ZoneId; zoneName?: string };
  regionLabel?: (id: RegionId) => string;
};

export type ActionOutcome = {
  stats: ActorStats;
  logs: ActionLog[];
  discoverRegionId?: RegionId;
  captureZoneId?: ZoneId;
  // A fight's result for the NPC: "won" clears its pursuit, "survived" sends it home on cooldown.
  npcResult?: { npcId: string; result: "won" | "survived" };
  // Health hit 0 in a fight: the player is dragged home.
  defeated: boolean;
};

export function formatYen(n: number): string {
  return `¥${n.toLocaleString("ja-JP")}`;
}

function gain(after: number, before: number, label: string): string | null {
  const d = Math.round(after - before);
  return after - before >= 1 ? `+${d} ${label}` : null;
}

/**
 * Resolves a finished or stopped action: the new stats and what happened, with no side effects.
 * A fight's dice come from the action's seed (or its start time, for actions saved before seeds),
 * so the same action always resolves the same way.
 */
export function resolveAction(input: ResolveInput): ActionOutcome {
  const { action, finalT, stats } = input;
  const cut = finalT < 1 ? " (cut short)" : "";
  const paid = action.prepaidCost > 0 ? `−${formatYen(action.prepaidCost)}` : null;
  const done = (
    next: ActorStats,
    logs: ActionLog[],
    extra: Partial<ActionOutcome> = {}
  ): ActionOutcome => ({ stats: next, logs, defeated: false, ...extra });

  switch (action.type) {
    case "meal": {
      const next = restoreVitals(
        stats,
        Math.floor(finalT * action.maxStatA),
        Math.floor(finalT * action.maxStatB)
      );
      const gains = [
        gain(next.hunger, stats.hunger, "hunger"),
        gain(next.thirst, stats.thirst, "thirst"),
      ].filter(Boolean);
      const segments = [`Ate a meal${cut}`, paid, gains.length ? gains.join(", ") : null];
      return done(next, [{ category: "meal", message: segments.filter(Boolean).join(" · ") }]);
    }
    case "work": {
      const earned = Math.floor(finalT * action.maxStatA);
      return done({ ...stats, money: stats.money + earned }, [
        { category: "work", message: `Worked a shift${cut} · +${formatYen(earned)}` },
      ]);
    }
    case "explore": {
      const regionId = action.unlocksRegionId;
      if (finalT < 1 || !regionId || input.discoveredRegionIds.includes(regionId)) {
        return done(stats, []);
      }
      const label = input.regionLabel?.(regionId) ?? regionId;
      return done(
        stats,
        [{ category: "discovery", message: `Discovered ${label}`, toast: "default" }],
        { discoverRegionId: regionId }
      );
    }
    case "study":
    case "train-vigor":
    case "train-might": {
      const attribute =
        action.type === "study" ? "knowledge" : action.type === "train-vigor" ? "vigor" : "might";
      const next = pumpAttribute(stats, attribute, Math.round(finalT * action.maxStatA));
      const delta = next[attribute] - stats[attribute];
      const name = { knowledge: "Knowledge", vigor: "Vigor", might: "Might" }[attribute];
      const what =
        action.type === "study"
          ? "Studied"
          : action.type === "train-vigor"
            ? "Trained at the gym"
            : "Trained at the dojo";
      const segments = [`${what}${cut}`, paid, delta > 0 ? `+${delta} ${name}` : null];
      return done(next, [
        {
          category: action.type === "study" ? "study" : "train",
          message: segments.filter(Boolean).join(" · "),
        },
      ]);
    }
    case "rest": {
      const next = restVitals(
        stats,
        Math.floor(finalT * action.maxStatA),
        Math.floor(finalT * action.maxStatB)
      );
      const gains = [
        gain(next.health, stats.health, "health"),
        gain(next.shield, stats.shield, "shield"),
      ].filter(Boolean);
      const segments = [`Rested${cut}`, gains.length ? gains.join(", ") : null];
      return done(next, [{ category: "rest", message: segments.filter(Boolean).join(" · ") }]);
    }
    case "confront":
      return resolveConfront(input, seededRng(action.seed ?? action.startedAt));
  }
}

function resolveConfront(input: ResolveInput, rng: Rng): ActionOutcome {
  const { action, finalT, stats, npc } = input;
  const prefix = action.offline ? "While away — " : "";
  const hp = (s: ActorStats) => s.health + s.shield;
  const lost = (s: ActorStats) => Math.round(hp(stats) - hp(s));

  let next = stats;
  let won = false;
  if (finalT < 1) {
    // Fled mid-fight: no roll, no capture, but not free either.
    next = applyDamage(next, CONFRONT_CONFIG.minDamage);
  } else if (npc) {
    const might = stats.might + input.weaponMight;
    won = rng() < might / (might + npc.might);
    if (won) {
      next = applyDamage(next, CONFRONT_CONFIG.minDamage);
    } else {
      const range = CONFRONT_CONFIG.maxDamage - CONFRONT_CONFIG.minDamage + 1;
      next = applyDamage(next, CONFRONT_CONFIG.minDamage + Math.floor(rng() * range));
    }
  }

  const npcResult = npc
    ? { npcId: npc.id, result: won ? ("won" as const) : ("survived" as const) }
    : undefined;

  if (won) {
    return {
      stats: next,
      logs: [
        {
          category: "confront",
          message: `${prefix}Won the fight for ${npc?.zoneName ?? "the zone"} · −${lost(next)} HP`,
          toast: "success",
        },
      ],
      ...(npc?.zoneId ? { captureZoneId: npc.zoneId } : {}),
      ...(npcResult ? { npcResult } : {}),
      defeated: false,
    };
  }

  const defeated = next.health === 0;
  const message = defeated
    ? `${prefix}Defeated — dragged back to home turf · −${lost(next)} HP`
    : finalT < 1
      ? `${prefix}Fled the fight · −${lost(next)} HP`
      : `${prefix}Lost the fight · −${lost(next)} HP`;
  return {
    stats: next,
    logs: [{ category: "confront", message, toast: "error" }],
    ...(npcResult ? { npcResult } : {}),
    defeated,
  };
}
