import { MEAL_CONFIG, TRAIN_MIGHT_CONFIG } from "@/config/economy";
import type { Poi } from "@/config/game";
import { describe, expect, it } from "vitest";
import { poiActionFor } from "./poi-action";

const BASE = {
  id: "p",
  label: "P",
  emoji: "",
  longitude: 0,
  latitude: 0,
  regionId: "home" as const,
};
const RICH = { money: 100_000, knowledge: 50, health: 100 };

function poi(category: string, extra: object = {}): Poi {
  return { ...BASE, category, ...extra } as Poi;
}

describe("poiActionFor", () => {
  it("offers each place's action", () => {
    expect(poiActionFor(poi("home"), RICH)).toEqual({ kind: "rest", label: "Rest" });
    expect(poiActionFor(poi("konbini"), RICH)?.kind).toBe("konbini");
    expect(poiActionFor(poi("garage"), RICH)?.kind).toBe("equipment-shop");
    expect(poiActionFor(poi("school"), RICH)?.kind).toBe("study");
    expect(
      poiActionFor(poi("station", { lines: [], unlocksRegionId: "akabane" }), RICH)?.kind
    ).toBe("explore");
  });

  it("hides paid actions the player can't afford", () => {
    const broke = { ...RICH, money: MEAL_CONFIG.cost - 1 };
    expect(poiActionFor(poi("ramen"), broke)).toBeNull();
    expect(poiActionFor(poi("dojo"), { ...RICH, money: TRAIN_MIGHT_CONFIG.cost - 1 })).toBeNull();
    expect(poiActionFor(poi("dojo"), RICH)?.kind).toBe("train-might");
  });

  it("locks a job behind its knowledge threshold, and shows the pay", () => {
    const job = { knowledgeThreshold: 60, ratePerHour: 1200, shiftDuration: 7200 };
    expect(poiActionFor(poi("work", { job }), RICH)).toEqual({
      kind: "work",
      label: "Work",
      disabled: true,
      hint: "Requires Knowledge ≥ 60",
    });
    expect(poiActionFor(poi("work", { job }), { ...RICH, knowledge: 60 })?.hint).toBe("¥2,400");
  });

  it("won't let a player with no health pick a fight", () => {
    expect(poiActionFor(poi("npc"), { ...RICH, health: 0 })).toMatchObject({ disabled: true });
  });
});
