import { describe, expect, it } from "vitest";
import { seed, seedPerson } from "../test/people";
import { fakePhotoStore, testService } from "../test/pglite";

const image = new Uint8Array([1, 2, 3]);

describe("Photo uploads", () => {
  it("puts a photo that passes the check live straight away, with its credit", async () => {
    const { service } = await testService();
    const [anna = ""] = await seed(service, [seedPerson(1, { photos: [] }), seedPerson(2)]);

    await service.addPhoto({
      userId: "user-1",
      personId: anna,
      image,
      contentType: "image/jpeg",
      credit: "  Jane Doe, CC BY 4.0 ",
      source: "https://commons.wikimedia.org/wiki/File:Anna.jpg",
    });

    const page = await service.getPerson(anna);
    expect(page?.photos).toMatchObject([{ credit: "Jane Doe, CC BY 4.0" }]);
    // With a live photo, she can now be matched.
    await expect(service.nextMatchup("mixed", "device-1")).resolves.not.toBeNull();
  });

  it("rejects a photo that fails the check, with the reason, and never stores it", async () => {
    const photoStore = fakePhotoStore();
    const { service } = await testService({
      photoStore,
      safetyCheck: { check: async () => ({ ok: false, reason: "Nudity" }) },
    });
    const [anna = ""] = await seed(service, [seedPerson(1, { photos: [] })]);

    await expect(
      service.addPhoto({
        userId: "user-1",
        personId: anna,
        image,
        contentType: "image/jpeg",
        credit: "x",
      })
    ).rejects.toMatchObject({ code: "unsafe_photo", message: "Nudity" });
    expect(photoStore.stored).toBe(0);
    expect((await service.getPerson(anna))?.photos).toEqual([]);
  });

  it("limits how many photos one user adds to one person", async () => {
    const { service } = await testService();
    const [anna = "", bea = ""] = await seed(service, [seedPerson(1), seedPerson(2)]);
    const add = (userId: string, personId: string) =>
      service.addPhoto({ userId, personId, image, contentType: "image/jpeg", credit: "x" });

    for (let i = 0; i < 3; i++) await add("user-1", anna);
    await expect(add("user-1", anna)).rejects.toMatchObject({ code: "photo_limit" });
    // Other people, and other users, aren't affected.
    await expect(add("user-1", bea)).resolves.toBeTruthy();
    await expect(add("user-2", anna)).resolves.toBeTruthy();
  });

  it("only takes photos of approved people", async () => {
    const { service } = await testService();

    await expect(
      service.addPhoto({
        userId: "user-1",
        personId: "00000000-0000-0000-0000-000000000000",
        image,
        contentType: "image/jpeg",
        credit: "x",
      })
    ).rejects.toMatchObject({ code: "unknown_person" });
  });
});
