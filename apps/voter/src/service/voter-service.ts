import { and, asc, eq, exists, inArray, notInArray, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "../db/schema";
import { INITIAL_RATING, rateVote } from "../rating/glicko2";
import type { Clock, SafetyCheckAdapter, WikidataAdapter } from "./adapters";
import { VoterError } from "./errors";
import { pairKey, pickPair } from "./matchmaking";
import { POOLS, matchesRule } from "./pools";

const { entry, person, photo, pool, skip, vote } = schema;

/** Any Postgres driver Drizzle supports: Neon in the app, PGlite in tests. */
export type VoterDb = PgDatabase<PgQueryResultHKT, typeof schema>;

export interface VoterServiceDeps {
  db: VoterDb;
  clock: Clock;
  wikidata: WikidataAdapter;
  safetyCheck: SafetyCheckAdapter;
  /** Defaults to Math.random; tests may pin it. */
  random?: () => number;
}

/** A person as an admin seeds them: already approved, with photos already found. */
export interface SeedPerson {
  wikidataId: string;
  name: string;
  gender?: string | null;
  countries?: string[];
  occupations?: string[];
  birthDate?: string | null;
  deathDate?: string | null;
  photos: { url: string; credit: string; source?: string | null }[];
}

export interface MatchupSide {
  personId: string;
  name: string;
  photo: { id: string; url: string; credit: string };
}

export interface Matchup {
  poolSlug: string;
  left: MatchupSide;
  right: MatchupSide;
}

export interface SkipMatchup {
  voterId: string;
  poolSlug: string;
  left: { personId: string; photoId: string };
  right: { personId: string; photoId: string };
}

export interface CastVote {
  voterId: string;
  poolSlug: string;
  winner: { personId: string; photoId: string };
  loser: { personId: string; photoId: string };
}

/**
 * Everything Voter does, in one module: routes and pages call this and nothing below it.
 * Tests drive the same interface against a real schema in memory.
 */
export function createVoterService({ db, clock, random = Math.random }: VoterServiceDeps) {
  async function poolBySlug(slug: string) {
    const [found] = await db.select().from(pool).where(eq(pool.slug, slug));
    if (!found) throw new VoterError("unknown_pool", `No pool "${slug}"`);
    return found;
  }

  async function ensurePools() {
    for (const p of POOLS) {
      await db
        .insert(pool)
        .values(p)
        .onConflictDoUpdate({ target: pool.slug, set: { name: p.name, rule: p.rule } });
    }
  }

  /**
   * Puts a person in exactly the pools whose rule they match: new entries start at the
   * initial rating, entries in pools they no longer match are dropped (their votes stay).
   */
  async function syncMembership(personId: string) {
    const [found] = await db.select().from(person).where(eq(person.id, personId));
    if (!found) return;
    const pools = await db.select().from(pool);
    const matching =
      found.status === "approved" ? pools.filter((p) => matchesRule(found, p.rule)) : [];

    if (matching.length > 0) {
      await db
        .insert(entry)
        .values(matching.map((p) => ({ poolId: p.id, personId, ...INITIAL_RATING })))
        .onConflictDoNothing();
    }
    const keep = matching.map((p) => p.id);
    await db
      .delete(entry)
      .where(
        and(
          eq(entry.personId, personId),
          keep.length > 0 ? notInArray(entry.poolId, keep) : undefined
        )
      );
  }

  async function livePhoto(personId: string) {
    const [found] = await db
      .select({ id: photo.id, url: photo.url, credit: photo.credit })
      .from(photo)
      .where(and(eq(photo.personId, personId), eq(photo.status, "live")))
      .orderBy(sql`random()`)
      .limit(1);
    return found;
  }

  return {
    /** Whether Voter's database answers. */
    async health() {
      await db.execute(sql`select 1`);
      return { database: "ok" as const, checkedAt: clock.now() };
    },

    /**
     * Adds people the admin picked, approved and with live photos. Running it again with the
     * same people adds only the new photos. Returns each person's id.
     */
    async seedPeople(people: SeedPerson[]) {
      await ensurePools();
      const ids: { wikidataId: string; personId: string }[] = [];
      for (const p of people) {
        const values = {
          wikidataId: p.wikidataId,
          name: p.name,
          gender: p.gender ?? null,
          countries: p.countries ?? [],
          occupations: p.occupations ?? [],
          birthDate: p.birthDate ?? null,
          deathDate: p.deathDate ?? null,
          status: "approved" as const,
        };
        const [saved] = await db
          .insert(person)
          .values(values)
          .onConflictDoUpdate({ target: person.wikidataId, set: values })
          .returning({ id: person.id });
        if (!saved) continue;
        ids.push({ wikidataId: p.wikidataId, personId: saved.id });

        const known = await db
          .select({ url: photo.url })
          .from(photo)
          .where(eq(photo.personId, saved.id));
        const knownUrls = new Set(known.map((k) => k.url));
        const fresh = p.photos.filter((ph) => !knownUrls.has(ph.url));
        if (fresh.length > 0) {
          await db.insert(photo).values(
            fresh.map((ph) => ({
              personId: saved.id,
              url: ph.url,
              credit: ph.credit,
              source: ph.source ?? null,
            }))
          );
        }
        await syncMembership(saved.id);
      }
      return ids;
    },

    /**
     * The next pair for this voter: under-voted people first, opponents mostly close in
     * rating, never a pair they already voted on or skipped. Null when there's none left.
     */
    async nextMatchup(poolSlug: string, voterId: string): Promise<Matchup | null> {
      const target = await poolBySlug(poolSlug);
      const candidates = await db
        .select({
          personId: person.id,
          name: person.name,
          rating: entry.rating,
          deviation: entry.deviation,
        })
        .from(entry)
        .innerJoin(person, eq(person.id, entry.personId))
        .where(
          and(
            eq(entry.poolId, target.id),
            eq(person.status, "approved"),
            exists(
              db
                .select({ id: photo.id })
                .from(photo)
                .where(and(eq(photo.personId, person.id), eq(photo.status, "live")))
            )
          )
        );

      const mine = (table: typeof vote | typeof skip) =>
        and(eq(table.voterId, voterId), eq(table.poolId, target.id));
      const [voted, skipped] = await Promise.all([
        db.select({ a: vote.winnerId, b: vote.loserId }).from(vote).where(mine(vote)),
        db.select({ a: skip.leftId, b: skip.rightId }).from(skip).where(mine(skip)),
      ]);
      const seen = new Set([...voted, ...skipped].map((p) => pairKey(p.a, p.b)));

      const pair = pickPair(candidates, seen, random);
      if (!pair) return null;
      // Which side each person lands on is random too.
      const [a, b] = random() < 0.5 ? pair : [pair[1], pair[0]];
      const [photoA, photoB] = await Promise.all([livePhoto(a.personId), livePhoto(b.personId)]);
      if (!photoA || !photoB) return null;
      return {
        poolSlug,
        left: { personId: a.personId, name: a.name, photo: photoA },
        right: { personId: b.personId, name: b.name, photo: photoB },
      };
    },

    /** Moves past a matchup without voting: no rating changes, and the pair won't come back. */
    async skipMatchup({ voterId, poolSlug, left, right }: SkipMatchup) {
      const target = await poolBySlug(poolSlug);
      await db.insert(skip).values({
        voterId,
        poolId: target.id,
        leftId: left.personId,
        rightId: right.personId,
        leftPhotoId: left.photoId,
        rightPhotoId: right.photoId,
        createdAt: clock.now(),
      });
    },

    /** Records one vote and updates both people's ratings in that pool. */
    async castVote({ voterId, poolSlug, winner, loser }: CastVote) {
      if (winner.personId === loser.personId) {
        throw new VoterError("invalid_matchup", "A person can't face themselves");
      }
      const target = await poolBySlug(poolSlug);

      await db.transaction(async (tx) => {
        // Locked, so two votes on the same person can't both read the old rating.
        const entries = await tx
          .select()
          .from(entry)
          .where(
            and(
              eq(entry.poolId, target.id),
              inArray(entry.personId, [winner.personId, loser.personId])
            )
          )
          .for("update");
        const winnerEntry = entries.find((e) => e.personId === winner.personId);
        const loserEntry = entries.find((e) => e.personId === loser.personId);
        if (!winnerEntry || !loserEntry) {
          throw new VoterError("invalid_matchup", "Both people must be in the pool");
        }

        const shown = await tx
          .select({ id: photo.id, personId: photo.personId })
          .from(photo)
          .where(inArray(photo.id, [winner.photoId, loser.photoId]));
        const photoOf = (photoId: string, personId: string) =>
          shown.some((s) => s.id === photoId && s.personId === personId);
        if (!photoOf(winner.photoId, winner.personId) || !photoOf(loser.photoId, loser.personId)) {
          throw new VoterError("invalid_matchup", "Each photo must belong to its person");
        }

        const rated = rateVote(winnerEntry, loserEntry);
        for (const [personId, r] of [
          [winner.personId, rated.winner],
          [loser.personId, rated.loser],
        ] as const) {
          await tx
            .update(entry)
            .set({
              rating: r.rating,
              deviation: r.deviation,
              volatility: r.volatility,
              voteCount: sql`${entry.voteCount} + 1`,
            })
            .where(and(eq(entry.poolId, target.id), eq(entry.personId, personId)));
        }

        await tx.insert(vote).values({
          voterId,
          poolId: target.id,
          winnerId: winner.personId,
          loserId: loser.personId,
          winnerPhotoId: winner.photoId,
          loserPhotoId: loser.photoId,
          createdAt: clock.now(),
        });
      });
    },

    /** The pools a voter can pick from, in display order. */
    async listPools() {
      await ensurePools();
      const pools = await db.select({ slug: pool.slug, name: pool.name }).from(pool);
      const order = POOLS.map((p) => p.slug);
      return pools.sort((a, b) => order.indexOf(a.slug) - order.indexOf(b.slug));
    },

    /** Corrects a person's data; their pool membership follows. */
    async updatePerson(
      personId: string,
      changes: Partial<
        Pick<
          SeedPerson,
          "name" | "gender" | "countries" | "occupations" | "birthDate" | "deathDate"
        >
      >
    ) {
      await db.update(person).set(changes).where(eq(person.id, personId));
      await syncMembership(personId);
    },

    /** The pools a person is in, by slug. */
    async poolsOf(personId: string) {
      const rows = await db
        .select({ slug: pool.slug })
        .from(entry)
        .innerJoin(pool, eq(pool.id, entry.poolId))
        .where(eq(entry.personId, personId))
        .orderBy(asc(pool.slug));
      return rows.map((r) => r.slug);
    },

    /** A person's standing in one pool, or null when they aren't in it. */
    async getEntry(poolSlug: string, personId: string) {
      const target = await poolBySlug(poolSlug);
      const [found] = await db
        .select({
          rating: entry.rating,
          deviation: entry.deviation,
          volatility: entry.volatility,
          voteCount: entry.voteCount,
        })
        .from(entry)
        .where(and(eq(entry.poolId, target.id), eq(entry.personId, personId)));
      return found ?? null;
    },
  };
}

export type VoterService = ReturnType<typeof createVoterService>;
