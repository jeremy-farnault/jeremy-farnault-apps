import { describe, expect, it } from "vitest";
import { castTestVote, seed, seedPerson } from "../test/people";
import { testService } from "../test/pglite";

type Service = Awaited<ReturnType<typeof testService>>["service"];

const image = new Uint8Array([1]);
const photoOf = async (service: Service, personId: string) => {
  const found = (await service.getPerson(personId))?.photos[0];
  if (!found) throw new Error("no photo");
  return found;
};

describe("Reports and moderation", () => {
  it("stops showing a reported photo to its reporter at once, and queues it", async () => {
    const { service } = await testService();
    const [anna = ""] = await seed(service, [seedPerson(1), seedPerson(2), seedPerson(3)]);
    const annaPhoto = await photoOf(service, anna);

    await service.reportPhoto("device-1", annaPhoto.id, "wrong_person");

    for (let i = 0; i < 20; i++) {
      const m = await service.nextMatchup("mixed", "device-1");
      expect([m?.left.personId, m?.right.personId]).not.toContain(anna);
    }
    const [queued] = await service.openReports();
    expect(queued).toMatchObject({
      reason: "wrong_person",
      person: { personId: anna, name: "Person 1" },
      photo: { photoId: annaPhoto.id },
    });
  });

  it("queues takedown requests for a photo or a whole person, with the contact", async () => {
    const { service } = await testService();
    const [anna = ""] = await seed(service, [seedPerson(1)]);
    const annaPhoto = await photoOf(service, anna);

    await service.requestTakedown({
      personId: anna,
      photoId: annaPhoto.id,
      name: "Jane Doe",
      email: "jane@example.com",
      details: "I took this photo",
    });
    await service.requestTakedown({
      personId: anna,
      name: "Agent",
      email: "agent@example.com",
      details: "",
    });

    expect((await service.openReports()).map((r) => [r.reason, r.contactEmail, !!r.photo])).toEqual(
      [
        ["copyright", "jane@example.com", true],
        ["removal_request", "agent@example.com", false],
      ]
    );
  });

  it("removes a photo from every matchup and list at once, resolving its reports", async () => {
    const { service } = await testService();
    const [anna = ""] = await seed(service, [seedPerson(1), seedPerson(2)]);
    const annaPhoto = await photoOf(service, anna);
    await service.reportPhoto("device-1", annaPhoto.id, "inappropriate");

    await service.removePhoto(annaPhoto.id);

    await expect(service.nextMatchup("mixed", "device-2")).resolves.toBeNull();
    expect((await service.getPerson(anna))?.photos).toEqual([]);
    await expect(service.openReports()).resolves.toEqual([]);
  });

  it("removes a person from every pool and leaderboard", async () => {
    const { service, db } = await testService();
    const [anna = "", bea = ""] = await seed(service, [seedPerson(1), seedPerson(2)]);
    await castTestVote(service, db, "mixed", anna, bea);

    await service.removePerson(anna);

    expect((await service.leaderboard("mixed")).map((r) => r.personId)).toEqual([bea]);
    await expect(service.getPerson(anna)).resolves.toBeNull();
  });

  it("revokes upload rights after repeated removals, and on demand", async () => {
    const { service } = await testService();
    const [anna = "", bea = "", carl = ""] = await seed(service, [
      seedPerson(1),
      seedPerson(2),
      seedPerson(3),
    ]);
    const add = (userId: string, personId: string) =>
      service.addPhoto({ userId, personId, image, contentType: "image/jpeg", credit: "x" });

    for (const personId of [anna, bea, carl]) {
      const added = await add("troll", personId);
      if (added) await service.removePhoto(added.id);
    }
    await expect(add("troll", anna)).rejects.toMatchObject({ code: "upload_banned" });

    await service.revokeUploads("user-2");
    await expect(add("user-2", anna)).rejects.toMatchObject({ code: "upload_banned" });
  });

  it("counts new anonymous votes less once the admin down-weights them", async () => {
    const { service } = await testService();
    const [a = "", b = "", c = "", d = ""] = await seed(service, [
      seedPerson(1),
      seedPerson(2),
      seedPerson(3),
      seedPerson(4),
    ]);
    const [pa, pb, pc, pd] = await Promise.all([a, b, c, d].map((id) => photoOf(service, id)));
    if (!pa || !pb || !pc || !pd) throw new Error("no photos");

    await service.setAnonymousVoteWeight(0.25);
    await service.castVote({
      voterId: "device-1",
      anonymous: true,
      poolSlug: "mixed",
      winner: { personId: a, photoId: pa.id },
      loser: { personId: b, photoId: pb.id },
    });
    await service.castVote({
      voterId: "user-1",
      poolSlug: "mixed",
      winner: { personId: c, photoId: pc.id },
      loser: { personId: d, photoId: pd.id },
    });

    const anonymousGain = ((await service.getEntry("mixed", a))?.rating ?? 0) - 1500;
    const accountGain = ((await service.getEntry("mixed", c))?.rating ?? 0) - 1500;
    expect(anonymousGain).toBeGreaterThan(0);
    expect(anonymousGain).toBeLessThan(accountGain);
    await expect(service.getAnonymousVoteWeight()).resolves.toBe(0.25);
  });

  it("can dismiss a report", async () => {
    const { service } = await testService();
    const [anna = ""] = await seed(service, [seedPerson(1)]);
    await service.reportPhoto("device-1", (await photoOf(service, anna)).id, "copyright");
    const [queued] = await service.openReports();

    await service.dismissReport(queued?.reportId ?? "");

    await expect(service.openReports()).resolves.toEqual([]);
  });
});
