import { db, folders, notes, reminders } from "@jf/db";
import { and, eq, getTableColumns, inArray, isNull } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { getDescendantIds } from "../folder-utils";
import { noteSearchText } from "../search-text";
import type { Op, RepeatRule, SyncTable } from "../sync-protocol";
import type { Folder, Note, Reminder } from "../types";

// The server's side of the sync ops (Local First phase 3): one handler per op, each safe to
// replay. Creates insert the device's id and do nothing if it's there; updates write their
// values (last write wins) with a new `updatedAt`; deletes of a missing row succeed. Every
// statement is scoped to the user, and every handler returns the rows it wrote. No session,
// headers or revalidation here: the push route (ticket 17) brings the user.

// biome-ignore lint/suspicious/noExplicitAny: any Postgres driver (the app's, PGlite in tests)
type AnyPgDb = PgDatabase<PgQueryResultHKT, any>;

/** The rows an op wrote, and the ids it removed. */
export type OpRows = {
  folders?: Folder[];
  notes?: Note[];
  reminders?: Reminder[];
  deleted?: Partial<Record<SyncTable, string[]>>;
};

/**
 * Why an op failed. `permanent`: replaying it won't help (invalid input, a row that isn't the
 * user's or no longer exists); otherwise the device retries later.
 */
export class OpError extends Error {
  constructor(
    message: string,
    readonly permanent = true,
    /** The op's own row doesn't exist (deleted elsewhere, or never the user's): nothing to do. */
    readonly gone = false
  ) {
    super(message);
    this.name = "OpError";
  }
}

const {
  searchText: _searchText,
  searchVector: _searchVector,
  ...noteColumns
} = getTableColumns(notes);

// ─── Input checks: ops come from the browser ─────────────────────────────────

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REPEAT_RULES: readonly RepeatRule[] = ["NONE", "DAILY", "WEEKLY", "MONTHLY", "YEARLY"];

function uuid(value: unknown, what = "id"): string {
  if (typeof value !== "string" || !UUID.test(value)) throw new OpError(`Invalid ${what}`);
  return value;
}
const uuidOrNull = (value: unknown, what: string) => (value === null ? null : uuid(value, what));

function text(value: unknown, what: string): string {
  if (typeof value !== "string") throw new OpError(`Invalid ${what}`);
  return value;
}
const textOrNull = (value: unknown, what: string) => (value === null ? null : text(value, what));

function name(value: unknown): string {
  const trimmed = text(value, "name").trim();
  if (!trimmed) throw new OpError("Name is required");
  return trimmed;
}

function date(value: unknown, what: string): Date {
  const parsed = typeof value === "string" ? new Date(value) : null;
  if (!parsed || Number.isNaN(parsed.getTime())) throw new OpError(`Invalid ${what}`);
  return parsed;
}
const dateOrNull = (value: unknown, what: string) => (value === null ? null : date(value, what));

function bool(value: unknown, what: string): boolean {
  if (typeof value !== "boolean") throw new OpError(`Invalid ${what}`);
  return value;
}

function repeatRule(value: unknown): RepeatRule {
  if (!REPEAT_RULES.includes(value as RepeatRule)) throw new OpError("Invalid repeat rule");
  return value as RepeatRule;
}

// ─── Ownership ───────────────────────────────────────────────────────────────

async function assertOwnFolder(t: AnyPgDb, userId: string, folderId: string | null) {
  if (folderId === null) return;
  const [row] = await t
    .select({ id: folders.id })
    .from(folders)
    .where(and(eq(folders.id, folderId), eq(folders.userId, userId)))
    .limit(1);
  if (!row) throw new OpError("Folder not found");
}

async function assertOwnNote(t: AnyPgDb, userId: string, noteId: string) {
  const [row] = await t
    .select({ id: notes.id })
    .from(notes)
    .where(and(eq(notes.id, noteId), eq(notes.userId, userId)))
    .limit(1);
  if (!row) throw new OpError("Note not found");
}

/** An update that touched nothing: the row is gone (deleted elsewhere) or someone else's. */
function written<T>(rows: T[], what: string): T[] {
  if (rows.length === 0) throw new OpError(`${what} not found`, true, true);
  return rows;
}

/** A create whose id exists but isn't the user's: refused, not gone. */
function created<T>(rows: T[], what: string): T[] {
  if (rows.length === 0) throw new OpError(`${what} not found`);
  return rows;
}

// ─── Folders ─────────────────────────────────────────────────────────────────

async function userFolders(t: AnyPgDb, userId: string): Promise<Folder[]> {
  return t.select().from(folders).where(eq(folders.userId, userId));
}

/** Archives a folder with its subfolders and their notes, or restores them all. */
async function setFolderArchived(
  t: AnyPgDb,
  userId: string,
  id: string,
  archivedAt: Date | null
): Promise<OpRows> {
  return t.transaction(async (tx) => {
    const all = await userFolders(tx, userId);
    const folder = all.find((f) => f.id === id);
    if (!folder) throw new OpError("Folder not found", true, true);
    const now = new Date();

    if (archivedAt) {
      // The live subtree: subfolders archived earlier keep their own date.
      const live = all.filter((f) => f.archivedAt === null || f.id === id);
      const ids = getDescendantIds(id, live);
      const touchedFolders = await tx
        .update(folders)
        .set({ archivedAt, updatedAt: now })
        .where(and(eq(folders.userId, userId), inArray(folders.id, ids)))
        .returning();
      const touchedNotes = await tx
        .update(notes)
        .set({ archivedAt, updatedAt: now })
        .where(
          and(
            eq(notes.userId, userId),
            inArray(notes.parentFolderId, ids),
            isNull(notes.archivedAt)
          )
        )
        .returning(noteColumns);
      return { folders: touchedFolders, notes: touchedNotes };
    }

    // Restore: back under its parent, or at the root when the parent is archived or gone.
    const parent = all.find((f) => f.id === folder.parentFolderId);
    const parentFolderId = parent && parent.archivedAt === null ? parent.id : null;
    const ids = getDescendantIds(id, all);
    const restored = await tx
      .update(folders)
      .set({ archivedAt: null, parentFolderId, updatedAt: now })
      .where(and(eq(folders.id, id), eq(folders.userId, userId)))
      .returning();
    const below = ids.filter((other) => other !== id);
    const touchedFolders = below.length
      ? await tx
          .update(folders)
          .set({ archivedAt: null, updatedAt: now })
          .where(and(eq(folders.userId, userId), inArray(folders.id, below)))
          .returning()
      : [];
    const touchedNotes = await tx
      .update(notes)
      .set({ archivedAt: null, updatedAt: now })
      .where(and(eq(notes.userId, userId), inArray(notes.parentFolderId, ids)))
      .returning(noteColumns);
    return { folders: [...restored, ...touchedFolders], notes: touchedNotes };
  });
}

/** Deletes a folder; the database takes its subfolders, their notes and reminders along. */
async function deleteFolder(t: AnyPgDb, userId: string, id: string): Promise<OpRows> {
  return t.transaction(async (tx) => {
    const all = await userFolders(tx, userId);
    if (!all.some((f) => f.id === id)) return { deleted: { folders: [id] } };
    const folderIds = getDescendantIds(id, all);
    const goneNotes = await tx
      .select({ id: notes.id })
      .from(notes)
      .where(and(eq(notes.userId, userId), inArray(notes.parentFolderId, folderIds)));
    const noteIds = goneNotes.map((n) => n.id);
    const goneReminders = noteIds.length
      ? await tx
          .select({ id: reminders.id })
          .from(reminders)
          .where(and(eq(reminders.userId, userId), inArray(reminders.noteId, noteIds)))
      : [];
    await tx.delete(folders).where(and(eq(folders.id, id), eq(folders.userId, userId)));
    return {
      deleted: { folders: folderIds, notes: noteIds, reminders: goneReminders.map((r) => r.id) },
    };
  });
}

// ─── The switch ──────────────────────────────────────────────────────────────

/**
 * Applies one op for a user and returns what it wrote. Throws `OpError` when the op can't be
 * applied; any other error (the database unreachable) is worth retrying.
 */
export async function applyOp(userId: string, op: Op, t: AnyPgDb = db): Promise<OpRows> {
  const now = new Date();
  switch (op.type) {
    case "folder.create": {
      const id = uuid(op.id);
      const parentFolderId = uuidOrNull(op.parentFolderId, "parent folder");
      await assertOwnFolder(t, userId, parentFolderId);
      await t
        .insert(folders)
        .values({
          id,
          userId,
          parentFolderId,
          name: name(op.name),
          color: textOrNull(op.color, "color"),
        })
        .onConflictDoNothing({ target: folders.id });
      const rows = await t
        .select()
        .from(folders)
        .where(and(eq(folders.id, id), eq(folders.userId, userId)));
      // The id exists but isn't the user's: nothing was written for them.
      return { folders: created(rows, "Folder") };
    }
    case "folder.rename":
      return {
        folders: written(
          await t
            .update(folders)
            .set({ name: name(op.name), updatedAt: now })
            .where(and(eq(folders.id, uuid(op.id)), eq(folders.userId, userId)))
            .returning(),
          "Folder"
        ),
      };
    case "folder.setColor":
      return {
        folders: written(
          await t
            .update(folders)
            .set({ color: textOrNull(op.color, "color"), updatedAt: now })
            .where(and(eq(folders.id, uuid(op.id)), eq(folders.userId, userId)))
            .returning(),
          "Folder"
        ),
      };
    case "folder.move": {
      const id = uuid(op.id);
      const parentFolderId = uuidOrNull(op.parentFolderId, "parent folder");
      if (parentFolderId !== null) {
        const all = await userFolders(t, userId);
        if (!all.some((f) => f.id === parentFolderId)) throw new OpError("Folder not found");
        if (getDescendantIds(id, all).includes(parentFolderId)) {
          throw new OpError("Cannot move a folder into one of its own descendants");
        }
      }
      return {
        folders: written(
          await t
            .update(folders)
            .set({ parentFolderId, updatedAt: now })
            .where(and(eq(folders.id, id), eq(folders.userId, userId)))
            .returning(),
          "Folder"
        ),
      };
    }
    case "folder.setArchived":
      return setFolderArchived(t, userId, uuid(op.id), dateOrNull(op.archivedAt, "archive date"));
    case "folder.delete":
      return deleteFolder(t, userId, uuid(op.id));

    case "note.create": {
      const id = uuid(op.id);
      const parentFolderId = uuidOrNull(op.parentFolderId, "parent folder");
      const title = textOrNull(op.title, "title");
      const body = textOrNull(op.body, "body");
      await assertOwnFolder(t, userId, parentFolderId);
      await t
        .insert(notes)
        .values({
          id,
          userId,
          parentFolderId,
          title: title || null,
          body: body || null,
          searchText: noteSearchText(title, body),
          backgroundColor: text(op.backgroundColor, "colour"),
        })
        .onConflictDoNothing({ target: notes.id });
      const rows = await t
        .select(noteColumns)
        .from(notes)
        .where(and(eq(notes.id, id), eq(notes.userId, userId)));
      return { notes: created(rows, "Note") };
    }
    case "note.update": {
      const title = textOrNull(op.title, "title");
      const body = textOrNull(op.body, "body");
      return {
        notes: written(
          await t
            .update(notes)
            .set({
              title: title || null,
              body: body || null,
              searchText: noteSearchText(title, body),
              backgroundColor: text(op.backgroundColor, "colour"),
              updatedAt: now,
            })
            .where(and(eq(notes.id, uuid(op.id)), eq(notes.userId, userId)))
            .returning(noteColumns),
          "Note"
        ),
      };
    }
    case "note.move": {
      const parentFolderId = uuidOrNull(op.parentFolderId, "parent folder");
      await assertOwnFolder(t, userId, parentFolderId);
      return {
        notes: written(
          await t
            .update(notes)
            .set({ parentFolderId, updatedAt: now })
            .where(and(eq(notes.id, uuid(op.id)), eq(notes.userId, userId)))
            .returning(noteColumns),
          "Note"
        ),
      };
    }
    case "note.setPinned":
      return {
        notes: written(
          await t
            .update(notes)
            .set({ pinned: bool(op.pinned, "pinned"), updatedAt: now })
            .where(and(eq(notes.id, uuid(op.id)), eq(notes.userId, userId)))
            .returning(noteColumns),
          "Note"
        ),
      };
    case "note.setArchived": {
      const id = uuid(op.id);
      const archivedAt = dateOrNull(op.archivedAt, "archive date");
      const set: Partial<typeof notes.$inferInsert> = { archivedAt, updatedAt: now };
      if (archivedAt === null) {
        // Restore: out of an archived or missing folder, to the root.
        const [note] = await t
          .select({ parentFolderId: notes.parentFolderId })
          .from(notes)
          .where(and(eq(notes.id, id), eq(notes.userId, userId)));
        if (!note) throw new OpError("Note not found", true, true);
        if (note.parentFolderId) {
          const [parent] = await t
            .select({ id: folders.id })
            .from(folders)
            .where(
              and(
                eq(folders.id, note.parentFolderId),
                eq(folders.userId, userId),
                isNull(folders.archivedAt)
              )
            );
          if (!parent) set.parentFolderId = null;
        }
      }
      return {
        notes: written(
          await t
            .update(notes)
            .set(set)
            .where(and(eq(notes.id, id), eq(notes.userId, userId)))
            .returning(noteColumns),
          "Note"
        ),
      };
    }
    case "note.delete": {
      const id = uuid(op.id);
      const gone = await t
        .select({ id: reminders.id })
        .from(reminders)
        .where(and(eq(reminders.noteId, id), eq(reminders.userId, userId)));
      await t.delete(notes).where(and(eq(notes.id, id), eq(notes.userId, userId)));
      return { deleted: { notes: [id], reminders: gone.map((r) => r.id) } };
    }

    case "reminder.create": {
      const id = uuid(op.id);
      const noteId = uuid(op.noteId, "note");
      const blockId = text(op.blockId, "block");
      await assertOwnNote(t, userId, noteId);
      await t
        .insert(reminders)
        .values({
          id,
          userId,
          noteId,
          blockId,
          title: text(op.title, "title"),
          scheduledAt: date(op.scheduledAt, "date"),
          repeatRule: repeatRule(op.repeatRule),
        })
        // Its id, or its block's reminder, may already be there.
        .onConflictDoNothing();
      const [mine] = await t
        .select()
        .from(reminders)
        .where(and(eq(reminders.id, id), eq(reminders.userId, userId)));
      if (mine) return { reminders: [mine] };
      // The block already had a reminder (made on another device): that one stands, and the
      // device drops the copy it made.
      const [existing] = await t
        .select()
        .from(reminders)
        .where(
          and(
            eq(reminders.noteId, noteId),
            eq(reminders.blockId, blockId),
            eq(reminders.userId, userId)
          )
        );
      if (!existing) throw new OpError("Reminder not found");
      return { reminders: [existing], deleted: { reminders: [id] } };
    }
    case "reminder.update": {
      const fields = op.fields ?? {};
      const set: Partial<typeof reminders.$inferInsert> = { updatedAt: now };
      if (fields.title !== undefined) set.title = text(fields.title, "title");
      if (fields.scheduledAt !== undefined) set.scheduledAt = date(fields.scheduledAt, "date");
      if (fields.repeatRule !== undefined) set.repeatRule = repeatRule(fields.repeatRule);
      if (fields.isDone !== undefined) set.isDone = bool(fields.isDone, "done flag");
      return {
        reminders: written(
          await t
            .update(reminders)
            .set(set)
            .where(and(eq(reminders.id, uuid(op.id)), eq(reminders.userId, userId)))
            .returning(),
          "Reminder"
        ),
      };
    }
    case "reminder.delete": {
      const id = uuid(op.id);
      await t.delete(reminders).where(and(eq(reminders.id, id), eq(reminders.userId, userId)));
      return { deleted: { reminders: [id] } };
    }
    default: {
      const unknown: never = op;
      throw new OpError(`Unknown op ${(unknown as { type?: unknown }).type}`);
    }
  }
}
