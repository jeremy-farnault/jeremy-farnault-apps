import { describe, expect, it } from "vitest";
import { castTestVote, seed, seedPerson } from "../test/people";
import { testService } from "../test/pglite";
import { pairKey } from "./matchmaking";
import type { Matchup } from "./voter-service";

const keyOf = (m: Matchup) => pairKey(m.left.personId, m.right.personId);
const ids = (q: Matchup[]) => q.flatMap((m) => [m.left.personId, m.right.personId]);
// Odd numbers are male, even female.
const people = (n: number) => Array.from({ length: n }, (_, i) => seedPerson(i + 1));

describe("Queues for every pool", () => {
  it("returns a queue for every pool, in picker order, each from its own people", async () => {
    const { service } = await testService();
    await seed(service, people(8));

    const pools = await service.matchupsForPools("user:1", { count: 3 });

    expect(pools.map((p) => p.slug)).toEqual(["female", "male", "mixed"]);
    for (const p of pools) {
      expect(p.queue).toHaveLength(3);
      expect(new Set(p.queue.map(keyOf)).size).toBe(3);
      expect(p.queue.every((m) => m.poolSlug === p.slug)).toBe(true);
    }
    const female = pools.find((p) => p.slug === "female");
    const names = (female?.queue ?? []).flatMap((m) => [m.left.name, m.right.name]);
    // Even-numbered test people are female.
    expect(names.every((n) => Number(n.split(" ")[1]) % 2 === 0)).toBe(true);
  });

  it("leaves out pairs the voter judged in that pool only", async () => {
    const { service, db } = await testService();
    const [a = "", b = ""] = await seed(service, people(2));
    await castTestVote(service, db, "mixed", a, b, "user:1");

    const pools = await service.matchupsForPools("user:1");

    expect(pools.find((p) => p.slug === "mixed")?.queue).toEqual([]);
  });

  it("applies the living-only filter and marks who has died", async () => {
    const { service } = await testService();
    const [, , dead = ""] = await seed(service, [
      seedPerson(1),
      seedPerson(3),
      seedPerson(5, { deathDate: "2001-01-01" }),
    ]);

    const all = await service.matchupsForPools("user:1", { count: 3 });
    const living = await service.matchupsForPools("user:1", { count: 3, livingOnly: true });

    const male = (r: typeof all) => r.find((p) => p.slug === "male")?.queue ?? [];
    expect(male(all)).toHaveLength(3);
    const sides = male(all).flatMap((m) => [m.left, m.right]);
    expect(sides.filter((s) => s.deceased).every((s) => s.personId === dead)).toBe(true);
    expect(sides.some((s) => s.deceased)).toBe(true);
    expect(male(living)).toHaveLength(1);
    expect(ids(male(living))).not.toContain(dead);
  });

  it("includes a pool made from a rule as soon as it exists", async () => {
    const { service } = await testService();
    await seed(service, [
      seedPerson(1),
      seedPerson(2, { countries: ["France"] }),
      seedPerson(4, { countries: ["France"] }),
    ]);

    await service.createPool({ slug: "french", name: "French", rule: { countries: ["France"] } });
    const pools = await service.matchupsForPools("user:1");

    expect(pools.map((p) => p.slug)).toEqual(["female", "male", "mixed", "french"]);
    expect(pools.find((p) => p.slug === "french")?.queue).toHaveLength(1);
  });

  it("builds every queue in one round trip once pools are saved, two before", async () => {
    const { service, roundTrips } = await testService();
    await seed(service, people(6));
    const fresh = await testService();
    await seed(fresh.service, people(6));
    const freshService = fresh.service;

    expect(await roundTrips.measure(() => service.matchupsForPools("user:1"))).toBe(1);
    expect(
      await fresh.roundTrips.measure(async () => {
        // A new instance: pools not yet saved by it.
        await freshService.matchupsForPools("user:1");
      })
    ).toBeLessThanOrEqual(2);
  });
});
