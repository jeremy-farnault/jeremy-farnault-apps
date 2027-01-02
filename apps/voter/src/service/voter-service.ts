import {
  type SQL,
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gte,
  inArray,
  isNull,
  lte,
  not,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "../db/schema";
import { normaliseCrop } from "../lib/crop";
import { JOB_GROUPS, type JobGroup, jobGroupOccupations, jobGroupsOf } from "../lib/job-groups";
import { isWikimediaPhoto, photoUrl } from "../lib/photo-url";
import { YOUR_TOP_MIN_PEOPLE } from "../lib/your-top";
import { INITIAL_RATING, type Rating, rateVote } from "../rating/glicko2";
import type {
  Clock,
  CommonsAdapter,
  CropBox,
  FamousPerson,
  FamousQuery,
  ImageAdapter,
  PhotoStore,
  RemoteImageAdapter,
  SafetyCheckAdapter,
  WikidataAdapter,
  WikidataPerson,
} from "./adapters";
import { VoterError } from "./errors";
import { pairKey, photoWeight, pickPair, weightedPick } from "./matchmaking";
import { POOLS, type PoolRule, isPoolSlug, matchesRule, poolOrder } from "./pools";
import { SETTINGS } from "./settings";

const {
  entry,
  leaderboardSnapshot,
  person,
  photo,
  pool,
  report,
  setting,
  sharedTop,
  skip,
  uploadBan,
  vote,
  voterPreference,
} = schema;

/** Any Postgres driver Drizzle supports: Neon in the app, PGlite in tests. */
export type VoterDb = PgDatabase<PgQueryResultHKT, typeof schema>;

export interface VoterServiceDeps {
  db: VoterDb;
  clock: Clock;
  wikidata: WikidataAdapter;
  safetyCheck: SafetyCheckAdapter;
  photoStore: PhotoStore;
  /** Downloads Wikimedia photos, so Voter serves its own copies. */
  remoteImages: RemoteImageAdapter;
  /** Reads photo credits from Wikimedia Commons, for people added from Wikidata. */
  commons: CommonsAdapter;
  /** Cuts and resizes the admin's photos to card size. */
  images: ImageAdapter;
  /** Defaults to Math.random; tests may pin it. */
  random?: () => number;
  /**
   * How long a pool's leaderboard is kept and shared by every viewer, in seconds. The app
   * uses about a minute; defaults to 0 (always fresh), which tests rely on.
   */
  leaderboardCacheSeconds?: number;
}

export interface NewPhoto {
  userId: string;
  personId: string;
  image: Uint8Array;
  contentType: string;
  credit: string;
  source?: string | null;
}

export type ReportReason = (typeof schema.reportReasonEnum.enumValues)[number];

/** A takedown request from the public form. */
export interface TakedownRequest {
  personId: string;
  /** Omit to ask for the whole person to be removed. */
  photoId?: string | null;
  name: string;
  email: string;
  details: string;
}

/** An open report or takedown request, as the admin sees it. */
export interface OpenReport {
  reportId: string;
  reason: ReportReason;
  details: string | null;
  contactName: string | null;
  contactEmail: string | null;
  createdAt: Date;
  person: { personId: string; name: string };
  photo: { photoId: string; url: string; credit: string; uploadedBy: string | null } | null;
}

/** A Wikidata search result, and whether Voter already has them. */
export interface SuggestionCandidate {
  wikidataId: string;
  name: string;
  description: string | null;
  existingPersonId: string | null;
}

/** A suggested person waiting for the admin. */
export interface PendingPerson {
  personId: string;
  wikidataId: string;
  name: string;
  gender: string | null;
  countries: string[];
  occupations: string[];
  birthDate: string | null;
  deathDate: string | null;
  needsAgeCheck: boolean;
  suggestedBy: string | null;
  /** The pools approving them would put them in. */
  pools: string[];
}

export type PersonEdits = Partial<
  Pick<SeedPerson, "name" | "gender" | "countries" | "occupations" | "birthDate" | "deathDate">
>;

/** Where a person stands in one pool. */
export interface PoolStanding {
  poolSlug: string;
  poolName: string;
  /** Null until they have enough votes to be listed. */
  position: number | null;
  countryPositions: { country: string; position: number }[];
  voteCount: number;
  /** Share of their votes in this pool they won; null before any vote. */
  winRate: number | null;
  /** Their position in each daily snapshot they were in, oldest first. */
  history: { date: string; position: number }[];
  /** Opponents they beat most, and lose to most, among those with 2+ votes between them. */
  bestMatchups: Opponent[];
  worstMatchups: Opponent[];
}

/** One opponent on a person page, with the votes between the two in the pool. */
export interface Opponent {
  personId: string;
  name: string;
  photoUrl: string | null;
  won: number;
  lost: number;
}

export interface PersonPage {
  personId: string;
  name: string;
  countries: string[];
  occupations: string[];
  living: boolean;
  photos: { id: string; url: string; credit: string }[];
  standings: PoolStanding[];
}

/** Narrows a leaderboard; positions are re-numbered within what's left. */
export interface LeaderboardFilters {
  country?: string;
  /** A job group: see JOB_GROUPS. */
  job?: JobGroup;
  /** A raw Wikidata occupation: kept so old links still open. */
  occupation?: string;
  /** true: only people with no death date. */
  living?: boolean;
}

/** How a position moved since about a week ago. */
export type Trend = { kind: "new" } | { kind: "same" } | { kind: "up" | "down"; by: number };

export interface LeaderboardRow {
  position: number;
  personId: string;
  name: string;
  photo: { id: string; url: string; credit: string } | null;
  rating: number;
  voteCount: number;
  /** Too few votes for the place to be settled yet. */
  provisional: boolean;
  trend: Trend;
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
  /** Has a death date: lets the browser apply 'Living only' to queued matchups. */
  deceased: boolean;
  /** The photo shown on the card, picked by win rate. */
  photo: { id: string; url: string; credit: string };
  /** All their live photos (minus any this voter reported), for the photo sheet. */
  photos: { id: string; url: string; credit: string }[];
}

export interface Matchup {
  poolSlug: string;
  left: MatchupSide;
  right: MatchupSide;
  /** How everyone has voted on this pair in this pool so far: votes for each side. */
  verdict: { left: number; right: number };
}

/** Who's voting: a signed-in user, or an anonymous device (rate-limited). */
/** A ranking built from one voter's own votes in a pool. */
export interface YourTop {
  poolSlug: string;
  poolName: string;
  /** The voter's votes in the pool (skips don't count). */
  votes: number;
  /** Best first, at most 10; empty while fewer than YOUR_TOP_MIN_PEOPLE people have votes. */
  people: { rank: number; personId: string; name: string; photoUrl: string | null }[];
}

/** A country needs this many people in a pool to show in the leaderboard's filter. */
const COUNTRY_MIN_PEOPLE = 3;

function countBy(values: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return counts;
}

/** The most people one bulk-add batch adds. */
export const BULK_BATCH_MAX = 200;

/** The most people the admin adds from the famous list in one go. */
export const ADD_PEOPLE_MAX = 25;
/** How long a famous-people list from Wikidata is kept (ms). */
const FAMOUS_LIST_MS = 60 * 60 * 1000;

/** Votes needed between two people before their head-to-head shows on a person page. */
export const MIN_MATCHUP_VOTES = 2;

export interface Voter {
  voterId: string;
  anonymous?: boolean;
}

export interface Preferences {
  poolSlug: string | null;
  livingOnly: boolean;
}

export interface SkipMatchup extends Voter {
  poolSlug: string;
  left: { personId: string; photoId: string };
  right: { personId: string; photoId: string };
  /** Made by the browser; a skip sent again with the same id is recorded once. */
  clientId?: string;
}

export interface CastVote extends Voter {
  poolSlug: string;
  /** Made by the browser; a vote sent again with the same id counts once. */
  clientId?: string;
  winner: { personId: string; photoId: string };
  loser: { personId: string; photoId: string };
}

/** Text a vote's write fails with on purpose when an entry moved since it was read. */
const VOTE_CONFLICT = "vote_conflict:";

/** Whether a write failed because a vote with the same client id was already recorded. */
function isDuplicateClientId(error: unknown): boolean {
  for (let e: unknown = error; e; e = (e as { cause?: unknown }).cause) {
    const { code, message } = e as { code?: string; message?: string };
    if (
      code === "23505" &&
      `${message ?? ""} ${(e as { constraint?: string }).constraint ?? ""}`.includes("client_id")
    )
      return true;
  }
  return false;
}

function isVoteConflict(error: unknown): boolean {
  const text = (e: unknown): string =>
    e instanceof Error ? `${e.message} ${text((e as { cause?: unknown }).cause)}` : "";
  return text(error).includes(VOTE_CONFLICT);
}

/** Whether someone born on `birthDate` (ISO) is old enough to be ranked on `today`. */
function isAdult(birthDate: string, today: Date): boolean {
  const [y = 0, m = 1, d = 1] = birthDate.split("-").map(Number);
  const cutoff = new Date(
    Date.UTC(
      today.getUTCFullYear() - SETTINGS.people.minimumAge,
      today.getUTCMonth(),
      today.getUTCDate()
    )
  );
  return Date.UTC(y, m - 1, d) <= cutoff.getTime();
}

/**
 * Everything Voter does, in one module: routes and pages call this and nothing below it.
 * Tests drive the same interface against a real schema in memory.
 */
export function createVoterService({
  db,
  clock,
  wikidata,
  safetyCheck,
  photoStore,
  remoteImages,
  commons,
  images,
  random = Math.random,
  leaderboardCacheSeconds = 0,
}: VoterServiceDeps) {
  /**
   * Saves Voter's own copy of a Wikimedia photo, at the width cards show, and returns its
   * address. Throws with a reason when the photo can't be fetched or stored.
   */
  async function copyPhoto(url: string): Promise<string> {
    const { image, contentType } = await remoteImages.fetch(photoUrl(url, 500));
    return photoStore.put(image, contentType, "wikimedia");
  }

  const reasonOf = (error: unknown) =>
    error instanceof Error ? error.message : "The photo couldn't be copied";

  async function poolBySlug(slug: string) {
    const [found] = await db.select().from(pool).where(eq(pool.slug, slug));
    if (!found) throw new VoterError("unknown_pool", `No pool "${slug}"`);
    return found;
  }

  // The built-in pools are saved once per service instance, in one statement, not on every
  // read: they only change with a deploy.
  let poolsSaved: Promise<void> | undefined;
  function ensurePools(): Promise<void> {
    poolsSaved ??= db
      .insert(pool)
      .values(POOLS)
      .onConflictDoUpdate({
        target: pool.slug,
        set: { name: sql`excluded.name`, rule: sql`excluded.rule` },
      })
      .then(() => undefined)
      .catch((error: unknown) => {
        poolsSaved = undefined;
        throw error;
      });
    return poolsSaved;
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

  /** How much an anonymous vote counts, 0–1: lowered by the admin when brigading shows up. */
  async function anonymousVoteWeight(): Promise<number> {
    const [row] = await db.select().from(setting).where(eq(setting.key, "anonymousVoteWeight"));
    return typeof row?.value === "number" ? row.value : 1;
  }

  type LivePhoto = { id: string; url: string; credit: string; wins: number; appearances: number };
  interface PoolQueueRow {
    slug: string;
    name: string;
    candidates: {
      personId: string;
      name: string;
      deceased: boolean;
      rating: number;
      deviation: number;
      photos: LivePhoto[];
    }[];
    seen: [string, string][];
    /** Every pair voted on in the pool: [winner, loser, votes]. */
    tallies: [string, string, number][];
    /** This voter's votes in the pool. */
    myVotes: number;
  }

  /**
   * For one pool, or all of them: its candidates with their live photos (minus those this
   * voter reported) and the pairs this voter voted on or skipped there. One round trip.
   */
  async function poolQueueRows(voterId: string, livingOnly: boolean, poolSlug?: string) {
    const result = await db.execute(sql`
      select
        ${pool.slug} as slug,
        ${pool.name} as name,
        coalesce((
          select json_agg(json_build_object(
            'personId', ${person.id}, 'name', ${person.name},
            'deceased', ${person.deathDate} is not null,
            'rating', ${entry.rating}, 'deviation', ${entry.deviation}, 'photos', live.photos))
          from ${entry}
          join ${person} on ${person.id} = ${entry.personId}
          cross join lateral (
            select json_agg(json_build_object(
              'id', ${photo.id}, 'url', ${photo.url}, 'credit', ${photo.credit},
              'wins', ${photo.wins}, 'appearances', ${photo.appearances})) as photos
            from ${photo}
            where ${photo.personId} = ${person.id} and ${photo.status} = 'live'
              and not ${reportedBy(voterId)}
          ) live
          where ${entry.poolId} = ${pool.id} and ${person.status} = 'approved'
            and live.photos is not null
            ${livingOnly ? sql`and ${person.deathDate} is null` : sql``}
        ), '[]') as candidates,
        coalesce((
          select json_agg(pair) from (
            select json_build_array(${vote.winnerId}, ${vote.loserId}) as pair
            from ${vote} where ${vote.voterId} = ${voterId} and ${vote.poolId} = ${pool.id}
            union all
            select json_build_array(${skip.leftId}, ${skip.rightId})
            from ${skip} where ${skip.voterId} = ${voterId} and ${skip.poolId} = ${pool.id}
          ) judged
        ), '[]') as seen,
        -- Votes per pair in the pool, for the crowd's verdict after each vote. Grouped over
        -- the pool's votes; revisit if a pool gets very many.
        coalesce((
          select json_agg(json_build_array(t.winner_id, t.loser_id, t.votes))
          from (
            select ${vote.winnerId} as winner_id, ${vote.loserId} as loser_id, count(*)::int as votes
            from ${vote} where ${vote.poolId} = ${pool.id}
            group by ${vote.winnerId}, ${vote.loserId}
          ) t
        ), '[]') as tallies,
        (select count(*)::int from ${vote}
          where ${vote.voterId} = ${voterId} and ${vote.poolId} = ${pool.id}) as "myVotes"
      from ${pool}
      ${poolSlug === undefined ? sql`` : sql`where ${pool.slug} = ${poolSlug}`}
    `);
    return (result as unknown as { rows: PoolQueueRow[] }).rows;
  }

  /** Up to `count` matchups from a pool's candidates, never a seen or excluded pair. */
  function buildQueue(row: PoolQueueRow, count: number, exclude: [string, string][]) {
    const seen = new Set([...row.seen, ...exclude].map(([a, b]) => pairKey(a, b)));
    const wins = new Map(
      row.tallies.map(([winner, loser, votes]) => [`${winner}>${loser}`, votes])
    );
    const winsOver = (a: string, b: string) => wins.get(`${a}>${b}`) ?? 0;
    const shownPhoto = (photos: LivePhoto[]) => {
      const picked = weightedPick(photos, photoWeight, random);
      return picked ? { id: picked.id, url: picked.url, credit: picked.credit } : null;
    };
    const matchups: Matchup[] = [];
    while (matchups.length < count) {
      const pair = pickPair(row.candidates, seen, random);
      if (!pair) break;
      seen.add(pairKey(pair[0].personId, pair[1].personId));
      // Which side each person lands on is random too.
      const [a, b] = random() < 0.5 ? pair : [pair[1], pair[0]];
      const [photoA, photoB] = [shownPhoto(a.photos), shownPhoto(b.photos)];
      if (!photoA || !photoB) continue;
      const side = (c: typeof a, shown: NonNullable<typeof photoA>) => ({
        personId: c.personId,
        name: c.name,
        deceased: c.deceased,
        photo: shown,
        photos: c.photos.map(({ id, url, credit }) => ({ id, url, credit })),
      });
      matchups.push({
        poolSlug: row.slug,
        left: side(a, photoA),
        right: side(b, photoB),
        verdict: {
          left: winsOver(a.personId, b.personId),
          right: winsOver(b.personId, a.personId),
        },
      });
    }
    return matchups;
  }

  /** Photos this voter reported: they never see them again. */
  /**
   * People in the given order, numbered from 1, each with their earliest live photo (minus
   * any the voter reported). Anyone no longer approved, or gone, is left out.
   */
  async function rankedPeople(ids: string[], voterId?: string) {
    if (ids.length === 0) return [];
    const result = await db.execute(sql`
      select ${person.id} as "personId", ${person.name} as name, (
        select ${photo.url} from ${photo}
        where ${photo.personId} = ${person.id} and ${photo.status} = 'live'
          ${voterId === undefined ? sql`` : sql`and not ${reportedBy(voterId)}`}
        order by ${photo.createdAt}, ${photo.id} limit 1
      ) as "photoUrl"
      from ${person}
      where ${inArray(person.id, ids)} and ${person.status} = 'approved'
    `);
    const found = (
      result as unknown as { rows: { personId: string; name: string; photoUrl: string | null }[] }
    ).rows;
    const byId = new Map(found.map((p) => [p.personId, p]));
    return ids
      .flatMap((id) => {
        const p = byId.get(id);
        return p ? [{ personId: id, name: p.name, photoUrl: p.photoUrl }] : [];
      })
      .map((p, i) => ({ rank: i + 1, ...p }));
  }

  function reportedBy(voterId: string) {
    return exists(
      db
        .select({ id: report.id })
        .from(report)
        .where(and(eq(report.photoId, photo.id), eq(report.reporterId, voterId)))
    );
  }

  /**
   * A pool's ranked people, best first, with what filters need. Everyone with a vote is in,
   * ranked by a conservative score (rating minus two deviations, the usual Glicko practice):
   * an unproven person starts low and climbs as votes confirm their rating.
   */
  function ranking(poolId: string) {
    return db
      .select({
        personId: person.id,
        name: person.name,
        rating: entry.rating,
        voteCount: entry.voteCount,
        countries: person.countries,
        occupations: person.occupations,
        deathDate: person.deathDate,
      })
      .from(entry)
      .innerJoin(person, eq(person.id, entry.personId))
      .where(and(eq(entry.poolId, poolId), eq(person.status, "approved"), gte(entry.voteCount, 1)))
      .orderBy(
        desc(sql`${entry.rating} - ${SETTINGS.leaderboard.deviationPenalty} * ${entry.deviation}`),
        desc(entry.rating),
        asc(person.id)
      );
  }

  /** What a pool's leaderboard is built from, kept for `leaderboardCacheSeconds`. */
  interface Board {
    poolId: string;
    ranked: Awaited<ReturnType<typeof ranking>>;
    covers: Map<string, { id: string; url: string; credit: string }>;
    /** Positions from the snapshot about a week old (or the oldest there is). */
    before: Record<string, number>;
    /** There's a snapshot at least a week old, so trends mean something. */
    trendsReady: boolean;
    options: { countries: string[]; jobs: JobGroup[] };
  }
  /**
   * Adds Wikidata people Voter doesn't have: humans shown to be adults, approved, in their
   * pools, each with their main Wikidata photo (credited from Commons) pending until copied.
   * Everyone else is skipped, with the reason.
   */
  async function addFromWikidata(wikidataIds: string[]) {
    const have = new Set(
      wikidataIds.length === 0
        ? []
        : (
            await db
              .select({ wikidataId: person.wikidataId })
              .from(person)
              .where(inArray(person.wikidataId, wikidataIds))
          ).map((h) => h.wikidataId)
    );
    const skipped: { wikidataId: string; name: string | null; reason: string }[] = [];
    const wanted = wikidataIds.filter((id) => {
      if (have.has(id)) skipped.push({ wikidataId: id, name: null, reason: "already in Voter" });
      return !have.has(id);
    });
    const found = new Map((await wikidata.getPeople(wanted)).map((p) => [p.wikidataId, p]));
    const people: WikidataPerson[] = [];
    for (const id of wanted) {
      const p = found.get(id);
      const reason = !p
        ? "not on Wikidata"
        : !p.isHuman
          ? "not a person"
          : !p.birthDate
            ? "no birth date"
            : !isAdult(p.birthDate, clock.now())
              ? "under 18"
              : null;
      if (!p || reason)
        skipped.push({ wikidataId: id, name: p?.name ?? null, reason: reason ?? "" });
      else people.push(p);
    }
    const files = people.flatMap((p) => (p.image ? [p.image] : []));
    const photos = files.length > 0 ? await commons.photos(files) : new Map();
    const fresh: SeedPerson[] = people.map((p) => {
      const found_ = p.image ? photos.get(p.image) : undefined;
      return {
        wikidataId: p.wikidataId,
        name: p.name,
        gender: p.gender,
        countries: p.countries,
        occupations: p.occupations,
        birthDate: p.birthDate,
        deathDate: p.deathDate,
        photos: found_
          ? [
              {
                url: found_.url,
                credit: `${found_.author}, ${found_.licence}`,
                source: found_.pageUrl,
              },
            ]
          : [],
      };
    });
    const saved = await service.seedPeople(fresh, { copyNow: false });
    const names = new Map(fresh.map((f) => [f.wikidataId, f]));
    return {
      added: saved.map((s) => ({
        personId: s.personId,
        name: names.get(s.wikidataId)?.name ?? "",
        hasPhoto: (names.get(s.wikidataId)?.photos.length ?? 0) > 0,
      })),
      skipped,
    };
  }

  // Famous-people lists from Wikidata, by filters: slow to build, so kept an hour.
  const famousLists = new Map<string, { at: number; people: FamousPerson[] }>();
  const boards = new Map<string, { at: number; board: Promise<Board> }>();

  /** A pool's board, from the cache while it's fresh. Reading it never writes. */
  function board(poolSlug: string): Promise<Board> {
    const now = clock.now().getTime();
    const cached = boards.get(poolSlug);
    if (cached && now - cached.at < leaderboardCacheSeconds * 1000) return cached.board;
    const loading = loadBoard(poolSlug);
    boards.set(poolSlug, { at: now, board: loading });
    // A failed load isn't kept: the next read tries again.
    loading.catch(() => boards.delete(poolSlug));
    return loading;
  }

  async function loadBoard(poolSlug: string): Promise<Board> {
    const target = await poolBySlug(poolSlug);
    const day = 24 * 60 * 60 * 1000;
    const weekAgo = new Date(clock.now().getTime() - SETTINGS.leaderboard.trendDays * day);
    const taken = leaderboardSnapshot.takenAt;
    const [ranked, snapshots, everyone, photos] = await Promise.all([
      ranking(target.id),
      // The latest snapshot from at least a week ago; failing that, the oldest one.
      db
        .select({ positions: leaderboardSnapshot.positions, takenAt: taken })
        .from(leaderboardSnapshot)
        .where(eq(leaderboardSnapshot.poolId, target.id))
        .orderBy(
          desc(sql`${taken} <= ${sql.param(weekAgo, taken)}`),
          desc(sql`case when ${taken} <= ${sql.param(weekAgo, taken)} then ${taken} end`),
          asc(taken)
        )
        .limit(1),
      db
        .select({ countries: person.countries, occupations: person.occupations })
        .from(entry)
        .innerJoin(person, eq(person.id, entry.personId))
        .where(and(eq(entry.poolId, target.id), eq(person.status, "approved"))),
      // Each ranked person's first live photo.
      db
        .selectDistinctOn([photo.personId], {
          personId: photo.personId,
          id: photo.id,
          url: photo.url,
          credit: photo.credit,
        })
        .from(photo)
        .innerJoin(entry, and(eq(entry.personId, photo.personId), eq(entry.poolId, target.id)))
        .where(and(eq(photo.status, "live"), gte(entry.voteCount, 1)))
        .orderBy(photo.personId, asc(photo.createdAt), asc(photo.id)),
    ]);
    const sorted = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b));
    return {
      poolId: target.id,
      ranked,
      covers: new Map(photos.map(({ personId, ...p }) => [personId, p])),
      before: snapshots[0]?.positions ?? {},
      trendsReady: snapshots[0] !== undefined && snapshots[0].takenAt <= weekAgo,
      options: {
        // Only countries with a few people: a top of one isn't a top.
        countries: sorted(
          [...countBy(everyone.flatMap((p) => [...new Set(p.countries)]))]
            .filter(([, n]) => n >= COUNTRY_MIN_PEOPLE)
            .map(([c]) => c)
        ),
        jobs: JOB_GROUPS.map((g) => g.slug).filter((slug) =>
          everyone.some((p) => jobGroupsOf(p.occupations).includes(slug))
        ),
      },
    };
  }

  /**
   * Whether this vote or skip changes nothing: its client id was already recorded, or the
   * voter already voted on or skipped this pair in this pool (a queued duplicate). SQL for a
   * query where `poolId` is the pool's id.
   */
  function alreadyRecorded(
    poolId: SQL,
    voterId: string,
    [a, b]: [string, string],
    clientId: string | undefined,
    table: typeof vote | typeof skip
  ) {
    const pair = (x: SQL, y: SQL) =>
      sql`((${x} = ${a} and ${y} = ${b}) or (${x} = ${b} and ${y} = ${a}))`;
    const sameId = clientId
      ? sql`exists (select 1 from ${table} where ${table.clientId} = ${clientId})`
      : sql`false`;
    return sql`(${sameId}
      or exists (select 1 from ${vote} where ${vote.voterId} = ${voterId}
        and ${vote.poolId} = ${poolId} and ${pair(sql`${vote.winnerId}`, sql`${vote.loserId}`)})
      or exists (select 1 from ${skip} where ${skip.voterId} = ${voterId}
        and ${skip.poolId} = ${poolId} and ${pair(sql`${skip.leftId}`, sql`${skip.rightId}`)}))`;
  }

  /** How many votes and skips an anonymous voter made in the last minute, as SQL. */
  function recentActions({ voterId, anonymous }: Voter) {
    if (!anonymous) return sql`0`;
    const since = new Date(clock.now().getTime() - 60_000);
    return sql`(select count(*) from ${vote} where ${and(eq(vote.voterId, voterId), gte(vote.createdAt, since))})
      + (select count(*) from ${skip} where ${and(eq(skip.voterId, voterId), gte(skip.createdAt, since))})`;
  }

  /** Everything a vote needs, read in one round trip. Null when it would change nothing. */
  async function readVote(cast: CastVote) {
    const { voterId, poolSlug, winner, loser, clientId } = cast;
    const pair: [string, string] = [winner.personId, loser.personId];
    const result = await db.execute(sql`
      select
        ${pool.id} as pool_id,
        ${alreadyRecorded(sql`${pool.id}`, voterId, pair, clientId, vote)} as recorded,
        (select json_agg(json_build_object(
            'personId', ${entry.personId}, 'rating', ${entry.rating},
            'deviation', ${entry.deviation}, 'volatility', ${entry.volatility},
            'voteCount', ${entry.voteCount}))
          from ${entry}
          where ${entry.poolId} = ${pool.id}
            and ${inArray(entry.personId, [winner.personId, loser.personId])}) as entries,
        (select count(*) from ${photo}
          where (${photo.id} = ${winner.photoId} and ${photo.personId} = ${winner.personId})
             or (${photo.id} = ${loser.photoId} and ${photo.personId} = ${loser.personId}))::int
          as photos,
        (${recentActions(cast)})::int as recent,
        (select ${setting.value} from ${setting} where ${setting.key} = 'anonymousVoteWeight')
          as weight
      from ${pool}
      where ${pool.slug} = ${poolSlug}
    `);
    const [row] = (result as unknown as { rows: unknown[] }).rows as {
      pool_id: string;
      recorded: boolean;
      entries:
        | {
            personId: string;
            rating: number;
            deviation: number;
            volatility: number;
            voteCount: number;
          }[]
        | null;
      photos: number;
      recent: number;
      weight: unknown;
    }[];
    if (!row) throw new VoterError("unknown_pool", `No pool "${poolSlug}"`);
    if (row.recorded) return null;
    if (row.recent >= SETTINGS.anonymous.actionsPerMinute) {
      throw new VoterError("rate_limited", "Slow down a little");
    }
    const winnerEntry = row.entries?.find((e) => e.personId === winner.personId);
    const loserEntry = row.entries?.find((e) => e.personId === loser.personId);
    if (!winnerEntry || !loserEntry) {
      throw new VoterError("invalid_matchup", "Both people must be in the pool");
    }
    if (row.photos !== 2) {
      throw new VoterError("invalid_matchup", "Each photo must belong to its person");
    }
    const weight = cast.anonymous && typeof row.weight === "number" ? row.weight : 1;
    return { poolId: row.pool_id, winnerEntry, loserEntry, weight };
  }

  /**
   * Reads, rates and writes one vote. The write is one statement: both entries (each only if
   * its vote count is still the one read), both photos' stats and the vote log. If either
   * entry moved, the final cast fails on purpose and the whole statement rolls back.
   */
  async function recordVote(cast: CastVote) {
    const { voterId, winner, loser, clientId = null } = cast;
    const read = await readVote(cast);
    if (!read) return;
    const { poolId, winnerEntry, loserEntry, weight } = read;
    const rated = rateVote(winnerEntry, loserEntry, weight);
    const update = (personId: string, seen: number, r: typeof rated.winner) => sql`
      update ${entry}
      set rating = ${r.rating}, deviation = ${r.deviation}, volatility = ${r.volatility},
          vote_count = ${entry.voteCount} + 1
      where ${entry.poolId} = ${poolId} and ${entry.personId} = ${personId}
        and ${entry.voteCount} = ${seen}
      returning 1`;
    await db.execute(sql`
      with
        rated_winner as (${update(winner.personId, winnerEntry.voteCount, rated.winner)}),
        rated_loser as (${update(loser.personId, loserEntry.voteCount, rated.loser)}),
        winner_photo as (
          update ${photo} set appearances = ${photo.appearances} + 1, wins = ${photo.wins} + 1
          where ${photo.id} = ${winner.photoId}
        ),
        loser_photo as (
          update ${photo} set appearances = ${photo.appearances} + 1
          where ${photo.id} = ${loser.photoId}
        ),
        logged as (
          insert into ${vote}
            (voter_id, client_id, pool_id, winner_id, loser_id, winner_photo_id, loser_photo_id, weight, created_at)
          values (${voterId}, ${clientId}, ${poolId}, ${winner.personId}, ${loser.personId},
            ${winner.photoId}, ${loser.photoId}, ${weight}, ${sql.param(clock.now(), vote.createdAt)})
        ),
        updated as (
          select (select count(*) from rated_winner) + (select count(*) from rated_loser) as n
        )
      select (case when n = 2 then null else ${VOTE_CONFLICT} || n end)::int as conflict
      from updated
    `);
  }

  const service = {
    /** Whether Voter's database answers. */
    async health() {
      await db.execute(sql`select 1`);
      return { database: "ok" as const, checkedAt: clock.now() };
    },

    /**
     * Adds people the admin picked, approved and with live photos. Running it again with the
     * same people adds only the new photos. Returns each person's id.
     */
    /**
     * Seeds people, approved. With `copyNow: false`, their Wikimedia photos wait as pending
     * for "Copy photos" instead of being copied here: a large batch would be throttled.
     */
    async seedPeople(people: SeedPerson[], { copyNow = true }: { copyNow?: boolean } = {}) {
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

        // A photo already added counts by the address it came from, copied or not.
        const known = await db
          .select({ url: photo.url, originalUrl: photo.originalUrl })
          .from(photo)
          .where(eq(photo.personId, saved.id));
        const knownUrls = new Set(known.flatMap((k) => [k.url, k.originalUrl ?? ""]));
        const fresh = p.photos.filter((ph) => !knownUrls.has(ph.url));
        if (fresh.length > 0) {
          // Wikimedia photos are copied first: one that can't be copied waits as pending.
          const copied: {
            url: string;
            originalUrl: string | null;
            status: "live" | "pending";
            reason: string | null;
          }[] = [];
          for (const ph of fresh) {
            if (isWikimediaPhoto(ph.url) && !copyNow) {
              copied.push({
                url: ph.url,
                originalUrl: null,
                status: "pending" as const,
                reason: "Waiting to be copied",
              });
              continue;
            }
            if (!isWikimediaPhoto(ph.url)) {
              copied.push({
                url: ph.url,
                originalUrl: null,
                status: "live" as const,
                reason: null,
              });
              continue;
            }
            try {
              copied.push({
                url: await copyPhoto(ph.url),
                originalUrl: ph.url,
                status: "live" as const,
                reason: null,
              });
            } catch (error) {
              copied.push({
                url: ph.url,
                originalUrl: null,
                status: "pending" as const,
                reason: reasonOf(error),
              });
            }
          }
          // A millisecond apart, so the order they were listed in is the order they show in.
          const start = clock.now().getTime();
          await db.insert(photo).values(
            fresh.map((ph, i) => ({
              personId: saved.id,
              url: copied[i]?.url ?? ph.url,
              originalUrl: copied[i]?.originalUrl ?? null,
              status: copied[i]?.status ?? "pending",
              pendingReason: copied[i]?.reason ?? null,
              credit: ph.credit,
              source: ph.source ?? null,
              createdAt: new Date(start + i),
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
    /**
     * Up to `count` matchups for a voter, from one round trip: the pool's candidates with
     * their live photos (minus those this voter reported), and the pairs this voter has voted
     * on or skipped. Pairs in `exclude` (ones the browser holds or just sent) are left out
     * too, and no pair appears twice. Fewer, or none, when the pairs run out.
     */
    async nextMatchups(
      poolSlug: string,
      voterId: string,
      {
        livingOnly = false,
        count = 1,
        exclude = [],
      }: { livingOnly?: boolean; count?: number; exclude?: [string, string][] } = {}
    ): Promise<Matchup[]> {
      const [row] = await poolQueueRows(voterId, livingOnly, poolSlug);
      if (!row) throw new VoterError("unknown_pool", `No pool "${poolSlug}"`);
      return buildQueue(row, count, exclude);
    },

    /**
     * Every pool the voter can pick, in picker order, each with up to `count` matchups ready:
     * one round trip (plus one the first time pools are saved). Lets the browser switch pools
     * at once. A pool made from a rule is included as soon as it exists.
     */
    async matchupsForPools(
      voterId: string,
      { livingOnly = false, count = 3 }: { livingOnly?: boolean; count?: number } = {}
    ): Promise<{ slug: string; name: string; myVotes: number; queue: Matchup[] }[]> {
      await ensurePools();
      const rows = await poolQueueRows(voterId, livingOnly);
      return rows
        .map((row) => ({
          slug: row.slug,
          name: row.name,
          myVotes: row.myVotes,
          queue: buildQueue(row, count, []),
        }))
        .sort((a, b) => poolOrder(a.slug) - poolOrder(b.slug) || a.name.localeCompare(b.name));
    },

    /** The next matchup for a voter, or null when every pair has been seen. */
    async nextMatchup(poolSlug: string, voterId: string, options: { livingOnly?: boolean } = {}) {
      const [next] = await this.nextMatchups(poolSlug, voterId, { ...options, count: 1 });
      return next ?? null;
    },

    /** Moves past a matchup without voting: no rating changes, and the pair won't come back. */
    /**
     * Records that a voter passed on a pair, in two round trips. A skip sent again, or on a
     * pair the voter already judged, changes nothing.
     */
    async skipMatchup(skipped: SkipMatchup) {
      const { voterId, poolSlug, left, right, clientId } = skipped;
      const result = await db.execute(sql`
        select ${pool.id} as pool_id,
          ${alreadyRecorded(sql`${pool.id}`, voterId, [left.personId, right.personId], clientId, skip)}
            as recorded,
          (${recentActions(skipped)})::int as recent
        from ${pool} where ${pool.slug} = ${poolSlug}
      `);
      const [row] = (result as unknown as { rows: unknown[] }).rows as {
        pool_id: string;
        recorded: boolean;
        recent: number;
      }[];
      if (!row) throw new VoterError("unknown_pool", `No pool "${poolSlug}"`);
      if (row.recorded) return;
      if (row.recent >= SETTINGS.anonymous.actionsPerMinute) {
        throw new VoterError("rate_limited", "Slow down a little");
      }
      await db
        .insert(skip)
        .values({
          voterId,
          clientId: clientId ?? null,
          poolId: row.pool_id,
          leftId: left.personId,
          rightId: right.personId,
          leftPhotoId: left.photoId,
          rightPhotoId: right.photoId,
          createdAt: clock.now(),
        })
        .onConflictDoNothing({ target: skip.clientId });
    },

    /**
     * Records one vote and updates both people's ratings in that pool, in two round trips:
     * one read, one write. The write is a single statement (all or nothing), guarded by each
     * entry's vote count; a vote that lands in between makes it fail as a whole, and it's
     * retried once on fresh ratings.
     */
    async castVote(cast: CastVote) {
      if (cast.winner.personId === cast.loser.personId) {
        throw new VoterError("invalid_matchup", "A person can't face themselves");
      }
      try {
        await recordVote(cast);
      } catch (error) {
        // The same vote arrived twice at once: the other copy counted.
        if (isDuplicateClientId(error)) return;
        if (!isVoteConflict(error)) throw error;
        try {
          await recordVote(cast);
        } catch (retryError) {
          if (!isDuplicateClientId(retryError)) throw retryError;
        }
      }
    },

    /** Wikidata people matching a name, flagged when Voter already has them. */
    async searchPeople(query: string): Promise<SuggestionCandidate[]> {
      const trimmed = query.trim();
      if (trimmed.length < 2) return [];
      const matches = await wikidata.search(trimmed);
      if (matches.length === 0) return [];
      const known = await db
        .select({ id: person.id, wikidataId: person.wikidataId })
        .from(person)
        .where(
          inArray(
            person.wikidataId,
            matches.map((m) => m.wikidataId)
          )
        );
      return matches.map((m) => ({
        ...m,
        existingPersonId: known.find((k) => k.wikidataId === m.wikidataId)?.id ?? null,
      }));
    },

    /**
     * A signed-in user suggests a public figure. Their data comes from Wikidata; minors and
     * non-humans are refused outright, and an unknown birth date flags them for an age check.
     */
    async suggestPerson(userId: string, wikidataId: string) {
      const [existing] = await db
        .select({ id: person.id })
        .from(person)
        .where(eq(person.wikidataId, wikidataId));
      if (existing) throw new VoterError("duplicate", existing.id);

      const found = await wikidata.getPerson(wikidataId);
      if (!found) throw new VoterError("not_on_wikidata", "That entry isn't on Wikidata");
      if (!found.isHuman) throw new VoterError("not_a_person", "Only real people can be ranked");
      if (found.birthDate && !isAdult(found.birthDate, clock.now())) {
        throw new VoterError("minor", "Only adults can be ranked");
      }

      await ensurePools();
      const [saved] = await db
        .insert(person)
        .values({
          wikidataId: found.wikidataId,
          name: found.name,
          gender: found.gender,
          countries: found.countries,
          occupations: found.occupations,
          birthDate: found.birthDate,
          deathDate: found.deathDate,
          status: "pending",
          suggestedBy: userId,
          needsAgeCheck: found.birthDate === null,
        })
        .returning({ id: person.id });
      return { personId: saved?.id ?? "" };
    },

    /** What a user suggested, newest first, with where each one stands. */
    async suggestionsBy(userId: string) {
      return db
        .select({
          personId: person.id,
          name: person.name,
          status: person.status,
          rejectionReason: person.rejectionReason,
        })
        .from(person)
        .where(eq(person.suggestedBy, userId))
        .orderBy(desc(person.createdAt));
    },

    /** The admin's queue: suggested people, oldest first, with the pools they'd join. */
    async pendingPeople(): Promise<PendingPerson[]> {
      await ensurePools();
      const [people, pools] = await Promise.all([
        db.select().from(person).where(eq(person.status, "pending")).orderBy(asc(person.createdAt)),
        db.select().from(pool),
      ]);
      return people.map((p) => ({
        personId: p.id,
        wikidataId: p.wikidataId,
        name: p.name,
        gender: p.gender,
        countries: p.countries,
        occupations: p.occupations,
        birthDate: p.birthDate,
        deathDate: p.deathDate,
        needsAgeCheck: p.needsAgeCheck,
        suggestedBy: p.suggestedBy,
        pools: pools
          .filter((pl) => matchesRule(p, pl.rule))
          .map((pl) => pl.slug)
          .sort((a, b) => poolOrder(a) - poolOrder(b)),
      }));
    },

    /**
     * Approves a suggested person, with any corrections, into their pools. Someone flagged
     * for an age check needs a birth date showing they're an adult, or `ageConfirmed`.
     */
    async approvePerson(
      personId: string,
      { edits = {}, ageConfirmed = false }: { edits?: PersonEdits; ageConfirmed?: boolean } = {}
    ) {
      const [found] = await db.select().from(person).where(eq(person.id, personId));
      if (!found) throw new VoterError("unknown_person", "No such person");
      const birthDate = edits.birthDate !== undefined ? edits.birthDate : found.birthDate;
      if (birthDate && !isAdult(birthDate, clock.now())) {
        throw new VoterError("minor", "Only adults can be ranked");
      }
      if (!birthDate && found.needsAgeCheck && !ageConfirmed) {
        throw new VoterError("age_unconfirmed", "Confirm they're an adult first");
      }
      await db
        .update(person)
        .set({ ...edits, status: "approved", needsAgeCheck: false, rejectionReason: null })
        .where(eq(person.id, personId));
      await syncMembership(personId);
    },

    async rejectPerson(personId: string, reason: string) {
      await db
        .update(person)
        .set({ status: "rejected", rejectionReason: reason })
        .where(eq(person.id, personId));
      await syncMembership(personId);
    },

    /**
     * A signed-in user adds a photo of an approved person. It goes live as soon as it passes
     * the automated safety check; a failing photo is never stored.
     */
    async addPhoto({ userId, personId, image, contentType, credit, source = null }: NewPhoto) {
      const [found] = await db
        .select({ id: person.id })
        .from(person)
        .where(and(eq(person.id, personId), eq(person.status, "approved")));
      if (!found) throw new VoterError("unknown_person", "No such person");

      const [banned] = await db.select().from(uploadBan).where(eq(uploadBan.userId, userId));
      if (banned) throw new VoterError("upload_banned", "You can no longer add photos");

      const [mine] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(photo)
        .where(and(eq(photo.personId, personId), eq(photo.uploadedBy, userId)));
      if ((mine?.count ?? 0) >= SETTINGS.photos.perPersonPerUser) {
        throw new VoterError(
          "photo_limit",
          `You can add up to ${SETTINGS.photos.perPersonPerUser} photos of each person`
        );
      }

      const verdict = await safetyCheck.check(image);
      if (!verdict.ok) throw new VoterError("unsafe_photo", verdict.reason);

      const url = await photoStore.put(image, contentType, userId);
      const [saved] = await db
        .insert(photo)
        .values({
          personId,
          url,
          credit: credit.trim(),
          source: source?.trim() || null,
          uploadedBy: userId,
          createdAt: clock.now(),
        })
        .returning({ id: photo.id, url: photo.url });
      return saved;
    },

    /** A voter reports a photo from a matchup; they won't be shown it again. */
    async reportPhoto(voterId: string, photoId: string, reason: ReportReason) {
      const [found] = await db
        .select({ personId: photo.personId })
        .from(photo)
        .where(eq(photo.id, photoId));
      if (!found) throw new VoterError("invalid_matchup", "No such photo");
      await db.insert(report).values({
        personId: found.personId,
        photoId,
        reason,
        reporterId: voterId,
        createdAt: clock.now(),
      });
    },

    /** A photographer, the person or their representative asks for a photo or person to go. */
    async requestTakedown({ personId, photoId = null, name, email, details }: TakedownRequest) {
      const [found] = await db
        .select({ id: person.id })
        .from(person)
        .where(eq(person.id, personId));
      if (!found) throw new VoterError("unknown_person", "No such person");
      await db.insert(report).values({
        personId,
        photoId,
        reason: photoId ? "copyright" : "removal_request",
        details: details.trim() || null,
        contactName: name.trim(),
        contactEmail: email.trim(),
        createdAt: clock.now(),
      });
    },

    /** The admin's moderation queue: open reports and takedown requests, oldest first. */
    async openReports(): Promise<OpenReport[]> {
      const rows = await db
        .select({
          reportId: report.id,
          reason: report.reason,
          details: report.details,
          contactName: report.contactName,
          contactEmail: report.contactEmail,
          createdAt: report.createdAt,
          personId: person.id,
          personName: person.name,
          photoId: photo.id,
          photoUrl: photo.url,
          photoCredit: photo.credit,
          uploadedBy: photo.uploadedBy,
        })
        .from(report)
        .innerJoin(person, eq(person.id, report.personId))
        .leftJoin(photo, eq(photo.id, report.photoId))
        .where(eq(report.status, "open"))
        .orderBy(asc(report.createdAt));
      return rows.map((r) => ({
        reportId: r.reportId,
        reason: r.reason,
        details: r.details,
        contactName: r.contactName,
        contactEmail: r.contactEmail,
        createdAt: r.createdAt,
        person: { personId: r.personId, name: r.personName },
        photo:
          r.photoId && r.photoUrl && r.photoCredit !== null
            ? {
                photoId: r.photoId,
                url: r.photoUrl,
                credit: r.photoCredit,
                uploadedBy: r.uploadedBy,
              }
            : null,
      }));
    },

    async dismissReport(reportId: string) {
      await db.update(report).set({ status: "dismissed" }).where(eq(report.id, reportId));
    },

    /**
     * Takes a photo out of every matchup and list at once and resolves its reports. Its
     * uploader loses upload rights after too many removals.
     */
    async removePhoto(photoId: string) {
      // Leaderboards showing them (or missing the new pool) are rebuilt on the next read.
      boards.clear();
      const [removed] = await db
        .update(photo)
        .set({ status: "removed" })
        .where(eq(photo.id, photoId))
        .returning({ uploadedBy: photo.uploadedBy });
      if (!removed) throw new VoterError("unknown_report", "No such photo");
      await db
        .update(report)
        .set({ status: "resolved" })
        .where(and(eq(report.photoId, photoId), eq(report.status, "open")));

      const uploader = removed.uploadedBy;
      if (!uploader) return;
      const [strikes] = await db
        .select({ count: count() })
        .from(photo)
        .where(and(eq(photo.uploadedBy, uploader), eq(photo.status, "removed")));
      if ((strikes?.count ?? 0) >= SETTINGS.photos.removalsBeforeBan) {
        await db
          .insert(uploadBan)
          .values({ userId: uploader, reason: "Too many photos removed", createdAt: clock.now() })
          .onConflictDoNothing();
      }
    },

    /** Takes a person out of Voter: out of every pool, matchup and leaderboard. */
    /**
     * Copies every photo still served by Wikimedia to Voter's own storage, one at a time.
     * A pending photo goes live once copied; a live photo whose copy fails stays live as it
     * is. Safe to run again: photos already copied are skipped.
     */
    async copyPhotos({
      max = Number.POSITIVE_INFINITY,
      budgetMs = Number.POSITIVE_INFINITY,
      skip = [],
    }: {
      /** At most this many photos this run. */
      max?: number;
      /** Stop starting new copies after this long (ms), so a request ends in time. */
      budgetMs?: number;
      /** Photos that already failed in this loop: not tried again until the next loop. */
      skip?: string[];
    } = {}): Promise<{
      copied: number;
      failed: { photoId: string; reason: string }[];
      /** Photos still to copy after this run, leaving out the skipped ones. */
      left: number;
    }> {
      const skipped = new Set(skip);
      const candidates = (
        await db
          .select({ id: photo.id, url: photo.url, status: photo.status })
          .from(photo)
          .where(inArray(photo.status, ["live", "pending"]))
      )
        .filter((p) => isWikimediaPhoto(p.url) && !skipped.has(p.id))
        // Pending first: those people can't be voted on until their photo is copied.
        .sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending"));
      const started = clock.now().getTime();
      let copied = 0;
      let tried = 0;
      const failed: { photoId: string; reason: string }[] = [];
      for (const p of candidates) {
        if (tried >= max || clock.now().getTime() - started >= budgetMs) break;
        tried += 1;
        try {
          const url = await copyPhoto(p.url);
          await db
            .update(photo)
            .set({ url, originalUrl: p.url, status: "live", pendingReason: null })
            .where(eq(photo.id, p.id));
          copied += 1;
        } catch (error) {
          const reason = reasonOf(error);
          failed.push({ photoId: p.id, reason });
          if (p.status === "pending") {
            await db.update(photo).set({ pendingReason: reason }).where(eq(photo.id, p.id));
          }
        }
      }
      // Leaderboards show cover photos, and newly live people: rebuild them.
      if (copied > 0) boards.clear();
      return { copied, failed, left: candidates.length - copied - failed.length };
    },

    /** Photos waiting to go live, with why, for the admin. */
    async pendingPhotos() {
      return db
        .select({
          photoId: photo.id,
          personName: person.name,
          url: photo.url,
          reason: photo.pendingReason,
        })
        .from(photo)
        .innerJoin(person, eq(person.id, photo.personId))
        .where(eq(photo.status, "pending"))
        .orderBy(asc(person.name));
    },

    /** How many photos are still served by Wikimedia instead of Voter's own storage. */
    async uncopiedPhotoCount() {
      const rows = await db
        .select({ url: photo.url })
        .from(photo)
        .where(inArray(photo.status, ["live", "pending"]));
      return rows.filter((r) => isWikimediaPhoto(r.url)).length;
    },

    async removePerson(personId: string, reason = "Removed") {
      // Leaderboards showing them (or missing the new pool) are rebuilt on the next read.
      boards.clear();
      await db
        .update(person)
        .set({ status: "rejected", rejectionReason: reason })
        .where(eq(person.id, personId));
      await syncMembership(personId);
      await db
        .update(report)
        .set({ status: "resolved" })
        .where(and(eq(report.personId, personId), eq(report.status, "open")));
    },

    async revokeUploads(userId: string, reason = "Revoked by the admin") {
      await db
        .insert(uploadBan)
        .values({ userId, reason, createdAt: clock.now() })
        .onConflictDoNothing();
    },

    async getAnonymousVoteWeight() {
      return anonymousVoteWeight();
    },

    /** Makes anonymous votes count less (0–1) from now on; past votes keep their weight. */
    async setAnonymousVoteWeight(weight: number) {
      const value = Math.min(1, Math.max(0, weight));
      await db
        .insert(setting)
        .values({ key: "anonymousVoteWeight", value })
        .onConflictDoUpdate({ target: setting.key, set: { value } });
    },

    /**
     * Creates a pool from a rule, e.g. living actors, or one country. Every approved person
     * matching it joins, and their ratings are rebuilt by replaying, in time order, every
     * stored vote between two of them, whichever pool it was cast in. New people matching
     * the rule join it from then on, like the built-in pools.
     */
    async createPool({ slug, name, rule }: { slug: string; name: string; rule: PoolRule }) {
      // Leaderboards showing them (or missing the new pool) are rebuilt on the next read.
      boards.clear();
      if (!isPoolSlug(slug)) throw new VoterError("unknown_pool", "Use lowercase words and dashes");
      await ensurePools();
      const [existing] = await db.select({ id: pool.id }).from(pool).where(eq(pool.slug, slug));
      if (existing) throw new VoterError("pool_exists", `A pool "${slug}" already exists`);

      const members = (await db.select().from(person).where(eq(person.status, "approved"))).filter(
        (p) => matchesRule(p, rule)
      );
      const ids = members.map((m) => m.id);

      const ratings = new Map(ids.map((id) => [id, { ...INITIAL_RATING, voteCount: 0 }]));
      if (ids.length > 1) {
        const history = await db
          .select({ winnerId: vote.winnerId, loserId: vote.loserId, weight: vote.weight })
          .from(vote)
          .where(and(inArray(vote.winnerId, ids), inArray(vote.loserId, ids)))
          .orderBy(asc(vote.createdAt));
        for (const { winnerId, loserId, weight } of history) {
          const w = ratings.get(winnerId);
          const l = ratings.get(loserId);
          if (!w || !l) continue;
          const rated = rateVote(w, l, weight);
          ratings.set(winnerId, { ...rated.winner, voteCount: w.voteCount + 1 });
          ratings.set(loserId, { ...rated.loser, voteCount: l.voteCount + 1 });
        }
      }

      await db.transaction(async (tx) => {
        const [created] = await tx
          .insert(pool)
          .values({ slug, name: name.trim(), rule })
          .returning({ id: pool.id });
        if (!created || ids.length === 0) return;
        await tx.insert(entry).values(
          [...ratings].map(([personId, r]) => ({
            poolId: created.id,
            personId,
            rating: r.rating,
            deviation: r.deviation,
            volatility: r.volatility,
            voteCount: r.voteCount,
          }))
        );
      });
      return { members: ids.length };
    },

    /** The pools a voter can pick from, in display order. */
    async listPools() {
      await ensurePools();
      const pools = await db.select({ slug: pool.slug, name: pool.name }).from(pool);
      return pools.sort(
        (a, b) => poolOrder(a.slug) - poolOrder(b.slug) || a.name.localeCompare(b.name)
      );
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

    /**
     * A pool's ranking, everyone with a vote, with each person's move since about a week
     * ago. Built from the pool's cached board; filters apply to it. Reading writes nothing.
     */
    /**
     * Whether a pool's trend marks mean something yet: only once it has a snapshot at least
     * a week old. From the cached board, so it costs nothing next to `leaderboard`.
     */
    async trendsReady(poolSlug: string) {
      return (await board(poolSlug)).trendsReady;
    },

    async leaderboard(
      poolSlug: string,
      filters: LeaderboardFilters = {}
    ): Promise<LeaderboardRow[]> {
      const { ranked, covers, before } = await board(poolSlug);
      const rows = ranked
        .filter((r) => !filters.job || jobGroupsOf(r.occupations).includes(filters.job))
        .filter((r) =>
          matchesRule(
            { ...r, gender: null },
            {
              ...(filters.country && { countries: [filters.country] }),
              ...(filters.occupation && { occupations: [filters.occupation] }),
              ...(filters.living && { living: true }),
            }
          )
        )
        .map(({ personId, name, rating, voteCount }) => ({ personId, name, rating, voteCount }));

      // The filtered list's positions back then: the same people, in the snapshot's order.
      const shown = new Set(rows.map((r) => r.personId));
      const previous = Object.fromEntries(
        Object.entries(before)
          .filter(([id]) => shown.has(id))
          .sort(([, a], [, b]) => a - b)
          .map(([id], i) => [id, i + 1])
      );

      return rows.map((r, i) => {
        const was = previous[r.personId];
        const position = i + 1;
        const trend: Trend =
          was === undefined
            ? { kind: "new" }
            : was === position
              ? { kind: "same" }
              : was > position
                ? { kind: "up", by: was - position }
                : { kind: "down", by: position - was };
        return {
          position,
          ...r,
          provisional: r.voteCount < SETTINGS.leaderboard.settledVotes,
          photo: covers.get(r.personId) ?? null,
          trend,
        };
      });
    },

    /**
     * A person's page: their live photos and where they stand in every pool they're in,
     * overall and among their countries. Null for unknown or unapproved people.
     */
    async getPerson(personId: string): Promise<PersonPage | null> {
      const [found] = await db
        .select()
        .from(person)
        .where(and(eq(person.id, personId), eq(person.status, "approved")));
      if (!found) return null;

      const photos = await db
        .select({ id: photo.id, url: photo.url, credit: photo.credit })
        .from(photo)
        .where(and(eq(photo.personId, personId), eq(photo.status, "live")))
        .orderBy(asc(photo.createdAt), asc(photo.id));

      const memberships = await db
        .select({
          slug: pool.slug,
          name: pool.name,
          voteCount: entry.voteCount,
        })
        .from(entry)
        .innerJoin(pool, eq(pool.id, entry.poolId))
        .where(eq(entry.personId, personId));
      memberships.sort((a, b) => poolOrder(a.slug) - poolOrder(b.slug));

      // Wins, head-to-heads and rank history per pool, in one round trip.
      const statsResult = await db.execute(sql`
        select
          coalesce((
            select json_agg(json_build_object('poolId', w.pool_id, 'count', w.n))
            from (select ${vote.poolId} as pool_id, count(*)::int as n from ${vote}
              where ${vote.winnerId} = ${personId} group by ${vote.poolId}) w
          ), '[]') as wins,
          coalesce((
            select json_agg(json_build_object(
              'poolId', h.pool_id, 'opponentId', h.opponent, 'won', h.won, 'lost', h.lost))
            from (
              select pool_id, opponent, sum(won)::int as won, sum(lost)::int as lost
              from (
                select ${vote.poolId} as pool_id, ${vote.loserId} as opponent, 1 as won, 0 as lost
                from ${vote} where ${vote.winnerId} = ${personId}
                union all
                select ${vote.poolId}, ${vote.winnerId}, 0, 1
                from ${vote} where ${vote.loserId} = ${personId}
              ) t
              group by pool_id, opponent
              having count(*) >= ${MIN_MATCHUP_VOTES}
            ) h
          ), '[]') as matchups,
          coalesce((
            select json_agg(json_build_object(
              'poolId', ${leaderboardSnapshot.poolId}, 'takenAt', ${leaderboardSnapshot.takenAt},
              'position', (${leaderboardSnapshot.positions} ->> ${personId})::int)
              order by ${leaderboardSnapshot.takenAt})
            from ${leaderboardSnapshot}
            where jsonb_exists(${leaderboardSnapshot.positions}, ${personId})
          ), '[]') as history
      `);
      const [stats] = (
        statsResult as unknown as {
          rows: {
            wins: { poolId: string; count: number }[];
            matchups: { poolId: string; opponentId: string; won: number; lost: number }[];
            history: { poolId: string; takenAt: string; position: number }[];
          }[];
        }
      ).rows;
      const wins = stats?.wins ?? [];

      const boardsOf = await Promise.all(memberships.map((m) => board(m.slug)));
      const standings: PoolStanding[] = [];
      for (const [i, m] of memberships.entries()) {
        const { poolId, ranked } = boardsOf[i] as Board;
        const index = ranked.findIndex((r) => r.personId === personId);
        const countryPositions = found.countries.flatMap((country) => {
          const local = ranked.filter((r) => r.countries.includes(country));
          const at = local.findIndex((r) => r.personId === personId);
          return at === -1 ? [] : [{ country, position: at + 1 }];
        });
        const won = wins.find((w) => w.poolId === poolId)?.count ?? 0;
        const { covers } = boardsOf[i] as Board;
        const names = new Map(ranked.map((r) => [r.personId, r.name]));
        const opponents = (stats?.matchups ?? []).flatMap((h) => {
          const name = names.get(h.opponentId);
          if (h.poolId !== poolId || !name) return [];
          const photoUrl = covers.get(h.opponentId)?.url ?? null;
          return [{ personId: h.opponentId, name, photoUrl, won: h.won, lost: h.lost }];
        });
        const most = (key: "won" | "lost") =>
          opponents
            .filter((o) => o[key] > 0)
            .sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name))
            .slice(0, 3);
        standings.push({
          poolSlug: m.slug,
          poolName: m.name,
          position: index === -1 ? null : index + 1,
          countryPositions,
          voteCount: m.voteCount,
          winRate: m.voteCount === 0 ? null : won / m.voteCount,
          history: (stats?.history ?? [])
            .filter((h) => h.poolId === poolId)
            .map((h) => ({
              date: new Date(h.takenAt).toISOString().slice(0, 10),
              position: h.position,
            })),
          bestMatchups: most("won"),
          worstMatchups: most("lost"),
        });
      }

      return {
        personId,
        name: found.name,
        countries: found.countries,
        occupations: found.occupations,
        living: found.deathDate === null,
        photos,
        standings,
      };
    },

    /** The countries and occupations a pool's leaderboard can be filtered by. */
    async filterOptions(poolSlug: string) {
      return (await board(poolSlug)).options;
    },

    /**
     * Saves every pool's positions, for weekly trends. Run once a day by a scheduled job, in
     * one statement; a pool with a snapshot from the last 20 hours is left alone, so a rerun
     * changes nothing. Returns how many pools got one.
     */
    async takeSnapshots(): Promise<number> {
      await ensurePools();
      const now = clock.now();
      const recent = new Date(now.getTime() - 20 * 60 * 60 * 1000);
      const score = sql`e.rating - ${SETTINGS.leaderboard.deviationPenalty} * e.deviation`;
      const result = await db.execute(sql`
        insert into ${leaderboardSnapshot} (pool_id, taken_at, positions)
        select p.id, ${sql.param(now, leaderboardSnapshot.takenAt)}, coalesce((
          select jsonb_object_agg(ranked.person_id, ranked.position)
          from (
            select e.person_id,
              row_number() over (order by ${score} desc, e.rating desc, e.person_id asc) as position
            from ${entry} e join ${person} pe on pe.id = e.person_id
            where e.pool_id = p.id and pe.status = 'approved' and e.vote_count >= 1
          ) ranked
        ), '{}'::jsonb)
        from ${pool} p
        where not exists (
          select 1 from ${leaderboardSnapshot} s
          where s.pool_id = p.id and s.taken_at > ${sql.param(recent, leaderboardSnapshot.takenAt)}
        )
        returning 1
      `);
      return (result as unknown as { rows: unknown[] }).rows.length;
    },

    /**
     * Moves a device's votes, skips and preferences to the account that just signed in on
     * it. Safe to call on every visit: once merged there's nothing left to move.
     */
    /**
     * Moves a device's votes, skips and preferences into the account, in one statement (one
     * round trip, atomic). The account's own preferences win; a first sign-in takes the
     * device's. Merging again moves nothing.
     */
    async mergeVoter(deviceVoterId: string, userVoterId: string) {
      if (deviceVoterId === userVoterId) return;
      await db.execute(sql`
        with moved_votes as (
          update ${vote} set voter_id = ${userVoterId} where ${vote.voterId} = ${deviceVoterId}
        ),
        moved_skips as (
          update ${skip} set voter_id = ${userVoterId} where ${skip.voterId} = ${deviceVoterId}
        ),
        kept_preference as (
          insert into ${voterPreference} (voter_id, pool_slug, living_only)
          select ${userVoterId}, pool_slug, living_only from ${voterPreference}
          where ${voterPreference.voterId} = ${deviceVoterId}
          on conflict do nothing
        )
        delete from ${voterPreference} where ${voterPreference.voterId} = ${deviceVoterId}
      `);
    },

    async getPreferences(voterId: string): Promise<Preferences> {
      const [found] = await db
        .select({ poolSlug: voterPreference.poolSlug, livingOnly: voterPreference.livingOnly })
        .from(voterPreference)
        .where(eq(voterPreference.voterId, voterId));
      return found ?? { poolSlug: null, livingOnly: false };
    },

    async setPreferences(voterId: string, changes: Partial<Preferences>) {
      if (Object.keys(changes).length === 0) return;
      await db
        .insert(voterPreference)
        .values({ voterId, ...changes })
        .onConflictDoUpdate({ target: voterPreference.voterId, set: changes });
    },

    /** How many votes this voter has cast, in every pool. */
    /**
     * A voter's own top 10 in a pool: their votes replayed in order through the same rating
     * as the leaderboard, from default ratings, ranked the same way (rating minus two
     * deviations). Skips and other voters' votes don't count. Two round trips.
     */
    async yourTop(voterId: string, poolSlug: string): Promise<YourTop> {
      const target = await poolBySlug(poolSlug);
      const votes = await db
        .select({ winnerId: vote.winnerId, loserId: vote.loserId })
        .from(vote)
        .where(and(eq(vote.voterId, voterId), eq(vote.poolId, target.id)))
        .orderBy(vote.createdAt, vote.id);
      const ratings = new Map<string, Rating>();
      const ratingOf = (id: string) => ratings.get(id) ?? INITIAL_RATING;
      for (const v of votes) {
        const rated = rateVote(ratingOf(v.winnerId), ratingOf(v.loserId));
        ratings.set(v.winnerId, rated.winner);
        ratings.set(v.loserId, rated.loser);
      }
      const base = { poolSlug: target.slug, poolName: target.name, votes: votes.length };
      if (ratings.size < YOUR_TOP_MIN_PEOPLE) return { ...base, people: [] };

      const score = (r: Rating) => r.rating - 2 * r.deviation;
      const top = [...ratings.entries()]
        .sort(([, a], [, b]) => score(b) - score(a))
        .slice(0, 10)
        .map(([id]) => id);
      return { ...base, people: await rankedPeople(top, voterId) };
    },

    /**
     * Saves the voter's top 10 in a pool as it is now and returns its id for the link, or
     * null when there's no list yet. The saved list holds nothing about the voter.
     */
    async shareTop(voterId: string, poolSlug: string): Promise<string | null> {
      const top = await this.yourTop(voterId, poolSlug);
      if (top.people.length === 0) return null;
      const target = await poolBySlug(poolSlug);
      const id = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
      await db.insert(sharedTop).values({
        id,
        poolId: target.id,
        personIds: top.people.map((p) => p.personId),
      });
      return id;
    },

    /** A shared top 10 as it was saved (minus anyone removed since), or null if unknown. */
    async sharedTop(id: string) {
      const [found] = await db
        .select({
          poolSlug: pool.slug,
          poolName: pool.name,
          personIds: sharedTop.personIds,
          createdAt: sharedTop.createdAt,
        })
        .from(sharedTop)
        .innerJoin(pool, eq(pool.id, sharedTop.poolId))
        .where(eq(sharedTop.id, id));
      if (!found) return null;
      const { personIds, ...rest } = found;
      return { ...rest, people: await rankedPeople(personIds) };
    },

    /**
     * Every approved person with their live photos' count, fewest first: the admin's photo
     * list.
     */
    async peoplePhotoCounts() {
      const rows = await db
        .select({
          personId: person.id,
          name: person.name,
          livePhotos: sql<number>`count(${photo.id})::int`,
        })
        .from(person)
        .leftJoin(photo, and(eq(photo.personId, person.id), eq(photo.status, "live")))
        .where(eq(person.status, "approved"))
        .groupBy(person.id, person.name);
      return rows.sort((a, b) => a.livePhotos - b.livePhotos || a.name.localeCompare(b.name));
    },

    /**
     * The admin adds a photo of a person: cut to card size (from the crop box when given),
     * safety-checked, stored, live at once, with no per-person limit. With `replaces`, that
     * photo is removed once the new one is saved.
     */
    async adminAddPhoto({
      personId,
      image,
      contentType,
      credit,
      source = null,
      crop,
      replaces,
    }: {
      personId: string;
      image: Uint8Array;
      contentType: string;
      credit: string;
      source?: string | null;
      crop?: CropBox | undefined;
      replaces?: string | undefined;
    }) {
      const [found] = await db
        .select({ id: person.id })
        .from(person)
        .where(and(eq(person.id, personId), eq(person.status, "approved")));
      if (!found) throw new VoterError("unknown_person", "No such person");
      if (replaces) {
        const [old] = await db
          .select({ id: photo.id })
          .from(photo)
          .where(and(eq(photo.id, replaces), eq(photo.personId, personId)));
        if (!old) throw new VoterError("unknown_report", "No such photo");
      }
      // The crop comes from the browser: kept inside the photo, or dropped if it's nonsense.
      const card = await images.toCard(image, (crop && normaliseCrop(crop)) ?? undefined);
      const verdict = await safetyCheck.check(card.image);
      if (!verdict.ok) throw new VoterError("unsafe_photo", verdict.reason);
      const url = await photoStore.put(card.image, card.contentType, "admin");
      const [saved] = await db
        .insert(photo)
        .values({
          personId,
          url,
          credit: credit.trim(),
          source: source?.trim() || null,
          createdAt: clock.now(),
        })
        .returning({ id: photo.id, url: photo.url });
      if (replaces) await this.removePhoto(replaces);
      boards.clear();
      return saved;
    },

    /**
     * Famous people Voter doesn't have yet (in any status), for the admin to add: adults only,
     * best known first. Lists are kept an hour, since Wikidata takes a while to build one.
     */
    async famousPeople(query: {
      gender: "female" | "male";
      job: JobGroup;
      country?: string | undefined;
    }) {
      const key = JSON.stringify([query.gender, query.job, query.country ?? null]);
      const cached = famousLists.get(key);
      let list: FamousPerson[];
      if (cached && cached.at > clock.now().getTime() - FAMOUS_LIST_MS) list = cached.people;
      else {
        list = await wikidata.famousPeople({
          gender: query.gender,
          occupations: jobGroupOccupations(query.job),
          country: query.country,
          limit: 150,
        });
        famousLists.set(key, { at: clock.now().getTime(), people: list });
      }
      const ids = list.map((p) => p.wikidataId);
      const have =
        ids.length === 0
          ? []
          : await db
              .select({ wikidataId: person.wikidataId })
              .from(person)
              .where(inArray(person.wikidataId, ids));
      const known = new Set(have.map((h) => h.wikidataId));
      return list
        .filter((p) => !known.has(p.wikidataId))
        .filter((p) => p.birthDate !== null && isAdult(p.birthDate, clock.now()))
        .slice(0, 60);
    },

    /**
     * Adds people from the famous list: checked again on Wikidata, approved, in their pools,
     * each with their Wikidata photo waiting to be copied.
     */
    async addFamousPeople(wikidataIds: string[]) {
      const unique = [...new Set(wikidataIds)];
      if (unique.length > ADD_PEOPLE_MAX) {
        throw new VoterError("rate_limited", `Add at most ${ADD_PEOPLE_MAX} people at a time`);
      }
      return addFromWikidata(unique);
    },

    /**
     * One batch of the bulk add: the best-known people of one gender and job group that Voter
     * doesn't have, added like the famous list's. Running it again adds nobody new.
     */
    async bulkAddBatch({
      gender,
      job,
      limit,
    }: {
      gender: "female" | "male";
      job: JobGroup;
      limit: number;
    }) {
      const size = Math.max(1, Math.min(BULK_BATCH_MAX, Math.floor(limit)));
      const famous = await wikidata.famousPeople({
        gender,
        occupations: jobGroupOccupations(job),
        limit: size,
      });
      const result = await addFromWikidata(famous.map((f) => f.wikidataId));
      return { found: famous.length, ...result };
    },

    async voteCount(voterId: string) {
      const [row] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(vote)
        .where(eq(vote.voterId, voterId));
      return row?.count ?? 0;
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
  return service;
}

export type VoterService = ReturnType<typeof createVoterService>;
