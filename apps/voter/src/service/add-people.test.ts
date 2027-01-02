import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { entry, person, pool } from "../db/schema";
import { famousPeopleQuery } from "../lib/wikidata";
import { seed, seedPerson } from "../test/people";
import { fakeWikidata, testService, wikidataPerson } from "../test/pglite";
import type { FamousPerson } from "./adapters";

const famous = (id: string, overrides: Partial<FamousPerson> = {}): FamousPerson => ({
  wikidataId: id,
  name: `Famous ${id}`,
  description: "actor",
  sitelinks: 100,
  birthDate: "1985-01-01",
  ...overrides,
});

describe("Adding famous people", () => {
  it("lists only people Voter doesn't have, in any status, and adults only", async () => {
    const wikidata = fakeWikidata(
      [],
      [
        famous("Q1001"), // seeded below, approved
        famous("Q900"),
        famous("Q901", { birthDate: "2012-05-01" }),
        famous("Q902", { birthDate: null }),
        famous("Q903"),
      ]
    );
    const { service, db } = await testService({ wikidata });
    await seed(service, [seedPerson(1)]);
    await db.insert(person).values({ wikidataId: "Q903", name: "Rejected", status: "rejected" });

    const list = await service.famousPeople({ gender: "female", job: "actor" });

    expect(list.map((p) => p.wikidataId)).toEqual(["Q900"]);
    // Asked once, then kept.
    await service.famousPeople({ gender: "female", job: "actor" });
    expect(wikidata.famousQueries).toHaveLength(1);
  });

  it("adds people approved, in their pools, with no photo yet", async () => {
    const wikidata = fakeWikidata([
      wikidataPerson({ wikidataId: "Q900", name: "Ana", gender: "female" }),
      wikidataPerson({ wikidataId: "Q901", name: "Ben", gender: "male" }),
    ]);
    const { service, db } = await testService({ wikidata });

    const { added, skipped } = await service.addFamousPeople(["Q900", "Q901"]);

    expect(added.map((a) => a.name)).toEqual(["Ana", "Ben"]);
    expect(skipped).toEqual([]);
    const pools = async (personId: string) =>
      (
        await db
          .select({ slug: pool.slug })
          .from(entry)
          .innerJoin(pool, eq(pool.id, entry.poolId))
          .where(eq(entry.personId, personId))
      )
        .map((p) => p.slug)
        .sort();
    expect(await pools(added[0]?.personId ?? "")).toEqual(["female", "mixed"]);
    expect(await pools(added[1]?.personId ?? "")).toEqual(["male", "mixed"]);
    const page = await service.getPerson(added[0]?.personId ?? "");
    expect(page?.photos).toEqual([]);
    // They show in the admin's photo list with no photo, out of matchups.
    expect(await service.peoplePhotoCounts()).toEqual([
      { personId: added[0]?.personId, name: "Ana", livePhotos: 0 },
      { personId: added[1]?.personId, name: "Ben", livePhotos: 0 },
    ]);
    expect(await service.nextMatchup("mixed", "device")).toBeNull();
  });

  it("skips people already in Voter, minors, non-humans and unknown ids", async () => {
    const wikidata = fakeWikidata([
      wikidataPerson({ wikidataId: "Q1001" }),
      wikidataPerson({ wikidataId: "Q901", birthDate: "2015-01-01" }),
      wikidataPerson({ wikidataId: "Q902", isHuman: false }),
      wikidataPerson({ wikidataId: "Q903", birthDate: null }),
    ]);
    const { service } = await testService({ wikidata });
    await seed(service, [seedPerson(1)]);

    const { added, skipped } = await service.addFamousPeople([
      "Q1001",
      "Q901",
      "Q902",
      "Q903",
      "Q999",
    ]);

    expect(added).toEqual([]);
    expect(skipped.map((s) => s.reason)).toEqual([
      "already in Voter",
      "under 18",
      "not a person",
      "no birth date",
      "not on Wikidata",
    ]);
  });

  it("adds at most 25 people at a time", async () => {
    const { service } = await testService();
    const ids = Array.from({ length: 26 }, (_, i) => `Q${2000 + i}`);

    await expect(service.addFamousPeople(ids)).rejects.toMatchObject({ code: "rate_limited" });
  });

  it("builds the Wikidata query from checked ids only", () => {
    const query = famousPeopleQuery({
      gender: "male",
      occupations: ["Q33999", "Q10800557"],
      country: "Q142",
      limit: 50,
    });
    expect(query).toContain("VALUES ?occ { wd:Q33999 wd:Q10800557 }");
    expect(query).toContain("wdt:P27 wd:Q142");
    expect(query).toContain("LIMIT 50");
    expect(() =>
      famousPeopleQuery({ gender: "male", occupations: ["Q1 } DELETE {"], limit: 5 })
    ).toThrow();
  });
});
