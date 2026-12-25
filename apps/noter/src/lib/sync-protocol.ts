// The sync wire format, shared by the server routes and the browser's local store. No runtime
// imports (types only), so both sides can load it.

import type { Folder, Note, Reminder } from "./types";

/**
 * Bumped when the wire format changes. The pull route answers any other version with a 409
 * `{ upgradeRequired: true }`, and that client updates its worker and reloads (ticket 15).
 */
export const SYNC_PROTOCOL_VERSION = 1;

/** A row as it travels: every Date as an ISO string. */
export type Dto<T> = {
  [K in keyof T]: T[K] extends Date ? string : T[K] extends Date | null ? string | null : T[K];
};

export type FolderDto = Dto<Folder>;
export type NoteDto = Dto<Note>;
export type ReminderDto = Dto<Reminder>;

export type SyncTable = "folders" | "notes" | "reminders";

/** Every live id of each table, the user's archived rows included. */
export type SyncIds = Record<SyncTable, string[]>;

export interface PullResponse {
  /** The server's clock when the pull started: the client's next `since`. */
  now: string;
  /** Whose rows these are: a device that held another user's wipes them first. */
  userId: string;
  folders: FolderDto[];
  notes: NoteDto[];
  reminders: ReminderDto[];
  /** `ids` only when the client's hash differs: it then drops local rows missing from them. */
  manifest: { hash: string; ids?: SyncIds };
}

const DATE_KEYS = {
  folders: ["archivedAt", "createdAt", "updatedAt"],
  notes: ["archivedAt", "createdAt", "updatedAt"],
  reminders: ["scheduledAt", "firedAt", "createdAt", "updatedAt"],
} as const satisfies {
  folders: readonly (keyof Folder)[];
  notes: readonly (keyof Note)[];
  reminders: readonly (keyof Reminder)[];
};

/** A row for the wire: Dates become ISO strings. */
export function toDto<T extends object>(row: T): Dto<T> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    out[key] = value instanceof Date ? value.toISOString() : value;
  }
  return out as Dto<T>;
}

function fromDto<T>(dto: object, dateKeys: readonly string[]): T {
  const out: Record<string, unknown> = { ...dto };
  for (const key of dateKeys) {
    const value = out[key];
    if (typeof value === "string") out[key] = new Date(value);
  }
  return out as T;
}

export const folderFromDto = (dto: FolderDto): Folder => fromDto(dto, DATE_KEYS.folders);
export const noteFromDto = (dto: NoteDto): Note => fromDto(dto, DATE_KEYS.notes);
export const reminderFromDto = (dto: ReminderDto): Reminder => fromDto(dto, DATE_KEYS.reminders);

// ─── Pushing changes (Local First phase 3) ───────────────────────────────────
//
// Every change Noter makes, as an operation the device can queue offline and the server can
// replay safely. Each names its row by an id the device chose (creates included), states the
// value it sets rather than a change to make (pin = true, not "toggle"), and does nothing more
// the second time.

export type RepeatRule = Reminder["repeatRule"];

export type Op =
  | {
      type: "folder.create";
      id: string;
      parentFolderId: string | null;
      name: string;
      color: string | null;
    }
  | { type: "folder.rename"; id: string; name: string }
  | { type: "folder.setColor"; id: string; color: string | null }
  | { type: "folder.move"; id: string; parentFolderId: string | null }
  /** `archivedAt` null restores; a folder takes its subfolders and their notes along. */
  | { type: "folder.setArchived"; id: string; archivedAt: string | null }
  | { type: "folder.delete"; id: string }
  | {
      type: "note.create";
      id: string;
      parentFolderId: string | null;
      title: string | null;
      body: string | null;
      backgroundColor: string;
    }
  | {
      type: "note.update";
      id: string;
      title: string | null;
      body: string | null;
      backgroundColor: string;
    }
  | { type: "note.move"; id: string; parentFolderId: string | null }
  | { type: "note.setPinned"; id: string; pinned: boolean }
  | { type: "note.setArchived"; id: string; archivedAt: string | null }
  | { type: "note.delete"; id: string }
  | {
      type: "reminder.create";
      id: string;
      noteId: string;
      blockId: string;
      title: string;
      scheduledAt: string;
      repeatRule: RepeatRule;
    }
  | {
      type: "reminder.update";
      id: string;
      fields: { title?: string; scheduledAt?: string; repeatRule?: RepeatRule; isDone?: boolean };
    }
  | { type: "reminder.delete"; id: string };

export type OpType = Op["type"];

/** Every op type, for exhaustiveness checks and validation. */
export const OP_TYPES = [
  "folder.create",
  "folder.rename",
  "folder.setColor",
  "folder.move",
  "folder.setArchived",
  "folder.delete",
  "note.create",
  "note.update",
  "note.move",
  "note.setPinned",
  "note.setArchived",
  "note.delete",
  "reminder.create",
  "reminder.update",
  "reminder.delete",
] as const satisfies readonly OpType[];

/** An op as the device queues it: `opId` makes a replay recognisable, `clientAt` is when it was made. */
export type Envelope = { opId: string; clientAt: string; op: Op };

/** What an op wrote, so the device reconciles without reading again. */
export type OpRowsDto = {
  folders?: FolderDto[];
  notes?: NoteDto[];
  reminders?: ReminderDto[];
  deleted?: Partial<Record<SyncTable, string[]>>;
};

export type OpResult =
  | { opId: string; status: "ok"; rows: OpRowsDto }
  /** `permanent`: replaying won't help (invalid, not the user's); else retry later. */
  | {
      opId: string;
      status: "failed";
      permanent: boolean;
      error: string;
      /** The op's own row no longer exists: the device drops the op, there's nothing to save. */
      gone?: true;
    }
  /** Not tried: an op before it failed and may be retried, so order is kept. */
  | { opId: string; status: "skipped" };
