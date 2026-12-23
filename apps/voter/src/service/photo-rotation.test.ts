import { describe, expect, it } from "vitest";
import { seed, seedPerson } from "../test/people";
import { testService } from "../test/pglite";

const photos = (name: string, count: number) =>
  Array.from({ length: count }, (_, i) => ({
    url: `https://example.com/${name}-${i + 1}.jpg`,
    credit: "x",
  }));

describe("Photo rotation", () => {
  it("shows every live photo of a person over time", async () => {
    const { service } = await testService();
    const [anna = ""] = await seed(service, [
      seedPerson(1, { photos: photos("anna", 3) }),
      seedPerson(2),
    ]);

    const shown = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const m = await service.nextMatchup("mixed", `voter-${i}`);
      const side = [m?.left, m?.right].find((s) => s?.personId === anna);
      if (side) shown.add(side.photo.url);
    }
    expect(shown.size).toBe(3);
  });

  it("shows the photos that win more, more often", async () => {
    const { service } = await testService();
    const [anna = "", bea = ""] = await seed(service, [
      seedPerson(1, { photos: photos("anna", 2) }),
      seedPerson(2),
    ]);
    const page = await service.getPerson(anna);
    const [good, bad] = page?.photos ?? [];
    const beaPhoto = (await service.getPerson(bea))?.photos[0];
    if (!good || !bad || !beaPhoto) throw new Error("missing photos");

    // Anna wins with the good photo and loses with the bad one, ten times each.
    for (let i = 0; i < 10; i++) {
      await service.castVote({
        voterId: `v${i}`,
        poolSlug: "mixed",
        winner: { personId: anna, photoId: good.id },
        loser: { personId: bea, photoId: beaPhoto.id },
      });
      await service.castVote({
        voterId: `w${i}`,
        poolSlug: "mixed",
        winner: { personId: bea, photoId: beaPhoto.id },
        loser: { personId: anna, photoId: bad.id },
      });
    }

    const counts = new Map<string, number>();
    for (let i = 0; i < 200; i++) {
      const m = await service.nextMatchup("mixed", `fresh-${i}`);
      const side = [m?.left, m?.right].find((s) => s?.personId === anna);
      if (side) counts.set(side.photo.id, (counts.get(side.photo.id) ?? 0) + 1);
    }
    expect(counts.get(good.id) ?? 0).toBeGreaterThan(3 * (counts.get(bad.id) ?? 0));
    expect(counts.get(bad.id) ?? 0).toBeGreaterThan(0);
  });
});
