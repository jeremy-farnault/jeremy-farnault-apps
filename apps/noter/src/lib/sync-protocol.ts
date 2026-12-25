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
