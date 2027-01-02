import { describe, expect, it } from "vitest";
import { castTestVote, seed, seedPerson } from "../test/people";
import { fakeClock, testService } from "../test/pglite";

const DAY = 24 * 60 * 60 * 1000;

async function setup() {
  const clock = fakeClock();
  const { service, db } = await testService({ clock });
  const ids = await seed(service, [
    seedPerson(1, { countries: ["France"], occupations: ["actor"] }),
    seedPerson(2, { countries: ["Australia"], occupations: ["actor", "singer"] }),
    seedPerson(3, { countries: ["France"], occupations: ["singer"], deathDate: "1999-01-01" }),
    seedPerson(4, { countries: ["Australia"], occupations: ["athlete"] }),
  ]);
  const [p1 = "", p2 = "", p3 = "", p4 = ""] = ids;
  // Ranking: 1 > 2 > 3 > 4.
  for (const [w, l] of [
    [p1, p2],
    [p1, p3],
    [p1, p4],
    [p2, p3],
    [p2, p4],
    [p3, p4],
  ] as const) {
    await castTestVote(service, db, "mixed", w, l);
  }
  return { service, db, clock, ids };
}

const names = (rows: { position: number; name: string }[]) =>
  rows.map((r) => `${r.position}. ${r.name}`);

describe("Filters", () => {
  it("filters by country and re-numbers positions", async () => {
    const { service } = await setup();

    expect(names(await service.leaderboard("mixed", { country: "Australia" }))).toEqual([
      "1. Person 2",
      "2. Person 4",
    ]);
  });

  it("filters by occupation", async () => {
    const { service } = await setup();

    expect(names(await service.leaderboard("mixed", { occupation: "singer" }))).toEqual([
      "1. Person 2",
      "2. Person 3",
    ]);
  });

  it("hides deceased people from the living view", async () => {
    const { service } = await setup();

    expect(names(await service.leaderboard("mixed", { living: true }))).toEqual([
      "1. Person 1",
      "2. Person 2",
      "3. Person 4",
    ]);
    expect(await service.leaderboard("mixed")).toHaveLength(4);
  });

  it("combines filters", async () => {
    const { service } = await setup();

    expect(names(await service.leaderboard("mixed", { country: "France", living: true }))).toEqual([
      "1. Person 1",
    ]);
  });

  it("computes trends within the filtered list", async () => {
    const { service, db, clock, ids } = await setup();
    const [, p2 = "", , p4 = ""] = ids;
    await service.takeSnapshots();

    clock.advance(8 * DAY);
    for (let i = 0; i < 4; i++) await castTestVote(service, db, "mixed", p4, p2);
    const australia = await service.leaderboard("mixed", { country: "Australia" });

    expect(australia.map((r) => [r.name, r.trend])).toEqual([
      ["Person 4", { kind: "up", by: 1 }],
      ["Person 2", { kind: "down", by: 1 }],
    ]);
  });

  it("lists the job groups people are in, and only countries with a few people", async () => {
    const { service } = await setup();
    await seed(service, [
      seedPerson(5, { countries: ["France"], occupations: ["fashion model"] }),
      seedPerson(6, { countries: ["Japan"], occupations: ["politician"] }),
    ]);

    await expect(service.filterOptions("mixed")).resolves.toEqual({
      // France has three people; Australia two, Japan one.
      countries: ["France"],
      jobs: ["actor", "singer", "model", "athlete"],
    });
  });

  it("filters by job group, over the same ranking", async () => {
    const { service } = await setup();

    // Person 2 is an actor and a singer: in both tops.
    expect(names(await service.leaderboard("mixed", { job: "actor" }))).toEqual([
      "1. Person 1",
      "2. Person 2",
    ]);
    expect(names(await service.leaderboard("mixed", { job: "singer" }))).toEqual([
      "1. Person 2",
      "2. Person 3",
    ]);
    expect(
      names(await service.leaderboard("mixed", { job: "athlete", country: "Australia" }))
    ).toEqual(["1. Person 4"]);
    const all = await service.leaderboard("mixed");
    const actors = await service.leaderboard("mixed", { job: "actor" });
    expect(actors.map((r) => r.rating)).toEqual(all.slice(0, 2).map((r) => r.rating));
  });

  it("groups Wikidata's specific occupations with the rest", async () => {
    const { service, db, ids } = await setup();
    const [p7 = ""] = await seed(service, [
      seedPerson(7, { countries: ["France"], occupations: ["television actress"] }),
    ]);
    // On the board once they have a vote.
    await castTestVote(service, db, "mixed", p7, ids[3] ?? "");

    const actors = await service.leaderboard("mixed", { job: "actor" });

    expect(actors.map((r) => r.name)).toContain("Person 7");
  });

  it("can match living people only", async () => {
    const { service } = await setup();

    for (let i = 0; i < 20; i++) {
      const m = await service.nextMatchup("mixed", `voter-${i}`, { livingOnly: true });
      expect([m?.left.name, m?.right.name]).not.toContain("Person 3");
    }
  });
});
