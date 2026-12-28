import { describe, expect, it } from "vitest";
import { seed, seedPerson, votesInOrder } from "../test/people";
import { fakeClock, testService } from "../test/pglite";

const names = (top: { people: { name: string }[] }) => top.people.map((p) => p.name);

describe("Your top 10", () => {
  it("ranks the voter's own votes, ignoring skips and other voters", async () => {
    const clock = fakeClock();
    const { service, db } = await testService({ clock });
    const vote = votesInOrder(service, db, clock);
    const [a = "", b = "", c = "", d = ""] = await seed(service, [
      seedPerson(1),
      seedPerson(2),
      seedPerson(3),
      seedPerson(4),
    ]);
    const me = "device:me";
    // Person 3 beats everyone, Person 1 beats Person 2 and 4, Person 2 beats Person 4.
    for (const [w, l] of [
      [c, a],
      [c, b],
      [c, d],
      [a, b],
      [a, d],
      [b, d],
    ] as const) {
      await vote("mixed", w, l, me);
    }
    // Everyone else thinks the opposite, loudly.
    for (let i = 0; i < 5; i++) {
      await vote("mixed", d, c, `device:other-${i}`);
      await vote("mixed", b, a, `device:other-${i}`);
    }
    await service.skipMatchup({
      voterId: me,
      poolSlug: "mixed",
      left: { personId: d, photoId: (await service.getPerson(d))?.photos[0]?.id ?? "" },
      right: { personId: c, photoId: (await service.getPerson(c))?.photos[0]?.id ?? "" },
    });

    const top = await service.yourTop(me, "mixed");

    expect(top.votes).toBe(6);
    expect(names(top)).toEqual(["Person 3", "Person 1", "Person 2", "Person 4"]);
    expect(top.people.map((p) => p.rank)).toEqual([1, 2, 3, 4]);
    expect(top.people[0]?.photoUrl).toBeTruthy();
  });

  it("stays empty below 3 people with votes, and keeps to 10", async () => {
    const clock = fakeClock();
    const { service, db } = await testService({ clock });
    const vote = votesInOrder(service, db, clock);
    const ids = await seed(
      service,
      Array.from({ length: 12 }, (_, i) => seedPerson(i + 1))
    );
    const me = "device:me";
    await vote("mixed", ids[0] ?? "", ids[1] ?? "", me);
    expect(await service.yourTop(me, "mixed")).toMatchObject({ votes: 1, people: [] });

    for (let i = 1; i < 11; i++) {
      await vote("mixed", ids[i] ?? "", ids[i + 1] ?? "", me);
    }
    const top = await service.yourTop(me, "mixed");
    expect(top.votes).toBe(11);
    expect(top.people).toHaveLength(10);
    // Another voter's list is their own.
    expect(await service.yourTop("device:else", "mixed")).toMatchObject({ votes: 0, people: [] });
  });

  it("gives each pool the voter's vote count with its queue", async () => {
    const clock = fakeClock();
    const { service, db } = await testService({ clock });
    const vote = votesInOrder(service, db, clock);
    const [a = "", b = ""] = await seed(service, [seedPerson(2), seedPerson(4)]);
    await vote("mixed", a, b, "device:me");

    const pools = await service.matchupsForPools("device:me");

    expect(pools.find((p) => p.slug === "mixed")?.myVotes).toBe(1);
    expect(pools.find((p) => p.slug === "female")?.myVotes).toBe(0);
  });
});
