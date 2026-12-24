import { describe, expect, it } from "vitest";
import { castTestVote, seed, seedPerson } from "../test/people";
import { testService } from "../test/pglite";

// Each round trip costs a few milliseconds next to the database, and ~90 ms from another
// region: these ceilings keep pages and votes from quietly getting slower. Later tickets
// lower them.
async function seeded() {
  const setup = await testService();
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
      await Promise.all([
        service.listPools(),
        service.getPreferences(voter),
        service.voteCount(voter),
      ]);
      await service.nextMatchup("mixed", voter);
    });

    expect(page).toBeLessThanOrEqual(10);
  });

  it("keeps the leaderboard and person pages within their budgets", async () => {
    const { service, roundTrips, a } = await seeded();
    await service.listPools();

    expect(await roundTrips.measure(() => service.leaderboard("mixed"))).toBeLessThanOrEqual(7);
    expect(await roundTrips.measure(() => service.filterOptions("mixed"))).toBeLessThanOrEqual(2);
    expect(await roundTrips.measure(() => service.getPerson(a))).toBeLessThanOrEqual(6);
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
