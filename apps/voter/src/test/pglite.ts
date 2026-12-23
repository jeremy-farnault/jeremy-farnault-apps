import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "../db/schema";
import type {
  Clock,
  PhotoStore,
  SafetyCheckAdapter,
  WikidataAdapter,
  WikidataPerson,
} from "../service/adapters";
import { type VoterServiceDeps, createVoterService } from "../service/voter-service";

const MIGRATIONS = resolve(__dirname, "../../drizzle");

/** An in-process Postgres with every Voter migration applied, in order. */
export async function testDb() {
  const client = new PGlite();
  const files = readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    const migration = readFileSync(resolve(MIGRATIONS, file), "utf8");
    await client.exec(migration.replace(/--> statement-breakpoint/g, ""));
  }
  return { db: drizzle(client, { schema }), client };
}

/** A clock that only moves when the test says so. */
export function fakeClock(start = new Date("2026-12-22T12:00:00Z")): Clock & {
  advance(ms: number): void;
} {
  let now = start.getTime();
  return {
    now: () => new Date(now),
    advance: (ms) => {
      now += ms;
    },
  };
}

/** Wikidata that knows only the given people. */
export function fakeWikidata(people: WikidataPerson[] = []): WikidataAdapter {
  return {
    search: async (query) =>
      people
        .filter((p) => p.name.toLowerCase().includes(query.toLowerCase()))
        .map((p) => ({ wikidataId: p.wikidataId, name: p.name, description: null })),
    getPerson: async (id) => people.find((p) => p.wikidataId === id) ?? null,
  };
}

/** A Wikidata human; override what the test cares about. */
export function wikidataPerson(overrides: Partial<WikidataPerson> = {}): WikidataPerson {
  return {
    wikidataId: "Q500",
    name: "Suggested Person",
    isHuman: true,
    gender: "female",
    countries: ["Australia"],
    occupations: ["actor"],
    birthDate: "1990-07-02",
    deathDate: null,
    ...overrides,
  };
}

export const passingSafetyCheck: SafetyCheckAdapter = { check: async () => ({ ok: true }) };

/** A photo store that keeps nothing and hands out fake URLs, counting what it stored. */
export function fakePhotoStore(): PhotoStore & { stored: number } {
  const store = {
    stored: 0,
    put: async () => {
      store.stored += 1;
      return `https://photos.test/${store.stored}.jpg`;
    },
  };
  return store;
}

/** A Voter service on a fresh in-memory database, with fakes for the outside world. */
export async function testService(overrides: Partial<Omit<VoterServiceDeps, "db">> = {}) {
  const { db, client } = await testDb();
  const clock = overrides.clock ?? fakeClock();
  const service = createVoterService({
    db,
    clock,
    wikidata: overrides.wikidata ?? fakeWikidata(),
    safetyCheck: overrides.safetyCheck ?? passingSafetyCheck,
    photoStore: overrides.photoStore ?? fakePhotoStore(),
    ...(overrides.random && { random: overrides.random }),
    minLeaderboardVotes: overrides.minLeaderboardVotes ?? 0,
  });
  return { service, db, client, clock };
}
