import { sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type * as schema from "../db/schema";
import type { Clock, SafetyCheckAdapter, WikidataAdapter } from "./adapters";

/** Any Postgres driver Drizzle supports: Neon in the app, PGlite in tests. */
export type VoterDb = PgDatabase<PgQueryResultHKT, typeof schema>;

export interface VoterServiceDeps {
  db: VoterDb;
  clock: Clock;
  wikidata: WikidataAdapter;
  safetyCheck: SafetyCheckAdapter;
}

/**
 * Everything Voter does, in one module: routes and pages call this and nothing below it.
 * Tests drive the same interface against a real schema in memory.
 */
export function createVoterService({ db, clock }: VoterServiceDeps) {
  return {
    /** Whether Voter's database answers. */
    async health() {
      await db.execute(sql`select 1`);
      return { database: "ok" as const, checkedAt: clock.now() };
    },
  };
}

export type VoterService = ReturnType<typeof createVoterService>;
