import { CONFRONT_CONFIG, MEAL_CONFIG, TRAIN_MIGHT_CONFIG } from "@/config/economy";
import { describe, expect, it } from "vitest";
import { ACTION_TABLE, type ActionType, type TimedActionState, actionParams } from "./action";
import { type ResolveInput, resolveAction } from "./resolve-action";
import type { ActorStats } from "./stats";

const STATS: ActorStats = {
  health: 100,
  hunger: 40,
  thirst: 90,
  shield: 0,
  knowledge: 10,
  vigor: 20,
  might: 5,
  money: 5000,
};

function action(type: ActionType, extra: Partial<TimedActionState> = {}): TimedActionState {
  return { ...actionParams(type, {}, 1), startedAt: 0, ...extra };
}

function resolve(
  type: ActionType,
  finalT: number,
  extra: Partial<ResolveInput> = {},
  actionExtra: Partial<TimedActionState> = {}
) {
  return resolveAction({
    action: action(type, actionExtra),
    finalT,
    stats: STATS,
    weaponMight: 0,
    discoveredRegionIds: ["home"],
    ...extra,
  });
}

describe("ACTION_TABLE", () => {
  it("prices and times every action from the economy config", () => {
    expect(actionParams("meal", {}, 7)).toEqual({
      type: "meal",
      duration: MEAL_CONFIG.duration,
      prepaidCost: MEAL_CONFIG.cost,
      maxStatA: MEAL_CONFIG.maxHungerRestore,
      maxStatB: MEAL_CONFIG.maxThirstRestore,
      seed: 7,
    });
    expect(actionParams("train-might", {}, 1).prepaidCost).toBe(TRAIN_MIGHT_CONFIG.cost);
    expect(
      actionParams("work", { job: { shiftDuration: 7200, ratePerHour: 1200 } }, 1)
    ).toMatchObject({ duration: 7200, maxStatA: 2400, prepaidCost: 0 });
    expect(Object.keys(ACTION_TABLE)).toHaveLength(8);
  });
});

describe("resolveAction", () => {
  it("a meal cut short restores its share, capped at 100", () => {
    const out = resolve("meal", 0.5);
    expect(out.stats.hunger).toBe(65);
    expect(out.stats.thirst).toBe(100);
    expect(out.logs).toEqual([
      { category: "meal", message: "Ate a meal (cut short) · −¥800 · +25 hunger, +10 thirst" },
    ]);
  });

  it("a shift pays its share of the earnings", () => {
    const out = resolve("work", 0.5, {}, { maxStatA: 9600 });
    expect(out.stats.money).toBe(5000 + 4800);
    expect(out.logs[0]?.message).toBe("Worked a shift (cut short) · +¥4,800");
  });

  it("exploring to the end discovers the region once", () => {
    const done = resolve(
      "explore",
      1,
      { regionLabel: () => "Akabane" },
      { unlocksRegionId: "akabane" }
    );
    expect(done.discoverRegionId).toBe("akabane");
    expect(done.logs[0]).toEqual({
      category: "discovery",
      message: "Discovered Akabane",
      toast: "default",
    });

    const known = resolve(
      "explore",
      1,
      { discoveredRegionIds: ["akabane"] },
      { unlocksRegionId: "akabane" }
    );
    expect(known.discoverRegionId).toBeUndefined();
    expect(resolve("explore", 0.9, {}, { unlocksRegionId: "akabane" }).logs).toEqual([]);
  });

  it("training raises the attribute, capped at 100", () => {
    const out = resolve("train-might", 1);
    expect(out.stats.might).toBe(5 + TRAIN_MIGHT_CONFIG.maxAttributeGain);
    expect(out.logs[0]).toEqual({
      category: "train",
      message: "Trained at the dojo · −¥2,000 · +3 Might",
    });
    expect(resolve("study", 1, { stats: { ...STATS, knowledge: 99 } }).stats.knowledge).toBe(100);
  });

  it("rest fills the shield up to vigor and health up to 100", () => {
    const out = resolve("rest", 1, { stats: { ...STATS, health: 50 } });
    expect(out.stats.shield).toBe(20);
    expect(out.stats.health).toBe(100);
  });
});

describe("resolveAction: confront", () => {
  const npc = { id: "boss", might: 5, zoneId: "higashi-jujo" as const, zoneName: "Higashi-Jujo" };

  it("is decided by the seed: same seed, same fight", () => {
    const a = resolve("confront", 1, { npc }, { npcId: "boss", seed: 42 });
    const b = resolve("confront", 1, { npc }, { npcId: "boss", seed: 42 });
    expect(a).toEqual(b);
  });

  it("a win takes the flat damage, captures the zone and clears the NPC", () => {
    // Overwhelming might makes any roll a win.
    const out = resolve("confront", 1, { npc, weaponMight: 1_000_000 }, { npcId: "boss" });
    expect(out.stats.health).toBe(100 - CONFRONT_CONFIG.minDamage);
    expect(out.captureZoneId).toBe("higashi-jujo");
    expect(out.npcResult).toEqual({ npcId: "boss", result: "won" });
    expect(out.logs[0]).toEqual({
      category: "confront",
      message: `Won the fight for Higashi-Jujo · −${CONFRONT_CONFIG.minDamage} HP`,
      toast: "success",
    });
  });

  it("a loss deals damage within the range, shield first", () => {
    const strong = { ...npc, might: 1_000_000 };
    for (let seed = 0; seed < 20; seed++) {
      const out = resolve(
        "confront",
        1,
        { npc: strong, stats: { ...STATS, shield: 10 } },
        { npcId: "boss", seed }
      );
      const lost = 110 - (out.stats.health + out.stats.shield);
      expect(lost).toBeGreaterThanOrEqual(CONFRONT_CONFIG.minDamage);
      expect(lost).toBeLessThanOrEqual(CONFRONT_CONFIG.maxDamage);
      expect(out.stats.shield).toBe(0);
      expect(out.npcResult).toEqual({ npcId: "boss", result: "survived" });
      expect(out.captureZoneId).toBeUndefined();
    }
  });

  it("fleeing costs the flat damage, with no roll", () => {
    const out = resolve("confront", 0.3, { npc }, { npcId: "boss", offline: true });
    expect(out.stats.health).toBe(100 - CONFRONT_CONFIG.minDamage);
    expect(out.logs[0]?.message).toBe(
      `While away — Fled the fight · −${CONFRONT_CONFIG.minDamage} HP`
    );
  });

  it("losing at low health is a defeat", () => {
    const out = resolve(
      "confront",
      1,
      { npc: { ...npc, might: 1_000_000 }, stats: { ...STATS, health: 10 } },
      { npcId: "boss" }
    );
    expect(out.defeated).toBe(true);
    expect(out.stats.health).toBe(0);
    expect(out.logs[0]?.message).toMatch(/^Defeated — dragged back to home turf/);
  });
});
