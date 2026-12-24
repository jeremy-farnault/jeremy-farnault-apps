import { describe, expect, it } from "vitest";
import * as schema from "../db/schema";
import { seed, seedPerson } from "../test/people";
import { testService } from "../test/pglite";

type Setup = Awaited<ReturnType<typeof testService>>;

async function pair({ service }: Setup) {
  const [a = "", b = ""] = await seed(service, [seedPerson(1), seedPerson(2)]);
  const photo = async (id: string) => (await service.getPerson(id))?.photos[0]?.id ?? "";
  const [pa, pb] = [await photo(a), await photo(b)];
  return {
    a,
    b,
    vote: (clientId?: string, voterId = "user:1", winner = a) =>
      service.castVote({
        voterId,
        poolSlug: "mixed",
        ...(clientId && { clientId }),
        winner: winner === a ? { personId: a, photoId: pa } : { personId: b, photoId: pb },
        loser: winner === a ? { personId: b, photoId: pb } : { personId: a, photoId: pa },
      }),
    skip: (clientId?: string, voterId = "user:1") =>
      service.skipMatchup({
        voterId,
        poolSlug: "mixed",
        ...(clientId && { clientId }),
        left: { personId: a, photoId: pa },
        right: { personId: b, photoId: pb },
      }),
  };
}

async function counts(setup: Setup, personId: string) {
  return {
    votes: (await setup.db.select().from(schema.vote)).length,
    skips: (await setup.db.select().from(schema.skip)).length,
    entry: (await setup.service.getEntry("mixed", personId))?.voteCount,
    appearances: (await setup.db.select().from(schema.photo)).map((p) => p.appearances).sort(),
  };
}

describe("Votes and skips that count once", () => {
  it("counts a vote sent twice with the same id once", async () => {
    const setup = await testService();
    const { a, vote } = await pair(setup);

    await vote("click-1");
    await vote("click-1");

    expect(await counts(setup, a)).toEqual({ votes: 1, skips: 0, entry: 1, appearances: [1, 1] });
  });

  it("counts a vote that arrives twice at the same moment once", async () => {
    const setup = await testService();
    const { a, vote } = await pair(setup);

    await Promise.all([vote("click-1"), vote("click-1")]);

    expect(await counts(setup, a)).toEqual({ votes: 1, skips: 0, entry: 1, appearances: [1, 1] });
  });

  it("ignores a vote on a pair the voter already voted on, either way round", async () => {
    const setup = await testService();
    const { a, b, vote } = await pair(setup);
    await vote("click-1");
    const before = await setup.service.getEntry("mixed", a);

    await expect(vote("click-2", "user:1", b)).resolves.toBeUndefined();

    expect(await counts(setup, a)).toEqual({ votes: 1, skips: 0, entry: 1, appearances: [1, 1] });
    expect((await setup.service.getEntry("mixed", a))?.rating).toBe(before?.rating);
  });

  it("ignores a vote on a pair the voter skipped", async () => {
    const setup = await testService();
    const { a, skip, vote } = await pair(setup);
    await skip("click-1");

    await vote("click-2");

    expect(await counts(setup, a)).toEqual({ votes: 0, skips: 1, entry: 0, appearances: [0, 0] });
  });

  it("records a skip sent twice once, and ignores a skip on a pair already voted on", async () => {
    const setup = await testService();
    const { a, skip, vote } = await pair(setup);
    await skip("click-1");
    await skip("click-1");
    expect((await counts(setup, a)).skips).toBe(1);

    const other = await testService();
    const second = await pair(other);
    await second.vote("click-1");
    await second.skip("click-2");
    expect((await counts(other, second.a)).skips).toBe(0);
  });

  it("still lets other voters vote on the same pair", async () => {
    const setup = await testService();
    const { a, vote } = await pair(setup);

    await vote("click-1", "user:1");
    await vote("click-2", "user:2");

    expect((await counts(setup, a)).votes).toBe(2);
  });

  it("answers a repeat in one round trip, and keeps a vote within 3", async () => {
    const setup = await testService();
    const { vote } = await pair(setup);

    expect(await setup.roundTrips.measure(() => vote("click-1"))).toBeLessThanOrEqual(3);
    expect(await setup.roundTrips.measure(() => vote("click-1"))).toBe(1);
  });
});
