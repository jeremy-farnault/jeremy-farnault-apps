import { describe, expect, it } from "vitest";
import { castTestVote, seed, seedPerson } from "../test/people";
import { testService } from "../test/pglite";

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
    expect(page?.standings).toEqual([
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

  it("has no position before enough votes, and no page for unknown people", async () => {
    const { service } = await testService({ minLeaderboardVotes: 5 });
    const [a = ""] = await seed(service, [seedPerson(1), seedPerson(2)]);

    const page = await service.getPerson(a);
    expect(page?.standings.every((s) => s.position === null && s.winRate === null)).toBe(true);
    await expect(service.getPerson("00000000-0000-0000-0000-000000000000")).resolves.toBeNull();
  });
});
