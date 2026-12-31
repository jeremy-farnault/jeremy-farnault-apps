import { describe, expect, it } from "vitest";
import { seed, seedPerson } from "../test/people";
import { fakeImages, fakePhotoSource, fakeRemoteImages, testService } from "../test/pglite";
import type { PhotoCandidate } from "./adapters";

const candidate = (id: string, overrides: Partial<PhotoCandidate> = {}): PhotoCandidate => ({
  source: "commons",
  sourceId: id,
  url: `https://upload.wikimedia.org/wikipedia/commons/a/ab/${id}.jpg`,
  imageUrl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${id}.jpg/1280px-${id}.jpg`,
  previewUrl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${id}.jpg/500px-${id}.jpg`,
  width: 2000,
  height: 3000,
  takenAt: "2025-01-01",
  title: `Photo ${id}`,
  author: `Author ${id}`,
  licence: { name: "CC BY-SA 4.0", url: "https://creativecommons.org/licenses/by-sa/4.0" },
  pageUrl: `https://commons.wikimedia.org/wiki/File:${id}.jpg`,
  ...overrides,
});

describe("Photo picker", () => {
  it("offers freely licensed candidates only, minus photos Voter already has", async () => {
    const kept = candidate("kept");
    const source = fakePhotoSource("Wikimedia Commons", [
      candidate("good"),
      candidate("nc", { licence: { name: "CC BY-NC 2.0", url: null } }),
      candidate("nd", { licence: { name: "CC BY-ND 4.0", url: null } }),
      candidate("cc0", { licence: { name: "CC0", url: null } }),
      kept,
    ]);
    const { service } = await testService({ photoSources: [source] });
    const [anna = ""] = await seed(service, [seedPerson(2)]);
    await service.keepCandidate(anna, kept);

    const { candidates, failures } = await service.photoCandidates(anna);

    expect(candidates.map((c) => c.sourceId).sort()).toEqual(["cc0", "good"]);
    expect(failures).toEqual([]);
  });

  it("keeps a candidate: cut to card size, checked, stored, live and credited", async () => {
    const images = fakeImages();
    const remoteImages = fakeRemoteImages();
    const { service } = await testService({ images, remoteImages });
    const [anna = ""] = await seed(service, [seedPerson(2), seedPerson(4)]);
    const photo = candidate("best");

    await service.keepCandidate(anna, photo);

    expect(remoteImages.fetched).toEqual([photo.imageUrl]);
    expect(images.crops).toEqual([undefined]);
    const page = await service.getPerson(anna);
    expect(page?.photos.map((p) => p.credit)).toContain("Author best, CC BY-SA 4.0");
    // It's in matchups straight away.
    const shown = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const m = await service.nextMatchup("mixed", `device-${i}`);
      for (const side of [m?.left, m?.right])
        if (side?.personId === anna) shown.add(side.photo.credit);
    }
    expect(shown.has("Author best, CC BY-SA 4.0")).toBe(true);
    await expect(service.keepCandidate(anna, photo)).rejects.toMatchObject({ code: "duplicate" });
  });

  it("refuses unsafe photos, other licences and other image sites", async () => {
    const { service } = await testService({
      safetyCheck: { check: async () => ({ ok: false, reason: "Nudity" }) },
    });
    const [anna = ""] = await seed(service, [seedPerson(2)]);

    await expect(service.keepCandidate(anna, candidate("a"))).rejects.toMatchObject({
      code: "unsafe_photo",
    });
    await expect(
      service.keepCandidate(anna, candidate("b", { licence: { name: "CC BY-NC 2.0", url: null } }))
    ).rejects.toMatchObject({ code: "licence" });
    await expect(
      service.keepCandidate(anna, candidate("c", { imageUrl: "https://evil.example/c.jpg" }))
    ).rejects.toMatchObject({ code: "invalid_photo" });
  });

  it("still offers one site's candidates when another fails, naming the failing one", async () => {
    const { service } = await testService({
      photoSources: [
        fakePhotoSource("Wikimedia Commons", [candidate("a")]),
        fakePhotoSource("Flickr", [], { failing: true }),
      ],
    });
    const [anna = ""] = await seed(service, [seedPerson(2)]);

    const { candidates, failures } = await service.photoCandidates(anna);

    expect(candidates.map((c) => c.sourceId)).toEqual(["a"]);
    expect(failures).toEqual(["Flickr"]);
  });

  it("ranks both sites' candidates together", async () => {
    const { service } = await testService({
      photoSources: [
        fakePhotoSource("Wikimedia Commons", [candidate("old", { takenAt: "2004-01-01" })]),
        fakePhotoSource("Flickr", [
          candidate("new", {
            source: "flickr",
            imageUrl: "https://live.staticflickr.com/1/new_h.jpg",
            url: "https://www.flickr.com/photos/x/new",
            pageUrl: "https://www.flickr.com/photos/x/new",
          }),
        ]),
      ],
    });
    const [anna = ""] = await seed(service, [seedPerson(2)]);

    const { candidates } = await service.photoCandidates(anna);

    expect(candidates.map((c) => `${c.source}:${c.sourceId}`)).toEqual([
      "flickr:new",
      "commons:old",
    ]);
    await expect(
      service.keepCandidate(anna, candidates[0] as PhotoCandidate)
    ).resolves.toBeTruthy();
  });

  it("lists people needing photos, fewest first", async () => {
    const { service } = await testService();
    const [anna = "", bea = ""] = await seed(service, [
      seedPerson(2, { name: "Anna" }),
      seedPerson(4, {
        name: "Bea",
        photos: [1, 2, 3].map((i) => ({ url: `https://photos.test/bea-${i}.jpg`, credit: "B" })),
      }),
    ]);

    const list = await service.peopleNeedingPhotos();

    expect(list.map((p) => p.personId)).toContain(anna);
    expect(list.map((p) => p.personId)).not.toContain(bea);
    expect(list.find((p) => p.personId === anna)?.livePhotos).toBe(1);
  });
});

describe("Cropping a kept photo", () => {
  it("cuts the card from the crop chosen in the picker, kept inside the photo", async () => {
    const images = fakeImages();
    const { service } = await testService({ images });
    const [anna = ""] = await seed(service, [seedPerson(2)]);

    await service.keepCandidate(anna, candidate("a"), { x: 0.2, y: 0.1, width: 0.5, height: 0.5 });
    await service.keepCandidate(anna, candidate("b"), { x: 0.8, y: 0, width: 0.4, height: 0.4 });
    await service.keepCandidate(anna, candidate("c"), { x: Number.NaN, y: 0, width: 1, height: 1 });

    expect(images.crops).toEqual([
      { x: 0.2, y: 0.1, width: 0.5, height: 0.5 },
      { x: 0.6, y: 0, width: 0.4, height: 0.4 },
      undefined,
    ]);
  });
});

describe("Turning photos down", () => {
  it("keeps a turned-down candidate out for that person only", async () => {
    const source = fakePhotoSource("Wikimedia Commons", [candidate("a"), candidate("b")]);
    const { service } = await testService({ photoSources: [source] });
    const [anna = "", bea = ""] = await seed(service, [seedPerson(2), seedPerson(4)]);

    await service.turnDownCandidate(anna, "commons", "a");
    await service.turnDownCandidate(anna, "commons", "a");

    const ids = async (id: string) =>
      (await service.photoCandidates(id)).candidates.map((c) => c.sourceId).sort();
    expect(await ids(anna)).toEqual(["b"]);
    expect(await ids(bea)).toEqual(["a", "b"]);
  });

  it("doesn't offer back a kept photo the admin later removed", async () => {
    const kept = candidate("kept");
    const { service } = await testService({
      photoSources: [fakePhotoSource("Wikimedia Commons", [kept])],
    });
    const [anna = ""] = await seed(service, [seedPerson(2)]);
    const saved = await service.keepCandidate(anna, kept);

    await service.removePhoto(saved?.id ?? "");

    expect((await service.photoCandidates(anna)).candidates).toEqual([]);
  });
});
