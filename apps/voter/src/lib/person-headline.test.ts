import type { PoolStanding } from "@/service";
import { describe, expect, it } from "vitest";
import { bestRank } from "./person-headline";

const standing = (poolName: string, position: number | null) =>
  ({ poolSlug: poolName.toLowerCase(), poolName, position }) as PoolStanding;

describe("bestRank", () => {
  it("picks the best position across pools", () => {
    expect(bestRank([standing("Mixed", 7), standing("Female", 2)])).toBe("#2 in Female");
  });

  it("is null before any position", () => {
    expect(bestRank([standing("Mixed", null)])).toBeNull();
    expect(bestRank([])).toBeNull();
  });
});
