import { describe, expect, it } from "vitest";
import { seed, seedPerson } from "../test/people";
import { testService } from "../test/pglite";

describe("Photo sheet", () => {
  it("gives each side all its live photos, minus the ones this voter reported", async () => {
    const { service } = await testService();
    const photos = (n: number) =>
      [1, 2, 3].map((i) => ({
        url: `https://example.com/${n}-${i}.jpg`,
        credit: `Credit ${n}-${i}`,
      }));
    const [anna = "", bea = ""] = await seed(service, [
      seedPerson(2, { photos: photos(2) }),
      seedPerson(4, { photos: photos(4) }),
    ]);
    const before = await service.nextMatchup("female", "device-1");
    const annaSide = before?.left.personId === anna ? before.left : before?.right;
    expect(annaSide?.photos.map((p) => p.credit).sort()).toEqual([
      "Credit 2-1",
      "Credit 2-2",
      "Credit 2-3",
    ]);

    const reported = annaSide?.photos.find((p) => p.id !== annaSide.photo.id);
    await service.reportPhoto("device-1", reported?.id ?? "", "copyright");

    const after = await service.nextMatchup("female", "device-1");
    const sides = [after?.left, after?.right];
    const annaAfter = sides.find((s) => s?.personId === anna);
    expect(annaAfter?.photos).toHaveLength(2);
    expect(annaAfter?.photos.map((p) => p.id)).not.toContain(reported?.id);
    expect(sides.find((s) => s?.personId === bea)?.photos).toHaveLength(3);
    // Someone else still sees all of them.
    const other = await service.nextMatchup("female", "device-2");
    expect([other?.left, other?.right].find((s) => s?.personId === anna)?.photos).toHaveLength(3);
  });
});
