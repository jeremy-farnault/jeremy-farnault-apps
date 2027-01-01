import { describe, expect, it } from "vitest";
import { seed, seedPerson } from "../test/people";
import { fakeImages, fakePhotoStore, testService } from "../test/pglite";

const image = new Uint8Array([1, 2, 3]);

describe("The admin's photos", () => {
  it("lists everyone with their live photos' count, fewest first", async () => {
    const { service } = await testService();
    const [anna = "", bea = ""] = await seed(service, [
      seedPerson(2, { name: "Anna" }),
      seedPerson(4, {
        name: "Bea",
        photos: [1, 2].map((i) => ({ url: `https://photos.test/bea-${i}.jpg`, credit: "B" })),
      }),
    ]);

    expect(await service.peoplePhotoCounts()).toEqual([
      { personId: anna, name: "Anna", livePhotos: 1 },
      { personId: bea, name: "Bea", livePhotos: 2 },
    ]);
  });

  it("adds a photo cut to the chosen crop, checked, stored and live, with no limit", async () => {
    const images = fakeImages();
    const photoStore = fakePhotoStore();
    const { service } = await testService({ images, photoStore });
    const [anna = ""] = await seed(service, [seedPerson(2), seedPerson(4)]);

    for (let i = 0; i < 6; i++) {
      await service.adminAddPhoto({
        personId: anna,
        image,
        contentType: "image/jpeg",
        credit: ` Jo ${i} `,
        crop: { x: 0.8, y: 0, width: 0.4, height: 0.5 },
      });
    }

    expect(photoStore.stored).toBe(6);
    expect(images.crops[0]).toEqual({ x: 0.6, y: 0, width: 0.4, height: 0.5 });
    const page = await service.getPerson(anna);
    expect(page?.photos).toHaveLength(7);
    expect(page?.photos.map((p) => p.credit)).toContain("Jo 0");
  });

  it("replaces a photo: the new one live, the old one removed", async () => {
    const { service } = await testService();
    const [anna = ""] = await seed(service, [seedPerson(2)]);
    const [old] = (await service.getPerson(anna))?.photos ?? [];

    const saved = await service.adminAddPhoto({
      personId: anna,
      image,
      contentType: "image/jpeg",
      credit: "",
      replaces: old?.id,
    });

    expect((await service.getPerson(anna))?.photos.map((p) => p.id)).toEqual([saved?.id]);
  });

  it("refuses unsafe photos, unknown people, and replacing another person's photo", async () => {
    const { service } = await testService({
      safetyCheck: { check: async () => ({ ok: false, reason: "Nudity" }) },
    });
    const [anna = "", bea = ""] = await seed(service, [seedPerson(2), seedPerson(4)]);
    const [beasPhoto] = (await service.getPerson(bea))?.photos ?? [];
    const add = (personId: string, replaces?: string) =>
      service.adminAddPhoto({ personId, image, contentType: "image/jpeg", credit: "", replaces });

    await expect(add(anna)).rejects.toMatchObject({ code: "unsafe_photo" });
    await expect(add("00000000-0000-0000-0000-000000000000")).rejects.toMatchObject({
      code: "unknown_person",
    });
    await expect(add(anna, beasPhoto?.id)).rejects.toMatchObject({ code: "unknown_report" });
    expect((await service.getPerson(bea))?.photos).toHaveLength(1);
  });
});
