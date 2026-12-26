import type { Table } from "dexie";
import { noteSearchText } from "../search-text";
import {
  type PullResponse,
  SYNC_PROTOCOL_VERSION,
  type SyncIds,
  folderFromDto,
  noteFromDto,
  reminderFromDto,
} from "../sync-protocol";
import type { LocalNote, NoterLocalDb } from "./db";
import { isNoteOpen } from "./open-notes";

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
    // Signed out (here or in another app): the device keeps nobody's notes. Phase 2 has no
    // unsent changes to lose; a sign-in hydrates again.
    if (res.status === 401) {
      await db.wipe();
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
      // Another account on this device: start from nothing with a full pull.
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

/** One pull's rows, deletions and cursor, all in one transaction. */
async function apply(db: NoterLocalDb, body: PullResponse): Promise<void> {
  const ids: SyncIds | undefined = body.manifest.ids;
  await db.transaction("rw", [db.folders, db.notes, db.reminders, db.meta], async () => {
    await db.folders.bulkPut(body.folders.map(folderFromDto));
    await db.notes.bulkPut(body.notes.filter((n) => !isNoteOpen(n.id)).map(toLocalNote));
    await db.reminders.bulkPut(body.reminders.map(reminderFromDto));
    if (ids) {
      await prune(db.folders, ids.folders);
      await prune(db.notes, ids.notes, isNoteOpen);
      await prune(db.reminders, ids.reminders);
    }
    await db.setMeta("syncCursor", body.now);
    await db.setMeta("manifestHash", body.manifest.hash);
    await db.setMeta("userId", body.userId);
    await db.setMeta("protocolVersion", SYNC_PROTOCOL_VERSION);
  });
}
