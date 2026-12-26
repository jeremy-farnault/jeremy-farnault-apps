import { getDescendantIds } from "../folder-utils";
import { noteSearchText } from "../search-text";
import type { Op, RepeatRule } from "../sync-protocol";
import type { Folder, Reminder } from "../types";
import type { LocalNote, NoterLocalDb } from "./db";
import { enqueue } from "./outbox";

// Every change the app makes (Local First ticket 19): the device's store is written at once and
// the op queued for the server, in ONE transaction, so the two can never drift apart. The
// screens read the store, so they update without waiting on the network; the outbox sends.
// Each write mirrors what the server does with the op (lib/server/mutations.ts), with the same
// folder helper, and the rows the server sends back settle any difference.

export type FolderInput = { parentFolderId: string | null; name: string; color?: string | null };
export type NoteInput = {
  parentFolderId: string | null;
  title: string | null;
  body: string | null;
  backgroundColor: string;
};
export type ReminderInput = {
  noteId: string;
  blockId: string;
  title: string;
  scheduledAt: Date;
  repeatRule: RepeatRule;
};
export type ReminderFields = Partial<{
  title: string;
  scheduledAt: Date;
  repeatRule: RepeatRule;
  isDone: boolean;
}>;

export class MutationError extends Error {}

export function createMutations(db: NoterLocalDb, onQueued: () => void = () => {}) {
  const tables = [db.folders, db.notes, db.reminders, db.outbox, db.meta];

  /** The local write and its op, together or not at all. */
  async function commit<T>(write: () => Promise<T>, op: (result: T) => Op | null): Promise<T> {
    const result = await db.transaction("rw", tables, async () => {
      const value = await write();
      const queued = op(value);
      if (queued) await enqueue(db, queued);
      return value;
    });
    onQueued();
    return result;
  }

  const userId = async () => (await db.getMeta("userId")) ?? "";
  const iso = (date: Date | null) => (date ? date.toISOString() : null);
  const live = (folder: Folder | undefined) => folder && folder.archivedAt === null;

  async function noteRow(id: string): Promise<LocalNote> {
    const note = await db.notes.get(id);
    if (!note) throw new MutationError("Note not found");
    return note;
  }
  async function folderRow(id: string): Promise<Folder> {
    const folder = await db.folders.get(id);
    if (!folder) throw new MutationError("Folder not found");
    return folder;
  }

  const mutations = {
    // ─── Folders ────────────────────────────────────────────────────────────
    async createFolder(input: FolderInput, id: string = crypto.randomUUID()): Promise<Folder> {
      const name = input.name.trim();
      if (!name) throw new MutationError("Name is required");
      const color = input.color ?? null;
      return commit(
        async () => {
          const now = new Date();
          const folder: Folder = {
            id,
            userId: await userId(),
            parentFolderId: input.parentFolderId,
            name,
            color,
            archivedAt: null,
            createdAt: now,
            updatedAt: now,
          };
          await db.folders.add(folder);
          return folder;
        },
        () => ({ type: "folder.create", id, parentFolderId: input.parentFolderId, name, color })
      );
    },

    async renameFolder(id: string, rawName: string): Promise<void> {
      const name = rawName.trim();
      if (!name) throw new MutationError("Name is required");
      return commit(
        async () => {
          await db.folders.update(id, { name, updatedAt: new Date() });
        },
        () => ({ type: "folder.rename", id, name })
      );
    },

    setFolderColor(id: string, color: string | null): Promise<void> {
      return commit(
        async () => {
          await db.folders.update(id, { color, updatedAt: new Date() });
        },
        () => ({ type: "folder.setColor", id, color })
      );
    },

    moveFolder(id: string, parentFolderId: string | null): Promise<void> {
      return commit(
        async () => {
          if (parentFolderId !== null) {
            const all = await db.folders.toArray();
            if (getDescendantIds(id, all).includes(parentFolderId)) {
              throw new MutationError("Cannot move a folder into one of its own descendants");
            }
          }
          await db.folders.update(id, { parentFolderId, updatedAt: new Date() });
        },
        () => ({ type: "folder.move", id, parentFolderId })
      );
    },

    /** Archives the folder with its live subfolders and their live notes, as the server does. */
    archiveFolder(id: string): Promise<void> {
      const archivedAt = new Date();
      return commit(
        async () => {
          const all = await db.folders.toArray();
          const ids = getDescendantIds(
            id,
            all.filter((f) => f.archivedAt === null || f.id === id)
          );
          const now = new Date();
          await db.folders.where("id").anyOf(ids).modify({ archivedAt, updatedAt: now });
          const inside = await db.notes.where("parentFolderId").anyOf(ids).toArray();
          await db.notes.bulkUpdate(
            inside
              .filter((n) => n.archivedAt === null)
              .map((n) => ({ key: n.id, changes: { archivedAt, updatedAt: now } }))
          );
        },
        () => ({ type: "folder.setArchived", id, archivedAt: iso(archivedAt) })
      );
    },

    /** Restores the folder's whole subtree; to the root when its parent is archived or gone. */
    restoreFolder(id: string): Promise<void> {
      return commit(
        async () => {
          const folder = await folderRow(id);
          const all = await db.folders.toArray();
          const parent = all.find((f) => f.id === folder.parentFolderId);
          const parentFolderId = live(parent) ? (parent?.id ?? null) : null;
          const ids = getDescendantIds(id, all);
          const now = new Date();
          await db.folders.update(id, { archivedAt: null, parentFolderId, updatedAt: now });
          await db.folders
            .where("id")
            .anyOf(ids.filter((other) => other !== id))
            .modify({ archivedAt: null, updatedAt: now });
          await db.notes
            .where("parentFolderId")
            .anyOf(ids)
            .modify({ archivedAt: null, updatedAt: now });
        },
        () => ({ type: "folder.setArchived", id, archivedAt: null })
      );
    },

    /** Deletes the folder with everything under it: subfolders, their notes, their reminders. */
    deleteFolder(id: string): Promise<void> {
      return commit(
        async () => {
          const ids = getDescendantIds(id, await db.folders.toArray());
          const noteIds = (await db.notes
            .where("parentFolderId")
            .anyOf(ids)
            .primaryKeys()) as string[];
          await db.reminders.where("noteId").anyOf(noteIds).delete();
          await db.notes.bulkDelete(noteIds);
          await db.folders.bulkDelete(ids);
        },
        () => ({ type: "folder.delete", id })
      );
    },

    // ─── Notes ──────────────────────────────────────────────────────────────
    createNote(input: NoteInput, id: string = crypto.randomUUID()): Promise<LocalNote> {
      const title = input.title || null;
      const body = input.body || null;
      return commit(
        async () => {
          const now = new Date();
          const note: LocalNote = {
            id,
            userId: await userId(),
            parentFolderId: input.parentFolderId,
            title,
            body,
            backgroundColor: input.backgroundColor,
            pinned: false,
            archivedAt: null,
            createdAt: now,
            updatedAt: now,
            searchText: noteSearchText(title, body),
          };
          await db.notes.add(note);
          return note;
        },
        () => ({
          type: "note.create",
          id,
          parentFolderId: input.parentFolderId,
          title,
          body,
          backgroundColor: input.backgroundColor,
        })
      );
    },

    /** Title, body and colour together, as the editor saves them. */
    updateNote(
      id: string,
      fields: { title: string | null; body: string | null; backgroundColor: string }
    ): Promise<void> {
      const title = fields.title || null;
      const body = fields.body || null;
      return commit(
        async () => {
          await noteRow(id);
          await db.notes.update(id, {
            title,
            body,
            backgroundColor: fields.backgroundColor,
            searchText: noteSearchText(title, body),
            updatedAt: new Date(),
          });
        },
        () => ({ type: "note.update", id, title, body, backgroundColor: fields.backgroundColor })
      );
    },

    /** A colour alone: the note's title and body as the device has them go along. */
    async setNoteColor(id: string, backgroundColor: string): Promise<void> {
      const note = await noteRow(id);
      return mutations.updateNote(id, { title: note.title, body: note.body, backgroundColor });
    },

    moveNote(id: string, parentFolderId: string | null): Promise<void> {
      return commit(
        async () => {
          await db.notes.update(id, { parentFolderId, updatedAt: new Date() });
        },
        () => ({ type: "note.move", id, parentFolderId })
      );
    },

    /** The absolute value, never a toggle: a replayed op can't flip it back. */
    setNotePinned(id: string, pinned: boolean): Promise<void> {
      return commit(
        async () => {
          await db.notes.update(id, { pinned, updatedAt: new Date() });
        },
        () => ({ type: "note.setPinned", id, pinned })
      );
    },

    archiveNote(id: string): Promise<void> {
      const archivedAt = new Date();
      return commit(
        async () => {
          await db.notes.update(id, { archivedAt, updatedAt: new Date() });
        },
        () => ({ type: "note.setArchived", id, archivedAt: iso(archivedAt) })
      );
    },

    /** Back from the archive; to the root when its folder is archived or gone. */
    restoreNote(id: string): Promise<void> {
      return commit(
        async () => {
          const note = await noteRow(id);
          const changes: Partial<LocalNote> = { archivedAt: null, updatedAt: new Date() };
          if (note.parentFolderId && !live(await db.folders.get(note.parentFolderId))) {
            changes.parentFolderId = null;
          }
          await db.notes.update(id, changes);
        },
        () => ({ type: "note.setArchived", id, archivedAt: null })
      );
    },

    deleteNote(id: string): Promise<void> {
      return commit(
        async () => {
          await db.reminders.where("noteId").equals(id).delete();
          await db.notes.delete(id);
        },
        () => ({ type: "note.delete", id })
      );
    },

    // ─── Reminders ──────────────────────────────────────────────────────────
    /** One reminder per block: a second create for the same block returns the first. */
    createReminder(input: ReminderInput, id: string = crypto.randomUUID()): Promise<Reminder> {
      return commit(
        async () => {
          const existing = await db.reminders
            .where("[noteId+blockId]")
            .equals([input.noteId, input.blockId])
            .first();
          if (existing) return { reminder: existing, created: false };
          const now = new Date();
          const reminder: Reminder = {
            id,
            userId: await userId(),
            noteId: input.noteId,
            blockId: input.blockId,
            title: input.title,
            scheduledAt: input.scheduledAt,
            repeatRule: input.repeatRule,
            firedAt: null,
            isDone: false,
            createdAt: now,
            updatedAt: now,
          };
          await db.reminders.add(reminder);
          return { reminder, created: true };
        },
        ({ created }) =>
          created
            ? {
                type: "reminder.create",
                id,
                noteId: input.noteId,
                blockId: input.blockId,
                title: input.title,
                scheduledAt: input.scheduledAt.toISOString(),
                repeatRule: input.repeatRule,
              }
            : null
      ).then(({ reminder }) => reminder);
    },

    updateReminder(id: string, fields: ReminderFields): Promise<void> {
      return commit(
        async () => {
          await db.reminders.update(id, { ...fields, updatedAt: new Date() });
        },
        () => ({
          type: "reminder.update",
          id,
          fields: {
            ...(fields.title !== undefined ? { title: fields.title } : {}),
            ...(fields.scheduledAt ? { scheduledAt: fields.scheduledAt.toISOString() } : {}),
            ...(fields.repeatRule ? { repeatRule: fields.repeatRule } : {}),
            ...(fields.isDone !== undefined ? { isDone: fields.isDone } : {}),
          },
        })
      );
    },

    deleteReminder(id: string): Promise<void> {
      return commit(
        async () => {
          await db.reminders.delete(id);
        },
        () => ({ type: "reminder.delete", id })
      );
    },
  };
  return mutations;
}

export type Mutations = ReturnType<typeof createMutations>;
