import { describe, expect, it } from "vitest";
import { seed, seedPerson } from "../test/people";
import { fakeClock, testService } from "../test/pglite";

type Service = Awaited<ReturnType<typeof testService>>["service"];

/** Votes on the voter's next matchup, left side wins. */
async function voteNext(service: Service, voterId: string, anonymous = false) {
  const m = await service.nextMatchup("mixed", voterId);
  if (!m) throw new Error("no matchup");
  await service.castVote({
    voterId,
    anonymous,
    poolSlug: "mixed",
    winner: { personId: m.left.personId, photoId: m.left.photo.id },
    loser: { personId: m.right.personId, photoId: m.right.photo.id },
  });
  return [m.left.personId, m.right.personId].sort().join(":");
}

describe("Anonymous voters and accounts", () => {
  it("rate-limits anonymous devices but not signed-in voters", async () => {
    const clock = fakeClock();
    const { service } = await testService({ clock });
    await seed(
      service,
      Array.from({ length: 12 }, (_, i) => seedPerson(i + 1))
    );

    for (let i = 0; i < 30; i++) await voteNext(service, "device:a", true);
    await expect(voteNext(service, "device:a", true)).rejects.toThrow("Slow down");

    clock.advance(61_000);
    await expect(voteNext(service, "device:a", true)).resolves.toBeTruthy();

    for (let i = 0; i < 31; i++) await voteNext(service, "user:b");
  });

  it("moves a device's votes into the account without losing or duplicating any", async () => {
    const { service } = await testService();
    await seed(
      service,
      Array.from({ length: 5 }, (_, i) => seedPerson(i + 1))
    );
    const devicePairs = new Set<string>();
    for (let i = 0; i < 3; i++) devicePairs.add(await voteNext(service, "device:phone", true));
    await voteNext(service, "user:jeremy");

    await service.mergeVoter("device:phone", "user:jeremy");
    await service.mergeVoter("device:phone", "user:jeremy");

    await expect(service.voteCount("user:jeremy")).resolves.toBe(4);
    await expect(service.voteCount("device:phone")).resolves.toBe(0);
    // The pairs voted on the phone aren't offered to the account again, on any device.
    for (let i = 0; i < 6; i++) {
      const pair = await voteNext(service, "user:jeremy");
      expect(devicePairs.has(pair)).toBe(false);
    }
  });

  it("carries preferences over on a first sign-in, and keeps the account's after", async () => {
    const { service } = await testService();
    await service.setPreferences("device:phone", { poolSlug: "female", livingOnly: true });
    await service.mergeVoter("device:phone", "user:jeremy");

    await expect(service.getPreferences("user:jeremy")).resolves.toEqual({
      poolSlug: "female",
      livingOnly: true,
    });

    await service.setPreferences("device:laptop", { poolSlug: "male" });
    await service.mergeVoter("device:laptop", "user:jeremy");
    await expect(service.getPreferences("user:jeremy")).resolves.toEqual({
      poolSlug: "female",
      livingOnly: true,
    });
  });
});
