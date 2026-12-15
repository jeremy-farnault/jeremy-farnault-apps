import type { Npc } from "@/config/npcs";
import type { NpcPursuit } from "@/stores/pursuit-store";
import { describe, expect, it } from "vitest";
import { type OfflineCatchInput, planOfflineCatches } from "./offline-catch";

const NOW = 1_000_000;
const HERE = { longitude: 139.7, latitude: 35.7 };
const NPC = { id: "boss" } as Npc;
const OTHER = { id: "rival" } as Npc;

function chasing(extra: Partial<NpcPursuit> = {}): NpcPursuit {
  return { status: "pursuing", livePosition: HERE, route: null, target: HERE, ...extra };
}

function plan(extra: Partial<OfflineCatchInput> = {}) {
  return planOfflineCatches({
    now: NOW,
    pursuits: { boss: chasing() },
    travel: null,
    position: HERE,
    npcs: [NPC, OTHER],
    inNpcZone: () => true,
    atPoi: () => false,
    ...extra,
  });
}

describe("planOfflineCatches", () => {
  it("a player caught in the open gets a fight, back-dated to when the chase ended", () => {
    const route = { legs: [{ coordinates: [], durationSec: 60 }], resumedAt: NOW - 120_000 };
    expect(plan({ pursuits: { boss: chasing({ route }) } })).toEqual([
      { kind: "confront", npcId: "boss", position: HERE, startedAt: NOW - 60_000 },
    ]);
  });

  it("an NPC whose player left its zone goes home; one at a POI waits outside", () => {
    expect(plan({ inNpcZone: () => false })).toEqual([
      { kind: "return", npcId: "boss", livePosition: HERE },
    ]);
    expect(plan({ atPoi: () => true })).toEqual([{ kind: "wait", npcId: "boss", position: HERE }]);
  });

  it("leaves chases still under way, idle NPCs and the fight in progress alone", () => {
    const route = { legs: [{ coordinates: [], durationSec: 600 }], resumedAt: NOW - 1000 };
    expect(plan({ pursuits: { boss: chasing({ route }) } })).toEqual([]);
    expect(plan({ pursuits: { boss: chasing({ status: "idle" }) } })).toEqual([]);
    expect(plan({ activeConfrontId: "boss" })).toEqual([]);
    const travel = {
      destinationId: "x",
      legs: [{ coordinates: [], durationSec: 600 }],
      accumulatedSeconds: 0,
      resumedAt: NOW - 1000,
    };
    expect(plan({ travel })).toEqual([]);
  });

  it("starts one fight only, when two NPCs caught the player", () => {
    const out = plan({ pursuits: { boss: chasing(), rival: chasing() } });
    expect(out.filter((c) => c.kind === "confront")).toHaveLength(1);
  });

  it("catches a player whose trip ended at the trip's end, once they arrived", () => {
    const travel = {
      destinationId: "x",
      legs: [
        {
          coordinates: [
            [139, 35],
            [140, 36],
          ] as [number, number][],
          durationSec: 60,
        },
      ],
      accumulatedSeconds: 0,
      resumedAt: NOW - 120_000,
    };
    // The NPC got there first (90 s ago); the fight starts when the player arrives (60 s ago).
    const route = { legs: [{ coordinates: [], durationSec: 30 }], resumedAt: NOW - 120_000 };
    const [c] = plan({ travel, pursuits: { boss: chasing({ route }) } });
    expect(c).toMatchObject({
      kind: "confront",
      position: { longitude: 140, latitude: 36 },
      startedAt: NOW - 60_000,
    });
  });
});
