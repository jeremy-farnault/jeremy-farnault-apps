import { describe, expect, it } from "vitest";
import { castTestVote, seed, seedPerson } from "../test/people";
import { testService } from "../test/pglite";
import type { Matchup } from "./voter-service";

/** The verdict as votes for each named person, whichever side they landed on. */
const byPerson = (m: Matchup | undefined) =>
  m && {
    [m.left.name]: m.verdict.left,
    [m.right.name]: m.verdict.right,
  };

describe("Crowd verdict", () => {
  it("carries every voter's votes on the pair, each on the right side", async () => {
    const { service, db } = await testService();
    // Two women, so the pair exists in Female and Mixed.
    const [a = "", b = ""] = await seed(service, [seedPerson(2), seedPerson(4)]);
    await castTestVote(service, db, "mixed", a, b, "user:1");
    await castTestVote(service, db, "mixed", b, a, "user:2");
    await castTestVote(service, db, "mixed", a, b, "user:3");

    const [next] = await service.nextMatchups("mixed", "user:4");

    expect(byPerson(next)).toEqual({ "Person 2": 2, "Person 4": 1 });
  });

  it("counts only the pool's own votes, and zero for a pair nobody judged", async () => {
    const { service, db } = await testService();
    const [a = "", b = ""] = await seed(service, [seedPerson(2), seedPerson(4)]);
    await castTestVote(service, db, "mixed", a, b, "user:1");

    const pools = await service.matchupsForPools("user:4");
    const queue = (slug: string) => pools.find((p) => p.slug === slug)?.queue[0];

    expect(byPerson(queue("mixed"))).toEqual({ "Person 2": 1, "Person 4": 0 });
    expect(byPerson(queue("female"))).toEqual({ "Person 2": 0, "Person 4": 0 });
  });
});
