import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import * as schema from "../db/schema";
import { seedPerson } from "../test/people";
import { fakePhotoStore, fakeRemoteImages, testService } from "../test/pglite";

const commons = (n: number) =>
  `https://upload.wikimedia.org/wikipedia/commons/a/ab/Person_${n}.jpg`;
const wikimediaPerson = (n: number) =>
  seedPerson(n, { photos: [{ url: commons(n), credit: `Photographer ${n}, CC BY-SA 4.0` }] });

async function setup() {
  const remoteImages = fakeRemoteImages();
  const photoStore = fakePhotoStore();
  const t = await testService({ remoteImages, photoStore });
  const photos = () => t.db.select().from(schema.photo);
  return { ...t, remoteImages, photoStore, photos };
}

describe("Voter's own photo copies", () => {
  it("goes live with Voter's copy, keeping Wikimedia as the original and the credit", async () => {
    const { service, remoteImages, photos } = await setup();

    await service.seedPeople([wikimediaPerson(1)]);

    const [saved] = await photos();
    expect(saved).toMatchObject({
      status: "live",
      url: "https://photos.test/1.jpg",
      originalUrl: commons(1),
      credit: "Photographer 1, CC BY-SA 4.0",
    });
    // The 500 px thumbnail is what gets copied.
    expect(remoteImages.fetched).toEqual([
      "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Person_1.jpg/500px-Person_1.jpg",
    ]);
  });

  it("keeps a photo that can't be copied pending, with the reason, never live", async () => {
    const { service, remoteImages, photos } = await setup();
    remoteImages.failing.add("Person_1");

    await service.seedPeople([wikimediaPerson(1)]);

    const [saved] = await photos();
    expect(saved).toMatchObject({
      status: "pending",
      url: commons(1),
      pendingReason: "The photo's site answered 429",
    });
    await expect(service.pendingPhotos()).resolves.toEqual([
      expect.objectContaining({ personName: "Person 1", reason: "The photo's site answered 429" }),
    ]);
    // Not shown anywhere: no live photo means no matchups.
    await service.seedPeople([wikimediaPerson(2)]);
    expect(await service.nextMatchups("mixed", "user:1", { count: 3 })).toEqual([]);
  });

  it("doesn't add a photo twice when seeding again after it was copied", async () => {
    const { service, photos } = await setup();
    await service.seedPeople([wikimediaPerson(1)]);

    await service.seedPeople([wikimediaPerson(1)]);

    expect(await photos()).toHaveLength(1);
  });

  it("copies the photos still on Wikimedia, puts pending ones live, and does nothing the second time", async () => {
    const { service, db, remoteImages, photos } = await setup();
    // As before this ticket: live photos served by Wikimedia.
    remoteImages.failing.add("Person_");
    await service.seedPeople([wikimediaPerson(1), wikimediaPerson(2)]);
    const [first] = await photos();
    await db
      .update(schema.photo)
      .set({ status: "live", pendingReason: null })
      .where(eq(schema.photo.id, first?.id ?? ""));
    expect(await service.uncopiedPhotoCount()).toBe(2);
    remoteImages.failing.clear();

    await expect(service.copyPhotos()).resolves.toEqual({ copied: 2, failed: [] });

    expect((await photos()).every((p) => p.status === "live" && p.originalUrl !== null)).toBe(true);
    expect(await service.uncopiedPhotoCount()).toBe(0);
    await expect(service.copyPhotos()).resolves.toEqual({ copied: 0, failed: [] });
  });

  it("leaves a live photo as it is when its copy fails", async () => {
    const { service, db, remoteImages, photos } = await setup();
    remoteImages.failing.add("Person_1");
    await service.seedPeople([wikimediaPerson(1)]);
    await db.update(schema.photo).set({ status: "live", pendingReason: null });

    const result = await service.copyPhotos();

    expect(result.copied).toBe(0);
    expect(result.failed).toHaveLength(1);
    const [saved] = await photos();
    expect(saved).toMatchObject({ status: "live", url: commons(1), pendingReason: null });
  });

  it("leaves uploads and other photos alone", async () => {
    const { service, remoteImages } = await setup();

    await service.seedPeople([seedPerson(1)]);

    expect(remoteImages.fetched).toEqual([]);
    await expect(service.copyPhotos()).resolves.toEqual({ copied: 0, failed: [] });
  });
});
