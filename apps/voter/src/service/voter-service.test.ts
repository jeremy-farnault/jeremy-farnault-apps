import { describe, expect, it } from "vitest";
import { seedPerson } from "../test/people";
import { fakeClock, testService } from "../test/pglite";

describe("Voter service", () => {
  it("reaches its own database", async () => {
    const clock = fakeClock(new Date("2026-12-22T12:00:00Z"));
    const { service } = await testService({ clock });

    await expect(service.health()).resolves.toEqual({
      database: "ok",
      checkedAt: new Date("2026-12-22T12:00:00Z"),
    });
  });
});

describe("Swipe loop", () => {
  it("offers two different seeded people, each with a live photo and its credit", async () => {
    const { service } = await testService();
    await service.seedPeople([seedPerson(1), seedPerson(2)]);

    const matchup = await service.nextMatchup("mixed", "device-1");

    expect(matchup).not.toBeNull();
    expect(matchup?.left.personId).not.toBe(matchup?.right.personId);
    expect(matchup?.left.photo.credit).toMatch(/Photographer/);
    expect(matchup?.right.photo.url).toMatch(/^https:\/\/example\.com\//);
  });

  it("raises the winner and lowers the loser", async () => {
    const { service } = await testService();
    await service.seedPeople([seedPerson(1), seedPerson(2)]);
    const matchup = await service.nextMatchup("mixed", "device-1");
    if (!matchup) throw new Error("no matchup");
    const { left, right } = matchup;

    await service.castVote({
      voterId: "device-1",
      poolSlug: "mixed",
      winner: { personId: left.personId, photoId: left.photo.id },
      loser: { personId: right.personId, photoId: right.photo.id },
    });

    const winner = await service.getEntry("mixed", left.personId);
    const loser = await service.getEntry("mixed", right.personId);
    expect(winner?.rating).toBeGreaterThan(1500);
    expect(loser?.rating).toBeLessThan(1500);
    expect(winner?.voteCount).toBe(1);
    expect(loser?.voteCount).toBe(1);
  });

  it("never shows a person without a live photo", async () => {
    const { service } = await testService();
    await service.seedPeople([seedPerson(1), seedPerson(2), seedPerson(3, { photos: [] })]);

    for (let i = 0; i < 20; i++) {
      const matchup = await service.nextMatchup("mixed", "device-1");
      expect([matchup?.left.name, matchup?.right.name]).not.toContain("Person 3");
    }
  });

  it("has no matchup with fewer than two people to show", async () => {
    const { service } = await testService();
    await service.seedPeople([seedPerson(1)]);

    await expect(service.nextMatchup("mixed", "device-1")).resolves.toBeNull();
  });

  it("refuses a vote whose photo belongs to someone else", async () => {
    const { service } = await testService();
    await service.seedPeople([seedPerson(1), seedPerson(2)]);
    const matchup = await service.nextMatchup("mixed", "device-1");
    if (!matchup) throw new Error("no matchup");
    const { left, right } = matchup;

    await expect(
      service.castVote({
        voterId: "device-1",
        poolSlug: "mixed",
        winner: { personId: left.personId, photoId: right.photo.id },
        loser: { personId: right.personId, photoId: left.photo.id },
      })
    ).rejects.toThrow("Each photo must belong to its person");
  });

  it("adds only new photos when the same people are seeded again", async () => {
    const { service } = await testService();
    await service.seedPeople([seedPerson(1), seedPerson(2)]);
    await service.seedPeople([
      seedPerson(1, {
        photos: [
          { url: "https://example.com/1.jpg", credit: "Photographer 1, CC BY" },
          { url: "https://example.com/1b.jpg", credit: "Photographer 1, CC BY" },
        ],
      }),
    ]);

    const urls = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const matchup = await service.nextMatchup("mixed", "device-1");
      for (const side of [matchup?.left, matchup?.right]) {
        if (side?.name === "Person 1") urls.add(side.photo.url);
      }
    }
    expect(urls).toEqual(new Set(["https://example.com/1.jpg", "https://example.com/1b.jpg"]));
  });
});
