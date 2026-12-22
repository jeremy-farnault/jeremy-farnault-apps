import { describe, expect, it } from "vitest";
import { seed, seedPerson } from "../test/people";
import { testService } from "../test/pglite";

type Service = Awaited<ReturnType<typeof testService>>["service"];

async function voteOn(service: Service, voterId: string, winnerId: string, loserId: string) {
  // Any live photo works for a vote; a matchup hands them out.
  const photos = new Map<string, string>();
  for (let i = 0; i < 200 && !(photos.has(winnerId) && photos.has(loserId)); i++) {
    const m = await service.nextMatchup("mixed", "photo-finder");
    for (const side of [m?.left, m?.right]) if (side) photos.set(side.personId, side.photo.id);
  }
  await service.castVote({
    voterId,
    poolSlug: "mixed",
    winner: { personId: winnerId, photoId: photos.get(winnerId) ?? "" },
    loser: { personId: loserId, photoId: photos.get(loserId) ?? "" },
  });
}

describe("Smart matchmaking", () => {
  it("shows under-voted people far more often than well-voted ones", async () => {
    const { service } = await testService();
    const ids = await seed(
      service,
      Array.from({ length: 6 }, (_, i) => seedPerson(i + 1))
    );
    const [a = "", b = "", c = "", d = "", newcomer1 = "", newcomer2 = ""] = ids;
    // a–d play many rounds among themselves, so their deviation drops.
    for (let round = 0; round < 6; round++) {
      for (const [w, l] of [
        [a, b],
        [c, d],
        [a, c],
        [b, d],
      ] as const) {
        await voteOn(service, `voter-${round}-${w}-${l}`, w, l);
      }
    }

    const appearances = new Map<string, number>();
    for (let i = 0; i < 150; i++) {
      const m = await service.nextMatchup("mixed", `fresh-${i}`);
      for (const side of [m?.left, m?.right]) {
        if (side) appearances.set(side.personId, (appearances.get(side.personId) ?? 0) + 1);
      }
    }
    const average = (people: string[]) =>
      people.reduce((sum, id) => sum + (appearances.get(id) ?? 0), 0) / people.length;
    expect(average([newcomer1, newcomer2])).toBeGreaterThan(1.5 * average([a, b, c, d]));
  });

  it("never offers a voter the same pair twice, voted or skipped", async () => {
    const { service } = await testService();
    await seed(
      service,
      Array.from({ length: 4 }, (_, i) => seedPerson(i + 1))
    );
    const pairs = new Set<string>();

    // Four people make six pairs: half voted, half skipped, then nothing is left.
    for (let i = 0; i < 6; i++) {
      const m = await service.nextMatchup("mixed", "device-1");
      if (!m) throw new Error(`ran out after ${i} matchups`);
      const key = [m.left.personId, m.right.personId].sort().join(":");
      expect(pairs.has(key)).toBe(false);
      pairs.add(key);
      const sides = {
        left: { personId: m.left.personId, photoId: m.left.photo.id },
        right: { personId: m.right.personId, photoId: m.right.photo.id },
      };
      if (i % 2 === 0) {
        await service.castVote({
          voterId: "device-1",
          poolSlug: "mixed",
          winner: sides.left,
          loser: sides.right,
        });
      } else {
        await service.skipMatchup({ voterId: "device-1", poolSlug: "mixed", ...sides });
      }
    }

    await expect(service.nextMatchup("mixed", "device-1")).resolves.toBeNull();
    // Another voter still has every pair ahead of them.
    await expect(service.nextMatchup("mixed", "device-2")).resolves.not.toBeNull();
  });

  it("leaves ratings untouched on a skip", async () => {
    const { service } = await testService();
    const [a = "", b = ""] = await seed(service, [seedPerson(1), seedPerson(2)]);
    const m = await service.nextMatchup("mixed", "device-1");
    if (!m) throw new Error("no matchup");

    await service.skipMatchup({
      voterId: "device-1",
      poolSlug: "mixed",
      left: { personId: m.left.personId, photoId: m.left.photo.id },
      right: { personId: m.right.personId, photoId: m.right.photo.id },
    });

    for (const id of [a, b]) {
      await expect(service.getEntry("mixed", id)).resolves.toMatchObject({
        rating: 1500,
        deviation: 350,
        voteCount: 0,
      });
    }
  });
});
