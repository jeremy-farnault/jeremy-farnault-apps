import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type { PoolRule } from "../service/pools";

// Voter's tables. They live in Voter's own Neon project, never in the shared @jf/db schema,
// so the app can leave the monorepo at launch with its data untouched.

export const personStatusEnum = pgEnum("person_status", ["pending", "approved", "rejected"]);
// pending: added but not shown yet, e.g. Voter couldn't copy it from Wikimedia.
export const photoStatusEnum = pgEnum("photo_status", ["live", "removed", "pending"]);
export const reportReasonEnum = pgEnum("report_reason", [
  "inappropriate",
  "wrong_person",
  "copyright",
  "removal_request",
]);
export const reportStatusEnum = pgEnum("report_status", ["open", "resolved", "dismissed"]);

/** One profile per public figure, shared by every pool they belong to. */
export const person = pgTable("person", {
  id: uuid("id").primaryKey().defaultRandom(),
  wikidataId: text("wikidata_id").notNull().unique(),
  name: text("name").notNull(),
  // Wikidata's sex or gender, as a lowercase label ("female", "male", …).
  gender: text("gender"),
  countries: text("countries").array().notNull().default([]),
  occupations: text("occupations").array().notNull().default([]),
  birthDate: date("birth_date"),
  deathDate: date("death_date"),
  status: personStatusEnum("status").notNull().default("pending"),
  // The account that suggested them; null for people the admin seeded.
  suggestedBy: text("suggested_by"),
  // No birth date on Wikidata: the admin must confirm they're an adult before approving.
  needsAgeCheck: boolean("needs_age_check").notNull().default(false),
  rejectionReason: text("rejection_reason"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const photo = pgTable(
  "photo",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    personId: uuid("person_id")
      .notNull()
      .references(() => person.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    // Shown wherever the photo appears: the photographer and the licence.
    credit: text("credit").notNull(),
    // Where the photo was found, for takedowns.
    source: text("source"),
    // The image Voter copied this photo from (Wikimedia); `url` is Voter's own copy.
    originalUrl: text("original_url"),
    // Why a pending photo isn't live yet.
    pendingReason: text("pending_reason"),
    // The account that uploaded it; null for photos the admin seeded.
    uploadedBy: text("uploaded_by"),
    status: photoStatusEnum("status").notNull().default("live"),
    // How often it was shown in a vote, and how often its person won: better photos are
    // shown more.
    appearances: integer("appearances").notNull().default(0),
    wins: integer("wins").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [index("photo_person_id_idx").on(table.personId)]
);

/** A set of people voted on together, each with their own rating in it. */
export const pool = pgTable("pool", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  // Who belongs: see PoolRule. People join and leave as their data changes.
  rule: jsonb("rule").$type<PoolRule>().notNull().default({}),
});

/** A person within a pool: that pool's Glicko-2 rating. */
export const entry = pgTable(
  "entry",
  {
    poolId: uuid("pool_id")
      .notNull()
      .references(() => pool.id, { onDelete: "cascade" }),
    personId: uuid("person_id")
      .notNull()
      .references(() => person.id, { onDelete: "cascade" }),
    rating: doublePrecision("rating").notNull(),
    deviation: doublePrecision("deviation").notNull(),
    volatility: doublePrecision("volatility").notNull(),
    voteCount: integer("vote_count").notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.poolId, table.personId] })]
);

/**
 * Every vote, raw and forever: new pools are rated by replaying these, so nothing here is
 * ever updated or summarised away.
 */
export const vote = pgTable(
  "vote",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // A signed-in user's id, or an anonymous device id.
    voterId: text("voter_id").notNull(),
    // Made by the browser for each vote, so one sent twice (a retry, a double tap) counts once.
    clientId: text("client_id").unique(),
    poolId: uuid("pool_id")
      .notNull()
      .references(() => pool.id, { onDelete: "cascade" }),
    winnerId: uuid("winner_id")
      .notNull()
      .references(() => person.id, { onDelete: "cascade" }),
    loserId: uuid("loser_id")
      .notNull()
      .references(() => person.id, { onDelete: "cascade" }),
    winnerPhotoId: uuid("winner_photo_id").references(() => photo.id, { onDelete: "set null" }),
    loserPhotoId: uuid("loser_photo_id").references(() => photo.id, { onDelete: "set null" }),
    weight: doublePrecision("weight").notNull().default(1),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("vote_pool_id_created_at_idx").on(table.poolId, table.createdAt),
    index("vote_voter_id_pool_id_idx").on(table.voterId, table.poolId),
  ]
);

/** A matchup a voter skipped: no rating change, but the pair isn't offered to them again. */
export const skip = pgTable(
  "skip",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    voterId: text("voter_id").notNull(),
    // Made by the browser for each vote, so one sent twice (a retry, a double tap) counts once.
    clientId: text("client_id").unique(),
    poolId: uuid("pool_id")
      .notNull()
      .references(() => pool.id, { onDelete: "cascade" }),
    leftId: uuid("left_id")
      .notNull()
      .references(() => person.id, { onDelete: "cascade" }),
    rightId: uuid("right_id")
      .notNull()
      .references(() => person.id, { onDelete: "cascade" }),
    leftPhotoId: uuid("left_photo_id").references(() => photo.id, { onDelete: "set null" }),
    rightPhotoId: uuid("right_photo_id").references(() => photo.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [index("skip_voter_id_pool_id_idx").on(table.voterId, table.poolId)]
);

/**
 * Each pool's leaderboard positions, saved at most once a day when the leaderboard is read.
 * Trends compare today's positions with the snapshot from about a week ago.
 */
export const leaderboardSnapshot = pgTable(
  "leaderboard_snapshot",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    poolId: uuid("pool_id")
      .notNull()
      .references(() => pool.id, { onDelete: "cascade" }),
    takenAt: timestamp("taken_at").notNull(),
    // personId → position.
    positions: jsonb("positions").$type<Record<string, number>>().notNull(),
  },
  (table) => [index("leaderboard_snapshot_pool_id_taken_at_idx").on(table.poolId, table.takenAt)]
);

/** A voter's choices, saved so they follow a signed-in voter across devices. */
export const voterPreference = pgTable("voter_preference", {
  voterId: text("voter_id").primaryKey(),
  poolSlug: text("pool_slug"),
  livingOnly: boolean("living_only").notNull().default(false),
});

/**
 * A photo reported from a matchup, or a takedown request from the public form (about a photo
 * or a whole person). The admin works through the open ones.
 */
export const report = pgTable(
  "report",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    personId: uuid("person_id")
      .notNull()
      .references(() => person.id, { onDelete: "cascade" }),
    // Null when the request is about the whole person.
    photoId: uuid("photo_id").references(() => photo.id, { onDelete: "cascade" }),
    reason: reportReasonEnum("reason").notNull(),
    details: text("details"),
    // A voter id for reports from a matchup; null for takedown requests.
    reporterId: text("reporter_id"),
    // Takedown requests: who's asking and how to reach them.
    contactName: text("contact_name"),
    contactEmail: text("contact_email"),
    status: reportStatusEnum("status").notNull().default("open"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("report_status_idx").on(table.status),
    index("report_reporter_id_idx").on(table.reporterId),
  ]
);

/** Users who may no longer upload photos. */
export const uploadBan = pgTable("upload_ban", {
  userId: text("user_id").primaryKey(),
  reason: text("reason").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/** Photo candidates the admin turned down for a person: never offered for them again. */
export const turnedDownCandidate = pgTable(
  "turned_down_candidate",
  {
    personId: uuid("person_id")
      .notNull()
      .references(() => person.id, { onDelete: "cascade" }),
    // The photo site, and its own id for the photo.
    source: text("source").notNull(),
    sourceId: text("source_id").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.personId, table.source, table.sourceId] })]
);

/** Settings the admin changes at runtime, by key. */
export const setting = pgTable("setting", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

/**
 * A voter's top 10 as it was when they shared it: the pool and the people in order. Holds
 * nothing about who shared it, so a link can't be traced back to a voter or device.
 */
export const sharedTop = pgTable("shared_top", {
  // Random and short, for the link.
  id: text("id").primaryKey(),
  poolId: uuid("pool_id")
    .notNull()
    .references(() => pool.id, { onDelete: "cascade" }),
  personIds: jsonb("person_ids").$type<string[]>().notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
