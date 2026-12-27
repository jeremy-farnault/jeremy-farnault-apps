import { describe, expect, it } from "vitest";
import { leaderboardSnapshot } from "../db/schema";
import { castTestVote, seed, seedPerson } from "../test/people";
import { fakeClock, testService } from "../test/pglite";

// Each round trip costs a few milliseconds next to the database, and ~90 ms from another
// region: these ceilings keep pages and votes from quietly getting slower. Later tickets
// lower them.
async function seeded(overrides: Parameters<typeof testService>[0] = {}) {
  const setup = await testService(overrides);
  const [a = "", b = ""] = await seed(setup.service, [
    seedPerson(1),
    seedPerson(2),
    seedPerson(3),
    seedPerson(4),
  ]);
  await castTestVote(setup.service, setup.db, "mixed", a, b, "user:1");
  return { ...setup, a };
}

describe("Round trips", () => {
  it("saves the built-in pools once, then lists them in one round trip", async () => {
    const { service, roundTrips } = await seeded();

    expect(await roundTrips.measure(() => service.listPools())).toBe(1);
    expect(await roundTrips.measure(() => service.listPools())).toBe(1);
  });

  it("saves the built-in pools in one statement on a fresh instance", async () => {
    const { service, roundTrips } = await testService();

    expect(await roundTrips.measure(() => service.listPools())).toBe(2);
    expect((await service.listPools()).map((p) => p.slug)).toEqual(["female", "male", "mixed"]);
  });

  it("merges a device into an account in one round trip", async () => {
    const { service, roundTrips } = await seeded();

    expect(await roundTrips.measure(() => service.mergeVoter("device:1", "user:1"))).toBe(1);
    expect(await roundTrips.measure(() => service.mergeVoter("device:1", "user:1"))).toBe(1);
  });

  it("keeps the vote page within its budget", async () => {
    const { service, roundTrips } = await seeded();
    await service.listPools();
    const voter = "user:1";

    const page = await roundTrips.measure(async () => {
      await service.mergeVoter("device:1", voter);
      await Promise.all([service.getPreferences(voter), service.voteCount(voter)]);
      await service.matchupsForPools(voter, { count: 3 });
    });

    expect(page).toBeLessThanOrEqual(5);
  });

  it("keeps the leaderboard and person pages within their budgets", async () => {
    // As the app runs: boards kept for a minute.
    const clock = fakeClock();
    const { service, roundTrips, a } = await seeded({ clock, leaderboardCacheSeconds: 60 });
    await service.listPools();

    // Building a board: 1, then 4 at once. Afterwards everyone reads it for free.
    expect(await roundTrips.measure(() => service.leaderboard("mixed"))).toBeLessThanOrEqual(5);
    expect(await roundTrips.measure(() => service.leaderboard("mixed"))).toBe(0);
    expect(await roundTrips.measure(() => service.trendsReady("mixed"))).toBe(0);
    expect(await roundTrips.measure(() => service.filterOptions("mixed"))).toBe(0);
    expect(await roundTrips.measure(() => service.leaderboard("mixed", { living: true }))).toBe(0);
    // Its own 4 reads, plus building the one board of theirs not yet cached (Male).
    expect(await roundTrips.measure(() => service.getPerson(a))).toBeLessThanOrEqual(9);
    expect(await roundTrips.measure(() => service.getPerson(a))).toBeLessThanOrEqual(4);

    clock.advance(61_000);
    expect(await roundTrips.measure(() => service.leaderboard("mixed"))).toBeLessThanOrEqual(5);
  });

  it("writes nothing when a leaderboard is read", async () => {
    const { service, db } = await seeded();
    await service.leaderboard("mixed");
    await service.getPerson((await service.leaderboard("mixed"))[0]?.personId ?? "");

    expect(await db.select().from(leaderboardSnapshot)).toHaveLength(0);
  });

  it("casts a vote in at most 3 round trips", async () => {
    const { service, roundTrips } = await seeded();
    const m = await service.nextMatchup("mixed", "user:2");
    if (!m) throw new Error("no matchup");

    const vote = await roundTrips.measure(() =>
      service.castVote({
        voterId: "user:2",
        poolSlug: "mixed",
        winner: { personId: m.left.personId, photoId: m.left.photo.id },
        loser: { personId: m.right.personId, photoId: m.right.photo.id },
      })
    );

    expect(vote).toBeLessThanOrEqual(3);
  });
});
