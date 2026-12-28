import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import * as schema from "../db/schema";
import { seed, seedPerson, votesInOrder } from "../test/people";
import { fakeClock, testService } from "../test/pglite";

const names = (top: { people: { name: string }[] } | null) => top?.people.map((p) => p.name);

describe("Shared top 10", () => {
  it("saves the list as it is, and reads it back unchanged after more votes", async () => {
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
    await vote("mixed", a, b, me);
    await vote("mixed", b, c, me);
    const before = names(await service.yourTop(me, "mixed"));

    const id = (await service.shareTop(me, "mixed")) ?? "";
    // Someone new to the list wins after sharing, so the live list must change, whatever
    // order same-millisecond votes replay in.
    for (const loser of [a, b, c]) await vote("mixed", d, loser, me);

    const shared = await service.sharedTop(id);
    expect(shared).toMatchObject({ poolSlug: "mixed", poolName: "Mixed" });
    expect(names(shared)).toEqual(before);
    expect(names(await service.yourTop(me, "mixed"))).not.toEqual(before);
    expect(shared?.people[0]?.photoUrl).toBeTruthy();
  });

  it("holds nothing about the voter, and has a short random id", async () => {
    const clock = fakeClock();
    const { service, db } = await testService({ clock });
    const vote = votesInOrder(service, db, clock);
    const [a = "", b = "", c = ""] = await seed(service, [
      seedPerson(1),
      seedPerson(2),
      seedPerson(3),
    ]);
    const me = "device:secret-device-id";
    await vote("mixed", a, b, me);
    await vote("mixed", b, c, me);

    const id = (await service.shareTop(me, "mixed")) ?? "";
    const [row] = await db.select().from(schema.sharedTop).where(eq(schema.sharedTop.id, id));

    expect(id).toMatch(/^[0-9a-f]{12}$/);
    expect(JSON.stringify(row)).not.toContain("secret-device-id");
    expect(Object.keys(row ?? {}).sort()).toEqual(["createdAt", "id", "personIds", "poolId"]);
  });

  it("leaves out removed people, gives null for an unknown id, and needs a list to share", async () => {
    const clock = fakeClock();
    const { service, db } = await testService({ clock });
    const vote = votesInOrder(service, db, clock);
    const [a = "", b = "", c = ""] = await seed(service, [
      seedPerson(1),
      seedPerson(2),
      seedPerson(3),
    ]);
    const me = "device:me";
    expect(await service.shareTop(me, "mixed")).toBeNull();
    await vote("mixed", a, b, me);
    await vote("mixed", b, c, me);
    const id = (await service.shareTop(me, "mixed")) ?? "";

    await db.update(schema.person).set({ status: "rejected" }).where(eq(schema.person.id, b));

    const shared = await service.sharedTop(id);
    expect(names(shared)).not.toContain("Person 2");
    expect(shared?.people.map((p) => p.rank)).toEqual([1, 2]);
    expect(await service.sharedTop("nope")).toBeNull();
  });
});
