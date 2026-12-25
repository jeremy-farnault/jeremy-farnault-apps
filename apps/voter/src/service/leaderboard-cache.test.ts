import { describe, expect, it } from "vitest";
import { leaderboardSnapshot } from "../db/schema";
import { castTestVote, seed, seedPerson } from "../test/people";
import { fakeClock, testService } from "../test/pglite";

const DAY = 24 * 60 * 60 * 1000;

describe("Daily snapshots", () => {
  it("records every pool's positions, once a day", async () => {
    const clock = fakeClock();
    const { service, db } = await testService({ clock });
    const [a = "", b = ""] = await seed(service, [seedPerson(1), seedPerson(2)]);
    await castTestVote(service, db, "mixed", a, b);

    expect(await service.takeSnapshots()).toBe(3);
    // A rerun the same day changes nothing.
    expect(await service.takeSnapshots()).toBe(0);
    clock.advance(DAY);
    expect(await service.takeSnapshots()).toBe(3);

    const snaps = await db.select().from(leaderboardSnapshot);
    expect(snaps).toHaveLength(6);
    const mixed = (await service.leaderboard("mixed")).map((r) => [r.personId, r.position]);
    const latest = snaps.filter((s) => s.positions[a] !== undefined).at(-1);
    expect(Object.entries(latest?.positions ?? {}).sort()).toEqual(mixed.sort());
  });

  it("ranks the same way as the leaderboard, ties included", async () => {
    const { service, db } = await testService();
    const ids = await seed(
      service,
      Array.from({ length: 6 }, (_, i) => seedPerson(i + 1))
    );
    // Two separate pairs with identical results: two ties.
    await castTestVote(service, db, "mixed", ids[0] ?? "", ids[1] ?? "");
    await castTestVote(service, db, "mixed", ids[2] ?? "", ids[3] ?? "");

    await service.takeSnapshots();
    const board = await service.leaderboard("mixed");
    const [mixed] = (await db.select().from(leaderboardSnapshot)).filter(
      (s) => Object.keys(s.positions).length === 4
    );

    expect(Object.fromEntries(board.map((r) => [r.personId, r.position]))).toEqual(
      mixed?.positions
    );
  });
});

describe("Shared leaderboards", () => {
  it("serves the same ranking for about a minute, then a fresh one", async () => {
    const clock = fakeClock();
    const { service, db } = await testService({ clock, leaderboardCacheSeconds: 60 });
    const [a = "", b = "", c = ""] = await seed(service, [
      seedPerson(1),
      seedPerson(2),
      seedPerson(3),
    ]);
    await castTestVote(service, db, "mixed", a, b);
    expect(await service.leaderboard("mixed")).toHaveLength(2);

    await castTestVote(service, db, "mixed", c, a);
    expect(await service.leaderboard("mixed")).toHaveLength(2);

    clock.advance(61_000);
    expect(await service.leaderboard("mixed")).toHaveLength(3);
  });

  it("drops a removed person or photo, and shows a new pool, at once", async () => {
    const { service, db } = await testService({ leaderboardCacheSeconds: 60 });
    const [a = "", b = "", c = ""] = await seed(service, [
      seedPerson(1),
      seedPerson(2),
      seedPerson(3),
    ]);
    await castTestVote(service, db, "mixed", a, b);
    await castTestVote(service, db, "mixed", c, b);
    expect(await service.leaderboard("mixed")).toHaveLength(3);

    await service.removePerson(c);
    expect((await service.leaderboard("mixed")).map((r) => r.personId)).not.toContain(c);

    const cover = (await service.leaderboard("mixed")).find((r) => r.personId === a)?.photo;
    await service.removePhoto(cover?.id ?? "");
    expect((await service.leaderboard("mixed")).find((r) => r.personId === a)?.photo).toBeNull();

    // A pool that didn't exist isn't remembered as missing.
    await expect(service.leaderboard("everyone")).rejects.toMatchObject({ code: "unknown_pool" });
    await service.createPool({ slug: "everyone", name: "Everyone", rule: {} });
    await expect(service.leaderboard("everyone")).resolves.toBeInstanceOf(Array);
  });
});
