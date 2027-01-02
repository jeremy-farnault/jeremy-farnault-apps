import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { entry, person, photo, pool } from "../db/schema";
import { seed, seedPerson } from "../test/people";
import {
  fakeCommons,
  fakeRemoteImages,
  fakeWikidata,
  testService,
  wikidataPerson,
} from "../test/pglite";
import type { CommonsPhoto, FamousPerson } from "./adapters";

const famous = (id: string): FamousPerson => ({
  wikidataId: id,
  name: `Famous ${id}`,
  description: null,
  sitelinks: 100,
  birthDate: "1985-01-01",
});

const commonsPhoto = (file: string): CommonsPhoto => ({
  file,
  url: `https://upload.wikimedia.org/wikipedia/commons/a/ab/${file}`,
  pageUrl: `https://commons.wikimedia.org/wiki/File:${file}`,
  author: "Jo Photographer",
  licence: "CC BY-SA 4.0",
});

async function setup() {
  const people = [
    wikidataPerson({ wikidataId: "Q900", name: "Ana", gender: "female", image: "Ana.jpg" }),
    wikidataPerson({ wikidataId: "Q901", name: "Bea", gender: "female", image: null }),
    wikidataPerson({ wikidataId: "Q902", name: "Kid", birthDate: "2014-01-01" }),
    wikidataPerson({ wikidataId: "Q903", name: "A band", isHuman: false }),
    wikidataPerson({ wikidataId: "Q1002", name: "Already here" }),
  ];
  const wikidata = fakeWikidata(
    people,
    ["Q900", "Q901", "Q902", "Q903", "Q1002", "Q999"].map(famous)
  );
  const remoteImages = fakeRemoteImages();
  const { service, db } = await testService({
    wikidata,
    remoteImages,
    commons: fakeCommons([commonsPhoto("Ana.jpg")]),
  });
  await seed(service, [seedPerson(2)]);
  return { service, db, wikidata, remoteImages };
}

describe("Bulk add", () => {
  it("adds a job group's new adult humans, approved, with their photo pending and credited", async () => {
    const { service, db, wikidata } = await setup();

    const result = await service.bulkAddBatch({ gender: "female", job: "actor", limit: 150 });

    expect(wikidata.famousQueries[0]).toMatchObject({ gender: "female", limit: 150 });
    expect(wikidata.famousQueries[0]?.occupations).toContain("Q33999");
    expect(result.found).toBe(6);
    expect(result.added.map((a) => [a.name, a.hasPhoto])).toEqual([
      ["Ana", true],
      ["Bea", false],
    ]);
    expect(result.skipped.map((s) => s.reason).sort()).toEqual([
      "already in Voter",
      "not a person",
      "not on Wikidata",
      "under 18",
    ]);
    const ana = result.added[0]?.personId ?? "";
    const [anasPhoto] = await db.select().from(photo).where(eq(photo.personId, ana));
    expect(anasPhoto).toMatchObject({
      status: "pending",
      url: "https://upload.wikimedia.org/wikipedia/commons/a/ab/Ana.jpg",
      credit: "Jo Photographer, CC BY-SA 4.0",
      source: "https://commons.wikimedia.org/wiki/File:Ana.jpg",
    });
    const [added] = await db
      .select({ status: person.status })
      .from(person)
      .where(eq(person.id, ana));
    expect(added?.status).toBe("approved");
    const pools = await db
      .select({ slug: pool.slug })
      .from(entry)
      .innerJoin(pool, eq(pool.id, entry.poolId))
      .where(eq(entry.personId, ana));
    expect(pools.map((p) => p.slug).sort()).toEqual(["female", "mixed"]);
  });

  it("adds nobody new when the same batch runs again", async () => {
    const { service } = await setup();
    await service.bulkAddBatch({ gender: "female", job: "actor", limit: 150 });

    const again = await service.bulkAddBatch({ gender: "female", job: "actor", limit: 150 });

    expect(again.added).toEqual([]);
    expect(again.skipped.filter((s) => s.reason === "already in Voter")).toHaveLength(3);
  });

  it("keeps added people out of matchups until their photo is copied", async () => {
    const { service, remoteImages } = await setup();
    const { added } = await service.bulkAddBatch({ gender: "female", job: "actor", limit: 150 });
    const ana = added[0]?.personId ?? "";
    const seen = async () => {
      const shown = new Set<string>();
      for (let i = 0; i < 20; i++) {
        const m = await service.nextMatchup("female", `device-${i}`);
        for (const side of [m?.left, m?.right]) if (side) shown.add(side.personId);
      }
      return shown;
    };

    expect((await seen()).has(ana)).toBe(false);
    await service.copyPhotos();
    // Copies fetch a card-sized version of the original.
    expect(remoteImages.fetched.some((url) => url.includes("Ana.jpg"))).toBe(true);
    expect((await seen()).has(ana)).toBe(true);
  });

  it("asks for at most 200 people a batch", async () => {
    const { service, wikidata } = await setup();

    await service.bulkAddBatch({ gender: "male", job: "athlete", limit: 5000 });

    expect(wikidata.famousQueries[0]?.limit).toBe(200);
  });
});
