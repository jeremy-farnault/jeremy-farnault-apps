import type { SeedPerson } from "../service/voter-service";

/** A seedable person with one photo; override anything the test cares about. */
export function seedPerson(n: number, overrides: Partial<SeedPerson> = {}): SeedPerson {
  return {
    wikidataId: `Q${1000 + n}`,
    name: `Person ${n}`,
    gender: n % 2 === 0 ? "female" : "male",
    countries: ["Sweden"],
    occupations: ["actor"],
    birthDate: "1990-01-01",
    deathDate: null,
    photos: [{ url: `https://example.com/${n}.jpg`, credit: `Photographer ${n}, CC BY` }],
    ...overrides,
  };
}

/** Seeds people and returns their ids in the same order. */
export async function seed(
  service: { seedPeople(people: SeedPerson[]): Promise<{ personId: string }[]> },
  people: SeedPerson[]
): Promise<string[]> {
  return (await service.seedPeople(people)).map((p) => p.personId);
}
