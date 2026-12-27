import { describe, expect, it } from "vitest";
import { castTestVote, seed, seedPerson } from "../test/people";
import { fakeClock, testService } from "../test/pglite";

const DAY = 24 * 60 * 60 * 1000;

describe("Leaderboards", () => {
  it("ranks a pool by rating", async () => {
    const { service, db } = await testService();
    const [a = "", b = "", c = ""] = await seed(service, [
      seedPerson(1),
      seedPerson(2),
      seedPerson(3),
    ]);
    await castTestVote(service, db, "mixed", a, b);
    await castTestVote(service, db, "mixed", a, c);
    await castTestVote(service, db, "mixed", b, c);

    const board = await service.leaderboard("mixed");

    expect(board.map((r) => [r.position, r.name])).toEqual([
      [1, "Person 1"],
      [2, "Person 2"],
      [3, "Person 3"],
    ]);
    expect(board[0]?.photo?.credit).toBe("Photographer 1, CC BY");
    expect(board[0]?.voteCount).toBe(2);
  });

  it("shows everyone from their first vote, marking unsettled places", async () => {
    const { service, db } = await testService();
    const [a = "", b = "", c = ""] = await seed(service, [
      seedPerson(1),
      seedPerson(2),
      seedPerson(3),
      seedPerson(4),
    ]);
    await castTestVote(service, db, "mixed", a, b);
    await castTestVote(service, db, "mixed", a, c);

    const board = await service.leaderboard("mixed");

    // Person 4 has no vote yet.
    expect(board[0]?.name).toBe("Person 1");
    expect(board.map((r) => r.name).sort()).toEqual(["Person 1", "Person 2", "Person 3"]);
    expect(board.every((r) => r.provisional)).toBe(true);
  });

  it("doesn't let a lucky start beat a proven record", async () => {
    const { service, db } = await testService();
    const [lucky = "", proven = "", ...others] = await seed(
      service,
      Array.from({ length: 8 }, (_, i) => seedPerson(i + 1))
    );
    // Proven wins 12 of 14 against everyone; lucky wins its only vote, against proven.
    for (let round = 0; round < 2; round++) {
      for (const other of others) await castTestVote(service, db, "mixed", proven, other);
    }
    await castTestVote(service, db, "mixed", others[0] ?? "", proven);
    await castTestVote(service, db, "mixed", others[1] ?? "", proven);
    await castTestVote(service, db, "mixed", lucky, others[2] ?? "");

    const board = await service.leaderboard("mixed");
    const place = (id: string) => board.find((r) => r.personId === id)?.position ?? 0;

    expect(place(proven)).toBe(1);
    expect(place(lucky)).toBeGreaterThan(place(proven));
    expect(board.find((r) => r.personId === proven)?.provisional).toBe(false);
  });

  it("reports trends ready only once a snapshot is at least a week old", async () => {
    const clock = fakeClock();
    const { service, db } = await testService({ clock });
    const [a = "", b = ""] = await seed(service, [seedPerson(1), seedPerson(2)]);
    await castTestVote(service, db, "mixed", a, b);
    expect(await service.trendsReady("mixed")).toBe(false);

    await service.takeSnapshots();
    clock.advance(3 * DAY);
    expect(await service.trendsReady("mixed")).toBe(false);

    clock.advance(5 * DAY);
    expect(await service.trendsReady("mixed")).toBe(true);
  });

  it("shows how each position moved since a week ago", async () => {
    const clock = fakeClock();
    const { service, db } = await testService({ clock });
    const [a = "", b = ""] = await seed(service, [seedPerson(1), seedPerson(2)]);
    await castTestVote(service, db, "mixed", a, b);

    const first = await service.leaderboard("mixed");
    expect(first.map((r) => r.trend)).toEqual([{ kind: "new" }, { kind: "new" }]);
    await service.takeSnapshots();

    clock.advance(8 * DAY);
    await castTestVote(service, db, "mixed", b, a);
    await castTestVote(service, db, "mixed", b, a);
    const later = await service.leaderboard("mixed");

    expect(later.map((r) => [r.name, r.trend])).toEqual([
      ["Person 2", { kind: "up", by: 1 }],
      ["Person 1", { kind: "down", by: 1 }],
    ]);
  });
});
