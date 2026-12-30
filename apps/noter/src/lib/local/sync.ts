import type { Table } from "dexie";
import { noteSearchText } from "../search-text";
import {
  type OpRowsDto,
  type PullResponse,
  SYNC_PROTOCOL_VERSION,
  type SyncIds,
  folderFromDto,
  noteFromDto,
  reminderFromDto,
} from "../sync-protocol";
import type { LocalNote, NoteConflict, NoterLocalDb } from "./db";
import { isNoteOpen } from "./open-notes";
import { outboxCounts, quarantineOutbox, queuedEntityIds } from "./outbox";

export type PullOutcome = "synced" | "signed-out" | "offline" | "failed" | "upgrade-required";

/** Fetches one pull; the browser's fetch in the app, a stub in tests. */
export type PullFetcher = (query: URLSearchParams) => Promise<Response>;

const browserFetcher: PullFetcher = (query) =>
  fetch(`/api/sync/pull?${query}`, { cache: "no-store", credentials: "same-origin" });

/**
 * The pull sync: asks the server what changed since the last pull and applies it to the
 * device's store in one transaction. One pull at a time: a call while one runs gets its result.
 */
export function createSync(db: NoterLocalDb, fetcher: PullFetcher = browserFetcher) {
  let running: Promise<PullOutcome> | null = null;

  async function pullOnce(): Promise<PullOutcome> {
    const [since, manifestHash] = await Promise.all([
      db.getMeta("syncCursor"),
      db.getMeta("manifestHash"),
    ]);
    const query = new URLSearchParams({ v: String(SYNC_PROTOCOL_VERSION) });
    if (since) query.set("since", since);
    if (manifestHash) query.set("manifestHash", manifestHash);

    let res: Response;
    try {
      res = await fetcher(query);
    } catch {
      return "offline";
    }
    // Signed out (here or in another app): the device keeps nobody's notes, unless changes
    // are still waiting to be sent. Then everything stays until the user signs in again (the
    // auth gate asks), so the changes can still reach the server.
    if (res.status === 401) {
      const { pending, failed } = await outboxCounts(db);
      if (pending + failed === 0) await db.wipe();
      return "signed-out";
    }
    if (res.status === 409) {
      const body = (await res.json().catch(() => null)) as { upgradeRequired?: boolean } | null;
      if (body?.upgradeRequired) return "upgrade-required";
    }
    if (!res.ok) return "failed";

    const body = (await res.json()) as PullResponse;
    const owner = await db.getMeta("userId");
    if (owner !== undefined && owner !== body.userId) {
      // Another account on this device: the previous one's unsent changes are set aside, and
      // the new one starts from nothing with a full pull.
      await quarantineOutbox(db, owner);
      await db.wipe();
      return pullOnce();
    }
    await apply(db, body);
    return "synced";
  }

  return {
    pull(): Promise<PullOutcome> {
      running ??= pullOnce().finally(() => {
        running = null;
      });
      return running;
    },
  };
}

function toLocalNote(dto: PullResponse["notes"][number]): LocalNote {
  const note = noteFromDto(dto);
  return { ...note, searchText: noteSearchText(note.title, note.body) };
}

/** Deletes the local rows whose id the server no longer has (except `skip`'s). */
async function prune(
  // Only the keys are read and deleted, so any of the three tables fits.
  table: Pick<Table<unknown, string>, "toCollection" | "bulkDelete">,
  keep: string[],
  skip: (id: string) => boolean = () => false
) {
  const live = new Set(keep);
  const local = await table.toCollection().primaryKeys();
  const gone = local.filter((id) => !live.has(id) && !skip(id));
  if (gone.length) await table.bulkDelete(gone);
}

/**
 * One pull's rows, deletions and cursor, all in one transaction. Rows with a change still in
 * the outbox, and notes open in an editor, are left as the device has them: they're newer.
 */
async function apply(db: NoterLocalDb, body: PullResponse): Promise<void> {
  const ids: SyncIds | undefined = body.manifest.ids;
  const tables = [db.folders, db.notes, db.reminders, db.meta, db.outbox, db.noteVersions];
  await db.transaction("rw", tables, async () => {
    const queued = await queuedEntityIds(db);
    await guardConflicts(db, body.notes, queued);
    const keep = (id: string) => queued.has(id);
    const keepNote = (id: string) => queued.has(id) || isNoteOpen(id);
    await db.folders.bulkPut(body.folders.filter((f) => !keep(f.id)).map(folderFromDto));
    await db.notes.bulkPut(body.notes.filter((n) => !keepNote(n.id)).map(toLocalNote));
    await db.reminders.bulkPut(body.reminders.filter((r) => !keep(r.id)).map(reminderFromDto));
    // A note skipped because it's open must come again in a later pull, so the cursor stops
    // short of it: the server sends what changed since the cursor (minus a few seconds), and a
    // cursor past the skipped version would lose it for good.
    const skippedOpen = body.notes.filter((n) => !queued.has(n.id) && isNoteOpen(n.id));
    if (ids) {
      await prune(db.folders, ids.folders, keep);
      await prune(db.notes, ids.notes, keepNote);
      await prune(db.reminders, ids.reminders, keep);
    }
    await db.setMeta("syncCursor", cursorAfter(body.now, skippedOpen));
    await db.setMeta("manifestHash", body.manifest.hash);
    await db.setMeta("userId", body.userId);
    await db.setMeta("protocolVersion", SYNC_PROTOCOL_VERSION);
  });
}

/**
 * The cursor a pull leaves: the server's `now`, or the oldest `updatedAt` of a row it skipped
 * for being open, if earlier, so the next pull brings that row again.
 */
export function cursorAfter(now: string, skipped: { updatedAt: string }[]): string {
  let cursor = now;
  for (const row of skipped) {
    if (new Date(row.updatedAt).getTime() < new Date(cursor).getTime()) cursor = row.updatedAt;
  }
  return cursor;
}

/** How many conflicts `meta.conflicts` remembers. */
const CONFLICTS_KEPT = 50;

/**
 * The two-device guard (ticket 22): a note this device has unsent edits to, that the server
 * changed after them (another device saved it later), keeps the device's version, as every
 * queued row does. The server's version is set aside in `noteVersions` and the conflict noted
 * in meta, so the other device's words are recoverable instead of silently overwritten.
 */
async function guardConflicts(
  db: NoterLocalDb,
  incoming: PullResponse["notes"],
  queued: Set<string>
): Promise<void> {
  const conflicts: NoteConflict[] = [];
  for (const dto of incoming) {
    if (!queued.has(dto.id)) continue;
    const local = await db.notes.get(dto.id);
    if (!local) continue;
    const server = noteFromDto(dto);
    const pendingUpdate = await db.outbox
      .where("entityId")
      .equals(dto.id)
      .filter((item) => item.op.type === "note.update")
      .first();
    if (!pendingUpdate) continue;
    if (server.updatedAt <= local.updatedAt) continue;
    const sameText =
      server.title === local.title &&
      server.body === local.body &&
      server.backgroundColor === local.backgroundColor;
    if (sameText) continue;
    // Already set aside (the same server version comes back with every pull until we push).
    const known = await db.noteVersions
      .where("noteId")
      .equals(dto.id)
      .filter((v) => v.note.updatedAt.getTime() === server.updatedAt.getTime())
      .count();
    if (known) continue;
    const at = Date.now();
    const versionId = await db.noteVersions.add({
      noteId: dto.id,
      savedAt: at,
      source: "server",
      note: server,
    });
    conflicts.push({ noteId: dto.id, at, versionId: versionId ?? 0 });
  }
  if (conflicts.length) {
    const earlier = (await db.getMeta("conflicts")) ?? [];
    await db.setMeta("conflicts", [...earlier, ...conflicts].slice(-CONFLICTS_KEPT));
  }
}

/**
 * What a pushed op wrote (the server's answer), into the device's store, in the caller's
 * transaction. Rows that still have a change queued, or a note open in an editor, keep the
 * device's version: the later change carries it.
 */
export async function applyPushedRows(db: NoterLocalDb, rows: OpRowsDto): Promise<void> {
  const queued = await queuedEntityIds(db);
  const keep = (id: string) => queued.has(id) || isNoteOpen(id);
  if (rows.folders) {
    await db.folders.bulkPut(rows.folders.filter((f) => !keep(f.id)).map(folderFromDto));
  }
  if (rows.notes) await db.notes.bulkPut(rows.notes.filter((n) => !keep(n.id)).map(toLocalNote));
  if (rows.reminders) {
    await db.reminders.bulkPut(rows.reminders.filter((r) => !keep(r.id)).map(reminderFromDto));
  }
  const deleted = rows.deleted ?? {};
  if (deleted.folders?.length)
    await db.folders.bulkDelete(deleted.folders.filter((id) => !keep(id)));
  if (deleted.notes?.length) await db.notes.bulkDelete(deleted.notes.filter((id) => !keep(id)));
  if (deleted.reminders?.length) {
    await db.reminders.bulkDelete(deleted.reminders.filter((id) => !keep(id)));
  }
}
