"use client";

import { NPCS } from "@/config/npcs";
import type { ActionInput } from "@/lib/action";
import { planOfflineCatches } from "@/lib/offline-catch";
import { useActionStore } from "@/stores/action-store";
import { usePursuitStore } from "@/stores/pursuit-store";
import { teleportTo, useTravelStore } from "@/stores/travel-store";
import { useEffect } from "react";

type BeginConfront = (type: "confront", input: ActionInput, startedAt?: number) => boolean;

// Runs once on mount, before the pursuit loop's first frame: applies the chases that came due
// while the app was closed (see planOfflineCatches).
export function useOfflineCatch(beginAction: BeginConfront): void {
  // biome-ignore lint/correctness/useExhaustiveDependencies: one-time resume pass
  useEffect(() => {
    const saved = useActionStore.getState().action;
    const { travel, position } = useTravelStore.getState();
    const pursuit = usePursuitStore.getState();
    const catches = planOfflineCatches({
      now: Date.now(),
      pursuits: pursuit.byId,
      travel,
      position,
      activeConfrontId: saved?.type === "confront" ? saved.npcId : undefined,
      npcs: NPCS,
    });

    for (const c of catches) {
      if (c.kind === "return") {
        pursuit.set(c.npcId, {
          status: "returning",
          livePosition: c.livePosition,
          route: null,
          target: null,
        });
      } else if (c.kind === "wait") {
        pursuit.set(c.npcId, {
          status: "waiting",
          livePosition: c.position,
          route: null,
          target: null,
        });
      } else {
        // Finalize the arrival (clears travel so the fight can start), then the fight.
        teleportTo(c.position);
        const started = beginAction(
          "confront",
          { npcId: c.npcId, forced: true, offline: true },
          c.startedAt
        );
        if (started) {
          pursuit.set(c.npcId, {
            status: "confronting",
            livePosition: c.position,
            route: null,
            target: null,
          });
        }
      }
    }
  }, []);
}
