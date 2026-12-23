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

  it("hides people below the minimum vote count", async () => {
    const { service, db } = await testService({ minLeaderboardVotes: 2 });
    const [a = "", b = "", c = ""] = await seed(service, [
      seedPerson(1),
      seedPerson(2),
      seedPerson(3),
    ]);
    await castTestVote(service, db, "mixed", a, b);
    await castTestVote(service, db, "mixed", a, c);

    const board = await service.leaderboard("mixed");

    expect(board.map((r) => r.name)).toEqual(["Person 1"]);
  });

  it("shows how each position moved since a week ago", async () => {
    const clock = fakeClock();
    const { service, db } = await testService({ clock });
    const [a = "", b = ""] = await seed(service, [seedPerson(1), seedPerson(2)]);
    await castTestVote(service, db, "mixed", a, b);

    const first = await service.leaderboard("mixed");
    expect(first.map((r) => r.trend)).toEqual([{ kind: "new" }, { kind: "new" }]);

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
