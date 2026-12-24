import { describe, expect, it } from "vitest";
import * as schema from "../db/schema";
import { seed, seedPerson } from "../test/people";
import { testService } from "../test/pglite";

type Setup = Awaited<ReturnType<typeof testService>>;

async function photoOf(service: Setup["service"], personId: string) {
  const found = (await service.getPerson(personId))?.photos[0];
  if (!found) throw new Error("no photo");
  return found.id;
}

describe("Writing a vote", () => {
  it("applies two overlapping votes on the same person, both of them", async () => {
    const { service, db, roundTrips } = await testService();
    const [a = "", b = "", c = ""] = await seed(service, [
      seedPerson(1),
      seedPerson(2),
      seedPerson(3),
    ]);
    const [pa = "", pb = "", pc = ""] = await Promise.all(
      [a, b, c].map((id) => photoOf(service, id))
    );
    const vote = (voterId: string, loser: string, loserPhoto: string) =>
      service.castVote({
        voterId,
        poolSlug: "mixed",
        winner: { personId: a, photoId: pa },
        loser: { personId: loser, photoId: loserPhoto },
      });

    // Both read Person 1's entry before either writes: the second write must retry.
    const trips = await roundTrips.measure(() =>
      Promise.all([vote("user:1", b, pb), vote("user:2", c, pc)])
    );
    expect(trips).toBe(6); // 2 + 2, and the retry's 2

    expect((await service.getEntry("mixed", a))?.voteCount).toBe(2);
    expect((await service.getEntry("mixed", b))?.voteCount).toBe(1);
    expect((await service.getEntry("mixed", c))?.voteCount).toBe(1);
    expect(await db.select().from(schema.vote)).toHaveLength(2);
    const [winnerPhoto] = (await db.select().from(schema.photo)).filter((p) => p.id === pa);
    expect(winnerPhoto).toMatchObject({ appearances: 2, wins: 2 });
  });

  it("rates the second of two overlapping votes on the first's result", async () => {
    const sequential = await testService();
    const overlapping = await testService();
    const results = [];
    for (const [setup, together] of [
      [sequential, false],
      [overlapping, true],
    ] as const) {
      const [a = "", b = "", c = ""] = await seed(setup.service, [
        seedPerson(1),
        seedPerson(2),
        seedPerson(3),
      ]);
      const [pa = "", pb = "", pc = ""] = await Promise.all(
        [a, b, c].map((id) => photoOf(setup.service, id))
      );
      const first = () =>
        setup.service.castVote({
          voterId: "user:1",
          poolSlug: "mixed",
          winner: { personId: a, photoId: pa },
          loser: { personId: b, photoId: pb },
        });
      const second = () =>
        setup.service.castVote({
          voterId: "user:2",
          poolSlug: "mixed",
          winner: { personId: a, photoId: pa },
          loser: { personId: c, photoId: pc },
        });
      if (together) await Promise.all([first(), second()]);
      else {
        await first();
        await second();
      }
      results.push(await setup.service.getEntry("mixed", a));
    }
    expect(results[1]?.rating).toBeCloseTo(results[0]?.rating ?? 0, 9);
    expect(results[1]?.deviation).toBeCloseTo(results[0]?.deviation ?? 0, 9);
  });

  it("changes nothing when a vote is refused", async () => {
    const { service, db } = await testService();
    const [a = "", b = ""] = await seed(service, [seedPerson(1), seedPerson(2)]);
    const pb = await photoOf(service, b);

    // Person 2's photo passed off as Person 1's.
    await expect(
      service.castVote({
        voterId: "user:1",
        poolSlug: "mixed",
        winner: { personId: a, photoId: pb },
        loser: { personId: b, photoId: pb },
      })
    ).rejects.toMatchObject({ code: "invalid_matchup" });

    expect((await service.getEntry("mixed", a))?.voteCount).toBe(0);
    expect(await db.select().from(schema.vote)).toHaveLength(0);
    expect((await db.select().from(schema.photo)).every((p) => p.appearances === 0)).toBe(true);
  });

  it("refuses an unknown pool", async () => {
    const { service } = await testService();
    const [a = "", b = ""] = await seed(service, [seedPerson(1), seedPerson(2)]);
    const [pa = "", pb = ""] = await Promise.all([a, b].map((id) => photoOf(service, id)));

    await expect(
      service.castVote({
        voterId: "user:1",
        poolSlug: "nope",
        winner: { personId: a, photoId: pa },
        loser: { personId: b, photoId: pb },
      })
    ).rejects.toMatchObject({ code: "unknown_pool" });
  });
});
