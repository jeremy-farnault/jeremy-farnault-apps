import { createHash } from "node:crypto";
import { folders, notes, reminders } from "@jf/db";
import { and, eq, getTableColumns, gte, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { type PullResponse, SYNC_PROTOCOL_VERSION, type SyncIds, toDto } from "./sync-protocol";

// Server side of the pull: what changed for a user since the client's last pull.

/** Rows changed this long before `since` come again, so a skewed clock can't lose one. */
export const PULL_OVERLAP_MS = 5_000;

// biome-ignore lint/suspicious/noExplicitAny: any Postgres driver (Neon's HTTP one in the route, PGlite in tests)
type AnyPgDb = PgDatabase<PgQueryResultHKT, any>;

const {
  searchText: _searchText,
  searchVector: _searchVector,
  ...noteColumns
} = getTableColumns(notes);

/** One hash for the three id lists: equal hashes mean the client holds exactly these rows. */
export function manifestHash(ids: SyncIds): string {
  return (["folders", "notes", "reminders"] as const)
    .map((table) => createHash("md5").update(ids[table].join(",")).digest("hex"))
    .join(".");
}

type IdRow = { folders: string[] | null; notes: string[] | null; reminders: string[] | null };

export type PullParams = { since: Date | null; manifestHash: string | null };

/** The query string, or why it's refused. */
export function parsePullParams(
  url: URL
): PullParams | { error: string } | { upgradeRequired: true } {
  // A client on another protocol (a stale shell from the worker's cache, or none named) must
  // update before it syncs: it gets `upgradeRequired` and reloads into the current build.
  if (url.searchParams.get("v") !== String(SYNC_PROTOCOL_VERSION)) return { upgradeRequired: true };
  const sinceRaw = url.searchParams.get("since");
  const since = sinceRaw ? new Date(sinceRaw) : null;
  if (since && Number.isNaN(since.getTime())) return { error: "Invalid since" };
  return { since, manifestHash: url.searchParams.get("manifestHash") };
}

/**
 * The user's rows changed since `since` (all of them without it), archived ones included, and
 * the manifest. The four queries start together: on Neon's HTTP driver each is one request.
 */
export async function pullChanges(
  db: AnyPgDb,
  userId: string,
  { since, manifestHash: clientHash }: PullParams,
  now: Date = new Date()
): Promise<PullResponse> {
  const from = since ? new Date(since.getTime() - PULL_OVERLAP_MS) : null;
  const changed = <T extends typeof folders | typeof notes | typeof reminders>(table: T) =>
    from ? and(eq(table.userId, userId), gte(table.updatedAt, from)) : eq(table.userId, userId);

  const [folderRows, noteRows, reminderRows, idRows] = await Promise.all([
    db.select().from(folders).where(changed(folders)),
    db.select(noteColumns).from(notes).where(changed(notes)),
    db.select().from(reminders).where(changed(reminders)),
    db.execute(sql`
      select
        (select array_agg(id::text order by id) from ${folders} where user_id = ${userId}) as folders,
        (select array_agg(id::text order by id) from ${notes} where user_id = ${userId}) as notes,
        (select array_agg(id::text order by id) from ${reminders} where user_id = ${userId}) as reminders
    `),
  ]);

  // Neon's HTTP driver and PGlite both answer raw SQL with `{ rows }`.
  const row = (idRows as unknown as { rows: IdRow[] }).rows[0];
  const ids: SyncIds = {
    folders: row?.folders ?? [],
    notes: row?.notes ?? [],
    reminders: row?.reminders ?? [],
  };
  const hash = manifestHash(ids);
  // A full pull always carries the ids; a delta only when the client's set differs.
  const sendIds = since === null || clientHash !== hash;

  return {
    now: now.toISOString(),
    userId,
    folders: folderRows.map(toDto),
    notes: noteRows.map(toDto),
    reminders: reminderRows.map(toDto),
    manifest: sendIds ? { hash, ids } : { hash },
  };
}
