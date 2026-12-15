import type { Npc } from "@/config/npcs";
import { isAtPoi, isInZone, npcZone } from "@/lib/pursuit";
import {
  type CharacterPosition,
  type TravelState,
  getElapsedSeconds,
  interpolateLegs,
  totalDurationSeconds,
} from "@/lib/travel";
import type { NpcPursuit } from "@/stores/pursuit-store";

export type OfflineCatch =
  // The player left the NPC's zone: it goes back to its post.
  | { kind: "return"; npcId: string; livePosition: CharacterPosition }
  // The player is safe at a POI: the NPC waits outside.
  | { kind: "wait"; npcId: string; position: CharacterPosition }
  // The player was caught in the open: a forced fight, back-dated to when it came due.
  | { kind: "confront"; npcId: string; position: CharacterPosition; startedAt: number };

export type OfflineCatchInput = {
  now: number;
  pursuits: Record<string, NpcPursuit>;
  travel: TravelState | null;
  position: CharacterPosition;
  // The NPC already being fought, if a confront was saved in progress.
  activeConfrontId?: string | undefined;
  npcs: readonly Npc[];
  // Defaults to the real zones and POIs; tests pass their own.
  inNpcZone?: (npc: Npc, pos: CharacterPosition) => boolean;
  atPoi?: (pos: CharacterPosition) => boolean;
};

const ALERTED = new Set(["pursuing", "waiting", "caught", "confronting"]);

/**
 * Resolves the chases that came due while the app was closed: an NPC that was after the player
 * may have caught them during the gap. Chases still under way are left to the live loop. Only one
 * fight can start, so only the first NPC to catch an exposed player gets one.
 */
export function planOfflineCatches(input: OfflineCatchInput): OfflineCatch[] {
  const { now, travel, npcs } = input;
  const inNpcZone =
    input.inNpcZone ??
    ((npc: Npc, pos: CharacterPosition) => {
      const zone = npcZone(npc);
      return !!zone && isInZone(pos, zone);
    });
  const atPoi = input.atPoi ?? isAtPoi;

  let playerPos = input.position;
  let stillTraveling = false;
  if (travel) {
    const elapsed = getElapsedSeconds(travel, now);
    const total = totalDurationSeconds(travel.legs);
    stillTraveling = elapsed < total;
    playerPos = interpolateLegs(travel.legs, Math.min(elapsed, total));
  }

  const catches: OfflineCatch[] = [];
  let fighting = false;
  for (const [npcId, rec] of Object.entries(input.pursuits)) {
    if (!ALERTED.has(rec.status) || npcId === input.activeConfrontId) continue;
    const npc = npcs.find((n) => n.id === npcId);
    if (!npc) continue;

    const routeEnd = rec.route
      ? rec.route.resumedAt + totalDurationSeconds(rec.route.legs) * 1000
      : now;
    if (routeEnd > now || stillTraveling) continue;

    if (!inNpcZone(npc, playerPos)) {
      catches.push({ kind: "return", npcId, livePosition: rec.livePosition });
    } else if (atPoi(playerPos)) {
      catches.push({ kind: "wait", npcId, position: playerPos });
    } else if (!fighting) {
      fighting = true;
      const playerArrival = travel
        ? travel.resumedAt + totalDurationSeconds(travel.legs) * 1000
        : routeEnd;
      catches.push({
        kind: "confront",
        npcId,
        position: playerPos,
        startedAt: Math.max(routeEnd, playerArrival),
      });
    }
  }
  return catches;
}
