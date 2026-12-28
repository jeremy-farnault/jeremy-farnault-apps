import { and, eq } from "drizzle-orm";
import * as schema from "../db/schema";
import type { VoterDb } from "../service/voter-service";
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

/** Casts a vote between two people in a pool, with their first live photos (test setup). */
export async function castTestVote(
  service: {
    castVote(vote: {
      voterId: string;
      poolSlug: string;
      winner: { personId: string; photoId: string };
      loser: { personId: string; photoId: string };
    }): Promise<void>;
  },
  db: VoterDb,
  poolSlug: string,
  winnerId: string,
  loserId: string,
  voterId = `voter-${Math.random()}`
) {
  const photoOf = async (personId: string) => {
    const [found] = await db
      .select({ id: schema.photo.id })
      .from(schema.photo)
      .where(and(eq(schema.photo.personId, personId), eq(schema.photo.status, "live")))
      .limit(1);
    if (!found) throw new Error(`no live photo for ${personId}`);
    return found.id;
  };
  await service.castVote({
    voterId,
    poolSlug,
    winner: { personId: winnerId, photoId: await photoOf(winnerId) },
    loser: { personId: loserId, photoId: await photoOf(loserId) },
  });
}

/**
 * `castTestVote` bound to a test's service, moving its clock a second after each vote. Your
 * top 10 replays a voter's votes in time order, and on the frozen test clock every vote has
 * the same time, so they would replay in random order (the tie falls to the random id).
 */
export function votesInOrder(
  service: Parameters<typeof castTestVote>[0],
  db: VoterDb,
  clock: { advance(ms: number): void }
) {
  return async (poolSlug: string, winnerId: string, loserId: string, voterId?: string) => {
    await castTestVote(service, db, poolSlug, winnerId, loserId, voterId);
    clock.advance(1000);
  };
}
