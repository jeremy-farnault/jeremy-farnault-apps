"use client";

import { CONFRONT_CONFIG } from "@/config/economy";
import { activeWeaponMight } from "@/config/equipment";
import { REGIONS } from "@/config/game";
import { PLAYER_HOME } from "@/config/game";
import { NPCS } from "@/config/npcs";
import { ZONES } from "@/config/zones";
import { useAction } from "@/hooks/use-action";
import {
  type ActionInput,
  type ActionType,
  type TimedActionState,
  actionParams,
} from "@/lib/action";
import { log } from "@/lib/log";
import { resolveAction } from "@/lib/resolve-action";
import { newSeed } from "@/lib/rng";
import { useActionStore } from "@/stores/action-store";
import { useCharacterStore } from "@/stores/character-store";
import { PLAYER_ACTOR_ID, useEquipmentStore } from "@/stores/equipment-store";
import { usePursuitStore } from "@/stores/pursuit-store";
import { useRegionStore } from "@/stores/region-store";
import { teleportTo, useTravelStore } from "@/stores/travel-store";
import { useZoneStore } from "@/stores/zone-store";

// Applies a finished or stopped action to the stores: resolveAction decides, this writes.
function applyOutcome(finalT: number, action: TimedActionState): void {
  const character = useCharacterStore.getState();
  const npcDef = action.npcId ? NPCS.find((n) => n.id === action.npcId) : undefined;
  const zone = npcDef
    ? ZONES.find((z) => typeof z.owner === "object" && z.owner.npcId === npcDef.id)
    : undefined;

  const outcome = resolveAction({
    action,
    finalT,
    stats: {
      health: character.health,
      hunger: character.hunger,
      thirst: character.thirst,
      shield: character.shield,
      knowledge: character.knowledge,
      vigor: character.vigor,
      might: character.might,
      money: character.money,
    },
    weaponMight: activeWeaponMight(useEquipmentStore.getState().items, PLAYER_ACTOR_ID),
    discoveredRegionIds: useRegionStore.getState().discoveredRegionIds,
    ...(npcDef
      ? {
          npc: {
            id: npcDef.id,
            might: npcDef.might,
            ...(zone ? { zoneId: zone.id, zoneName: zone.name } : {}),
          },
        }
      : {}),
    regionLabel: (id) => REGIONS.find((r) => r.id === id)?.label ?? id,
  });

  useCharacterStore.setState(outcome.stats);
  if (outcome.discoverRegionId) useRegionStore.getState().discover(outcome.discoverRegionId);
  if (outcome.captureZoneId) useZoneStore.getState().capture(outcome.captureZoneId);
  for (const entry of outcome.logs) log(entry);

  if (outcome.npcResult && npcDef) {
    const pursuit = usePursuitStore.getState();
    if (outcome.npcResult.result === "won") {
      // Zone captured: the NPC leaves the map, so drop its pursuit state.
      pursuit.clear(npcDef.id);
    } else {
      // Survived or defeated: the NPC goes back to its post and can't re-detect for a while.
      pursuit.setCooldown(npcDef.id, Date.now() + CONFRONT_CONFIG.cooldownMs);
      const live = pursuit.byId[npcDef.id]?.livePosition ?? {
        longitude: npcDef.longitude,
        latitude: npcDef.latitude,
      };
      pursuit.set(npcDef.id, {
        status: "returning",
        livePosition: live,
        route: null,
        target: null,
      });
    }
  }

  if (outcome.defeated) teleportTo(PLAYER_HOME);
}

/**
 * The timed action in progress, and `beginAction`, the one way to start one: it reads the
 * action table, charges the up-front cost and seeds the dice.
 */
export function useGameAction() {
  const { action, t, startAction, stopAction } = useAction(applyOutcome);

  // `startedAt` back-dates a fight that came due while the app was closed.
  function beginAction(type: ActionType, input: ActionInput = {}, startedAt?: number): boolean {
    if (useTravelStore.getState().travel || useActionStore.getState().action) return false;
    const params = actionParams(type, input, newSeed());
    if (params.prepaidCost > 0 && !useCharacterStore.getState().spendMoney(params.prepaidCost)) {
      return false;
    }
    return startAction(params, startedAt);
  }

  return { action, t, beginAction, stopAction };
}
