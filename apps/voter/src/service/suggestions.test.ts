import { describe, expect, it } from "vitest";
import { seed, seedPerson } from "../test/people";
import { fakeClock, fakeWikidata, testService, wikidataPerson } from "../test/pglite";

const today = () => fakeClock(new Date("2026-12-22T12:00:00Z"));

describe("Suggesting people", () => {
  it("fills in a suggestion from Wikidata and queues it with the pools it would join", async () => {
    const wikidata = fakeWikidata([wikidataPerson({ wikidataId: "Q1", name: "Ana" })]);
    const { service } = await testService({ wikidata });

    await service.suggestPerson("user-1", "Q1");

    const [pending] = await service.pendingPeople();
    expect(pending).toMatchObject({
      wikidataId: "Q1",
      name: "Ana",
      gender: "female",
      countries: ["Australia"],
      occupations: ["actor"],
      birthDate: "1990-07-02",
      needsAgeCheck: false,
      suggestedBy: "user-1",
      pools: ["female", "mixed"],
    });
    await expect(service.suggestionsBy("user-1")).resolves.toMatchObject([
      { name: "Ana", status: "pending" },
    ]);
  });

  it("refuses minors outright", async () => {
    const wikidata = fakeWikidata([
      wikidataPerson({ wikidataId: "Q1", birthDate: "2009-01-01" }),
      wikidataPerson({ wikidataId: "Q2", birthDate: "2008-12-22" }),
    ]);
    const { service } = await testService({ wikidata, clock: today() });

    await expect(service.suggestPerson("user-1", "Q1")).rejects.toMatchObject({ code: "minor" });
    // Turning 18 today counts.
    await expect(service.suggestPerson("user-1", "Q2")).resolves.toBeTruthy();
    expect((await service.pendingPeople()).map((p) => p.wikidataId)).toEqual(["Q2"]);
  });

  it("refuses entries that aren't on Wikidata or aren't people", async () => {
    const wikidata = fakeWikidata([wikidataPerson({ wikidataId: "Q1", isHuman: false })]);
    const { service } = await testService({ wikidata });

    await expect(service.suggestPerson("user-1", "Q9")).rejects.toMatchObject({
      code: "not_on_wikidata",
    });
    await expect(service.suggestPerson("user-1", "Q1")).rejects.toMatchObject({
      code: "not_a_person",
    });
  });

  it("flags an unknown birth date for a manual age check", async () => {
    const wikidata = fakeWikidata([wikidataPerson({ wikidataId: "Q1", birthDate: null })]);
    const { service } = await testService({ wikidata });
    const { personId } = await service.suggestPerson("user-1", "Q1");

    expect((await service.pendingPeople())[0]?.needsAgeCheck).toBe(true);
    await expect(service.approvePerson(personId)).rejects.toMatchObject({
      code: "age_unconfirmed",
    });
    await service.approvePerson(personId, { ageConfirmed: true });
    await expect(service.poolsOf(personId)).resolves.toEqual(["female", "mixed"]);
  });

  it("catches duplicates and points to the existing profile", async () => {
    const wikidata = fakeWikidata([wikidataPerson({ wikidataId: "Q1001", name: "Person 1" })]);
    const { service } = await testService({ wikidata });
    const [existing] = await seed(service, [seedPerson(1)]);

    await expect(service.suggestPerson("user-1", "Q1001")).rejects.toMatchObject({
      code: "duplicate",
      message: existing,
    });
    await expect(service.searchPeople("person")).resolves.toEqual([
      { wikidataId: "Q1001", name: "Person 1", description: null, existingPersonId: existing },
    ]);
  });

  it("puts an approved person in the pools their data matches, after corrections", async () => {
    const wikidata = fakeWikidata([wikidataPerson({ wikidataId: "Q1", gender: "male" })]);
    const { service } = await testService({ wikidata });
    const { personId } = await service.suggestPerson("user-1", "Q1");
    await expect(service.poolsOf(personId)).resolves.toEqual([]);

    await service.approvePerson(personId, { edits: { gender: "female" } });

    await expect(service.poolsOf(personId)).resolves.toEqual(["female", "mixed"]);
    await expect(service.pendingPeople()).resolves.toEqual([]);
  });

  it("tells the suggester why a suggestion was rejected", async () => {
    const wikidata = fakeWikidata([wikidataPerson({ wikidataId: "Q1" })]);
    const { service } = await testService({ wikidata });
    const { personId } = await service.suggestPerson("user-1", "Q1");

    await service.rejectPerson(personId, "Not a public figure");

    await expect(service.suggestionsBy("user-1")).resolves.toMatchObject([
      { status: "rejected", rejectionReason: "Not a public figure" },
    ]);
    await expect(service.poolsOf(personId)).resolves.toEqual([]);
  });
});
