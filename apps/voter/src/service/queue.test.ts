import { describe, expect, it } from "vitest";
import { castTestVote, seed, seedPerson } from "../test/people";
import { testService } from "../test/pglite";
import { pairKey } from "./matchmaking";
import type { Matchup } from "./voter-service";

const keyOf = (m: Matchup) => pairKey(m.left.personId, m.right.personId);
const people = (n: number) => Array.from({ length: n }, (_, i) => seedPerson(i + 1));

describe("Queued matchups", () => {
  it("returns several matchups, none repeating a pair", async () => {
    const { service } = await testService();
    await seed(service, people(6));

    const queue = await service.nextMatchups("mixed", "user:1", { count: 3 });

    expect(queue).toHaveLength(3);
    expect(new Set(queue.map(keyOf)).size).toBe(3);
  });

  it("never offers a pair the voter voted on, skipped, or holds", async () => {
    const { service, db } = await testService();
    const [a = "", b = "", c = "", d = ""] = await seed(service, people(4));
    await castTestVote(service, db, "mixed", a, b, "user:1");
    const photo = async (id: string) => (await service.getPerson(id))?.photos[0]?.id ?? "";
    await service.skipMatchup({
      voterId: "user:1",
      poolSlug: "mixed",
      left: { personId: a, photoId: await photo(a) },
      right: { personId: c, photoId: await photo(c) },
    });
    const held: [string, string][] = [[a, d]];

    // 6 pairs among 4 people: 3 are used up, so exactly 3 remain.
    const queue = await service.nextMatchups("mixed", "user:1", { count: 10, exclude: held });

    expect(queue.map(keyOf).sort()).toEqual([pairKey(b, c), pairKey(b, d), pairKey(c, d)].sort());
  });

  it("leaves out photos the voter reported, and people left with none", async () => {
    const { service } = await testService();
    const [a = ""] = await seed(service, people(3));
    const reported = (await service.getPerson(a))?.photos[0]?.id ?? "";
    await service.reportPhoto("user:1", reported, "wrong_person");

    const queue = await service.nextMatchups("mixed", "user:1", { count: 5 });

    expect(queue).toHaveLength(1);
    expect(queue.flatMap((m) => [m.left.personId, m.right.personId])).not.toContain(a);
  });

  it("returns nothing once every pair has been seen", async () => {
    const { service, db } = await testService();
    const [a = "", b = ""] = await seed(service, people(2));
    await castTestVote(service, db, "mixed", a, b, "user:1");

    await expect(service.nextMatchups("mixed", "user:1", { count: 3 })).resolves.toEqual([]);
    await expect(service.nextMatchup("mixed", "user:1")).resolves.toBeNull();
  });

  it("applies the living-only filter", async () => {
    const { service } = await testService();
    const [, , dead = ""] = await seed(service, [
      seedPerson(1),
      seedPerson(2),
      seedPerson(3, { deathDate: "2001-01-01" }),
    ]);

    const queue = await service.nextMatchups("mixed", "user:1", { count: 3, livingOnly: true });

    expect(queue).toHaveLength(1);
    expect(queue.flatMap((m) => [m.left.personId, m.right.personId])).not.toContain(dead);
  });

  it("builds a queue in one round trip", async () => {
    const { service, roundTrips } = await testService();
    await seed(service, people(6));

    expect(
      await roundTrips.measure(() => service.nextMatchups("mixed", "user:1", { count: 3 }))
    ).toBe(1);
  });
});
