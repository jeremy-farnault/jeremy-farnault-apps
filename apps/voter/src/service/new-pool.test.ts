import { describe, expect, it } from "vitest";
import { castTestVote, seed, seedPerson } from "../test/people";
import { fakeClock, testService } from "../test/pglite";

const AUSTRALIANS = { slug: "australia", name: "Australia", rule: { countries: ["Australia"] } };

const people = () => [
  seedPerson(1, { countries: ["Australia"], gender: "female" }),
  seedPerson(2, { countries: ["Australia"], gender: "male" }),
  seedPerson(3, { countries: ["Australia", "France"], gender: "female" }),
  seedPerson(4, { countries: ["France"], gender: "female" }),
];

describe("New pools from a rule", () => {
  it("gives the same ratings as if the pool had existed from the start", async () => {
    // [winner, loser] by seed index, in the order they were cast.
    const matches: [number, number][] = [
      [0, 1],
      [2, 0],
      [0, 3],
      [1, 2],
      [3, 2],
      [0, 2],
      [2, 1],
    ];

    // Live: the Australia pool exists, and the Australian matchups are voted in it.
    const liveClock = fakeClock();
    const live = await testService({ clock: liveClock });
    const liveIds = await seed(live.service, people());
    await live.service.createPool(AUSTRALIANS);
    for (const [w, l] of matches) {
      liveClock.advance(1000);
      const both = w !== 3 && l !== 3;
      await castTestVote(
        live.service,
        live.db,
        both ? "australia" : "mixed",
        liveIds[w] ?? "",
        liveIds[l] ?? ""
      );
    }

    // Replayed: the same votes are cast in the mixed and female pools, then the pool is made.
    const replayClock = fakeClock();
    const replay = await testService({ clock: replayClock });
    const replayIds = await seed(replay.service, people());
    for (const [i, [w, l]] of matches.entries()) {
      replayClock.advance(1000);
      const pool = i % 2 === 0 || w === 1 || l === 1 ? "mixed" : "female";
      await castTestVote(replay.service, replay.db, pool, replayIds[w] ?? "", replayIds[l] ?? "");
    }
    await expect(replay.service.createPool(AUSTRALIANS)).resolves.toEqual({ members: 3 });

    for (const i of [0, 1, 2]) {
      const a = await live.service.getEntry("australia", liveIds[i] ?? "");
      const b = await replay.service.getEntry("australia", replayIds[i] ?? "");
      expect(b?.voteCount).toBe(a?.voteCount);
      expect(b?.rating).toBeCloseTo(a?.rating ?? 0, 9);
      expect(b?.deviation).toBeCloseTo(a?.deviation ?? 0, 9);
    }
    await expect(replay.service.getEntry("australia", replayIds[3] ?? "")).resolves.toBeFalsy();
  });

  it("lets new people matching the rule join, and lists the pool after the built-in ones", async () => {
    const { service } = await testService();
    await seed(service, people());
    await service.createPool(AUSTRALIANS);

    const [newcomer = ""] = await seed(service, [seedPerson(5, { countries: ["Australia"] })]);

    await expect(service.poolsOf(newcomer)).resolves.toContain("australia");
    expect((await service.listPools()).map((p) => p.slug)).toEqual([
      "female",
      "male",
      "mixed",
      "australia",
    ]);
    await expect(service.nextMatchup("australia", "device-1")).resolves.not.toBeNull();
  });

  it("refuses a slug that's taken or malformed", async () => {
    const { service } = await testService();
    await expect(service.createPool({ ...AUSTRALIANS, slug: "mixed" })).rejects.toMatchObject({
      code: "pool_exists",
    });
    await expect(service.createPool({ ...AUSTRALIANS, slug: "Down Under" })).rejects.toMatchObject({
      code: "unknown_pool",
    });
  });
});
