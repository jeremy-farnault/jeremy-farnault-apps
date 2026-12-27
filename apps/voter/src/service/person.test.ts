import { describe, expect, it } from "vitest";
import { castTestVote, seed, seedPerson } from "../test/people";
import { fakeClock, testService } from "../test/pglite";

const DAY = 24 * 60 * 60 * 1000;

describe("Person page", () => {
  it("shows photos, positions per pool and per country, vote count and win rate", async () => {
    const { service, db } = await testService();
    const [anna = "", bea = "", carl = ""] = await seed(service, [
      seedPerson(1, {
        name: "Anna",
        gender: "female",
        countries: ["Australia"],
        photos: [
          { url: "https://example.com/anna-1.jpg", credit: "A, CC BY" },
          { url: "https://example.com/anna-2.jpg", credit: "B, CC BY-SA" },
        ],
      }),
      seedPerson(2, { name: "Bea", gender: "female", countries: ["France"] }),
      seedPerson(3, { name: "Carl", gender: "male", countries: ["France"] }),
    ]);
    await castTestVote(service, db, "female", bea, anna);
    await castTestVote(service, db, "female", anna, bea);
    await castTestVote(service, db, "female", bea, anna);
    await castTestVote(service, db, "mixed", anna, carl);
    await castTestVote(service, db, "mixed", anna, bea);

    const page = await service.getPerson(anna);

    expect(page?.photos.map((p) => p.url)).toEqual([
      "https://example.com/anna-1.jpg",
      "https://example.com/anna-2.jpg",
    ]);
    expect(page?.standings).toMatchObject([
      {
        poolSlug: "female",
        poolName: "Female",
        position: 2,
        countryPositions: [{ country: "Australia", position: 1 }],
        voteCount: 3,
        winRate: 1 / 3,
      },
      {
        poolSlug: "mixed",
        poolName: "Mixed",
        position: 1,
        countryPositions: [{ country: "Australia", position: 1 }],
        voteCount: 2,
        winRate: 1,
      },
    ]);
  });

  it("matches the leaderboards' positions", async () => {
    const { service, db } = await testService();
    const ids = await seed(service, [seedPerson(1), seedPerson(2), seedPerson(3)]);
    const [a = "", b = "", c = ""] = ids;
    await castTestVote(service, db, "mixed", c, a);
    await castTestVote(service, db, "mixed", c, b);
    await castTestVote(service, db, "mixed", b, a);

    const board = await service.leaderboard("mixed");
    for (const row of board) {
      const page = await service.getPerson(row.personId);
      expect(page?.standings.find((s) => s.poolSlug === "mixed")?.position).toBe(row.position);
    }
  });

  it("has no position before a first vote, and no page for unknown people", async () => {
    const { service } = await testService();
    const [a = ""] = await seed(service, [seedPerson(1), seedPerson(2)]);

    const page = await service.getPerson(a);
    expect(page?.standings.every((s) => s.position === null && s.winRate === null)).toBe(true);
    await expect(service.getPerson("00000000-0000-0000-0000-000000000000")).resolves.toBeNull();
  });

  it("gives one rank-history point per snapshot the person is in", async () => {
    const clock = fakeClock();
    const { service, db } = await testService({ clock });
    const [anna = "", bea = "", cleo = ""] = await seed(service, [
      seedPerson(2, { name: "Anna" }),
      seedPerson(4, { name: "Bea" }),
      seedPerson(6, { name: "Cleo" }),
    ]);
    await castTestVote(service, db, "female", anna, bea);
    await service.takeSnapshots();
    clock.advance(DAY);
    for (let i = 0; i < 3; i++) await castTestVote(service, db, "female", bea, anna);
    await castTestVote(service, db, "female", cleo, bea);
    await service.takeSnapshots();

    const female = (await service.getPerson(anna))?.standings.find((s) => s.poolSlug === "female");

    expect(female?.history).toHaveLength(2);
    expect(female?.history.map((h) => h.date)).toEqual(
      [...(female?.history.map((h) => h.date) ?? [])].sort()
    );
    expect(female?.history[0]?.position).toBe(1);
    // Her votes were all in Female, so no Mixed snapshot lists her.
    const mixed = (await service.getPerson(anna))?.standings.find((s) => s.poolSlug === "mixed");
    expect(mixed?.history).toEqual([]);
  });

  it("shows best and worst matchups only with 2+ votes between the two", async () => {
    const { service, db } = await testService();
    const [anna = "", bea = "", cleo = "", dana = ""] = await seed(service, [
      seedPerson(2, { name: "Anna" }),
      seedPerson(4, { name: "Bea" }),
      seedPerson(6, { name: "Cleo" }),
      seedPerson(8, { name: "Dana" }),
    ]);
    // Anna beats Bea 3–0, loses to Cleo 1–2, and meets Dana once.
    for (let i = 0; i < 3; i++) await castTestVote(service, db, "female", anna, bea);
    await castTestVote(service, db, "female", anna, cleo);
    await castTestVote(service, db, "female", cleo, anna);
    await castTestVote(service, db, "female", cleo, anna);
    await castTestVote(service, db, "female", dana, anna);

    const female = (await service.getPerson(anna))?.standings.find((s) => s.poolSlug === "female");

    expect(female?.bestMatchups.map((o) => [o.name, o.won, o.lost])).toEqual([
      ["Bea", 3, 0],
      ["Cleo", 1, 2],
    ]);
    expect(female?.worstMatchups.map((o) => [o.name, o.won, o.lost])).toEqual([["Cleo", 1, 2]]);
    expect(female?.bestMatchups[0]?.photoUrl).toBeTruthy();
  });
});
