import { describe, expect, it } from "vitest";
import { seed, seedPerson } from "../test/people";
import { testService } from "../test/pglite";

describe("Pools by rules", () => {
  it("offers Female, Male and Mixed, in that order", async () => {
    const { service } = await testService();

    await expect(service.listPools()).resolves.toEqual([
      { slug: "female", name: "Female" },
      { slug: "male", name: "Male" },
      { slug: "mixed", name: "Mixed" },
    ]);
  });

  it("puts each person in the pools their gender matches, and everyone in Mixed", async () => {
    const { service } = await testService();
    const [female, male, nonBinary] = await seed(service, [
      seedPerson(1, { gender: "female" }),
      seedPerson(2, { gender: "male" }),
      seedPerson(3, { gender: "non-binary" }),
    ]);

    await expect(service.poolsOf(female ?? "")).resolves.toEqual(["female", "mixed"]);
    await expect(service.poolsOf(male ?? "")).resolves.toEqual(["male", "mixed"]);
    await expect(service.poolsOf(nonBinary ?? "")).resolves.toEqual(["mixed"]);
  });

  it("only matches people from the chosen pool", async () => {
    const { service } = await testService();
    await service.seedPeople([
      seedPerson(1, { gender: "female" }),
      seedPerson(2, { gender: "female" }),
      seedPerson(3, { gender: "male" }),
    ]);

    for (let i = 0; i < 20; i++) {
      const m = await service.nextMatchup("female", "device-1");
      expect([m?.left.name, m?.right.name]).not.toContain("Person 3");
    }
    await expect(service.nextMatchup("male", "device-1")).resolves.toBeNull();
  });

  it("keeps a vote in one pool from changing the rating in another", async () => {
    const { service } = await testService();
    await service.seedPeople([
      seedPerson(1, { gender: "female" }),
      seedPerson(2, { gender: "female" }),
    ]);
    const m = await service.nextMatchup("female", "device-1");
    if (!m) throw new Error("no matchup");

    await service.castVote({
      voterId: "device-1",
      poolSlug: "female",
      winner: { personId: m.left.personId, photoId: m.left.photo.id },
      loser: { personId: m.right.personId, photoId: m.right.photo.id },
    });

    expect((await service.getEntry("female", m.left.personId))?.rating).toBeGreaterThan(1500);
    expect((await service.getEntry("mixed", m.left.personId))?.rating).toBe(1500);
  });

  it("moves a person between pools when their data is corrected", async () => {
    const { service } = await testService();
    const [id = ""] = await seed(service, [seedPerson(1, { gender: "male" }), seedPerson(2)]);

    await service.updatePerson(id, { gender: "female" });

    await expect(service.poolsOf(id)).resolves.toEqual(["female", "mixed"]);
  });
});
