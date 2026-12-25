import Dexie, { type EntityTable } from "dexie";
import type { SortOption } from "../grid-utils";
import type { Folder, Note, Reminder } from "../types";

// Noter's copy on the device (IndexedDB, through Dexie), filled by the pull sync.
//
// Rows keep the server's shape, Dates included (IndexedDB stores them as they are), so the grid
// and folder helpers work on them unchanged. Notes add one derived field, `searchText`.
//
// Upgrades: change the schema only in a new `version(n)`, never by editing an old one. Rows on
// the device must survive every upgrade.
//
// IndexedDB leaves a row out of any index whose value is null, and most `parentFolderId` and
// `archivedAt` are null, so those aren't indexed: the queries filter. At a few hundred rows a
// scan is instant.

/** A note as the device keeps it: the title and the body's text, accents folded, for search. */
export type LocalNote = Note & { searchText: string };

/** Who is signed in, as the last session check saw them: enough to open the app offline. */
export type SessionSnapshot = {
  user: {
    id: string;
    email: string;
    name: string | null;
    image: string | null;
    role: string | null;
  };
};

export type MetaValues = {
  /** The server clock of the last pull: the next pull's `since`. */
  syncCursor: string;
  /** The manifest hash the device's ids match. */
  manifestHash: string;
  sort: SortOption;
  /** Whose rows these are: another user's pull wipes them first. */
  userId: string;
  session: SessionSnapshot;
  protocolVersion: number;
  /** What the browser answered when asked to keep the store (`navigator.storage.persist`). */
  storagePersisted: boolean;
};

export type MetaKey = keyof MetaValues;

type MetaRow = { key: string; value: unknown };

export class NoterLocalDb extends Dexie {
  folders!: EntityTable<Folder, "id">;
  notes!: EntityTable<LocalNote, "id">;
  reminders!: EntityTable<Reminder, "id">;
  meta!: EntityTable<MetaRow, "key">;

  constructor(name = "noter") {
    super(name);
    this.version(1).stores({
      folders: "id, parentFolderId, updatedAt",
      notes: "id, parentFolderId, updatedAt",
      reminders: "id, noteId, scheduledAt, [noteId+blockId]",
      meta: "key",
    });
  }

  async getMeta<K extends MetaKey>(key: K): Promise<MetaValues[K] | undefined> {
    const row = await this.meta.get(key);
    return row?.value as MetaValues[K] | undefined;
  }

  async setMeta<K extends MetaKey>(key: K, value: MetaValues[K]): Promise<void> {
    await this.meta.put({ key, value });
  }

  /** Every row and every meta value gone: signed out, or another user. */
  async wipe(): Promise<void> {
    await this.transaction("rw", [this.folders, this.notes, this.reminders, this.meta], () =>
      Promise.all([
        this.folders.clear(),
        this.notes.clear(),
        this.reminders.clear(),
        this.meta.clear(),
      ])
    );
  }
}

let instance: NoterLocalDb | undefined;

/** The page's store, opened on first use (never on the server). */
export function localDb(): NoterLocalDb {
  instance ??= new NoterLocalDb();
  return instance;
}
