import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "../db/schema";
import type {
  Clock,
  CropBox,
  FamousPerson,
  FamousQuery,
  ImageAdapter,
  PhotoCandidate,
  PhotoCandidateSource,
  PhotoStore,
  RemoteImageAdapter,
  SafetyCheckAdapter,
  WikidataAdapter,
  WikidataPerson,
} from "../service/adapters";
import { type VoterServiceDeps, createVoterService } from "../service/voter-service";

const MIGRATIONS = resolve(__dirname, "../../drizzle");

/**
 * Counts the round trips the service sends to the database: each query is one, and a
 * transaction adds two more (BEGIN and COMMIT), as it would over Neon's websocket driver.
 */
export interface RoundTrips {
  /** Round trips since the last reset. */
  readonly count: number;
  reset(): void;
  /** How many round trips `run` sends. */
  measure(run: () => Promise<unknown>): Promise<number>;
}

function countRoundTrips(client: PGlite): RoundTrips {
  let count = 0;
  type Queryable = Pick<PGlite, "query" | "exec">;
  const wrap = <T extends Queryable>(target: T): T => {
    const query = target.query.bind(target);
    const exec = target.exec.bind(target);
    target.query = ((...args: Parameters<T["query"]>) => {
      count += 1;
      return query(...(args as Parameters<PGlite["query"]>));
    }) as T["query"];
    target.exec = ((...args: Parameters<T["exec"]>) => {
      count += 1;
      return exec(...(args as Parameters<PGlite["exec"]>));
    }) as T["exec"];
    return target;
  };
  wrap(client);
  const transaction = client.transaction.bind(client);
  client.transaction = ((run) => {
    count += 2;
    return transaction((tx) => run(wrap(tx)));
  }) as PGlite["transaction"];
  const trips: RoundTrips = {
    get count() {
      return count;
    },
    reset() {
      count = 0;
    },
    async measure(run) {
      const before = count;
      await run();
      return count - before;
    },
  };
  return trips;
}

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
  // Counting starts after the migrations.
  const roundTrips = countRoundTrips(client);
  return { db: drizzle(client, { schema }), client, roundTrips };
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
export function fakeWikidata(
  people: WikidataPerson[] = [],
  famous: FamousPerson[] = []
): WikidataAdapter & { famousQueries: FamousQuery[] } {
  const famousQueries: FamousQuery[] = [];
  return {
    famousQueries,
    famousPeople: async (query) => {
      famousQueries.push(query);
      return famous.slice(0, query.limit);
    },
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
/** Remote images that always download, or fail on demand (`failing` holds addresses). */
export function fakeRemoteImages(): RemoteImageAdapter & {
  fetched: string[];
  failing: Set<string>;
} {
  const fake = {
    fetched: [] as string[],
    failing: new Set<string>(),
    fetch: async (url: string) => {
      if ([...fake.failing].some((f) => url.includes(f)))
        throw new Error("The photo's site answered 429");
      fake.fetched.push(url);
      return { image: new Uint8Array([1, 2, 3]), contentType: "image/jpeg" };
    },
  };
  return fake;
}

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
  const { db, client, roundTrips } = await testDb();
  const clock = overrides.clock ?? fakeClock();
  const service = createVoterService({
    db,
    clock,
    wikidata: overrides.wikidata ?? fakeWikidata(),
    safetyCheck: overrides.safetyCheck ?? passingSafetyCheck,
    photoStore: overrides.photoStore ?? fakePhotoStore(),
    remoteImages: overrides.remoteImages ?? fakeRemoteImages(),
    photoSources: overrides.photoSources ?? [],
    images: overrides.images ?? fakeImages(),
    ...(overrides.random && { random: overrides.random }),
    ...(overrides.leaderboardCacheSeconds !== undefined && {
      leaderboardCacheSeconds: overrides.leaderboardCacheSeconds,
    }),
  });
  return { service, db, client, clock, roundTrips };
}

/** A photo site with fixed candidates; `failing` makes it throw like a site that's down. */
export function fakePhotoSource(
  name: string,
  candidates: PhotoCandidate[] = [],
  options: { failing?: boolean } = {}
): PhotoCandidateSource {
  return {
    name,
    async candidates() {
      if (options.failing) throw new Error(`${name} is down`);
      return candidates;
    },
  };
}

/** Cuts nothing: records each crop it was asked for and returns a marked image. */
export function fakeImages(): ImageAdapter & { crops: (CropBox | undefined)[] } {
  const crops: (CropBox | undefined)[] = [];
  return {
    crops,
    async toCard(image, crop) {
      crops.push(crop);
      return { image: new Uint8Array([...image, 9]), contentType: "image/jpeg" };
    },
  };
}
