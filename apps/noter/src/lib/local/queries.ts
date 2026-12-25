import { getFolderCrumbs } from "../folder-utils";
import type { Folder, Reminder } from "../types";
import type { LocalNote, NoterLocalDb } from "./db";

// The reads the screens need, over the device's store. Filters rather than indexes: see db.ts.

/** The live folders and notes directly inside a folder (`null`: the root). */
export async function localFolderContents(
  db: NoterLocalDb,
  folderId: string | null
): Promise<{ folders: Folder[]; notes: LocalNote[] }> {
  const inHere = (row: { parentFolderId: string | null; archivedAt: Date | null }) =>
    row.parentFolderId === folderId && row.archivedAt === null;
  const [folders, notes] = await Promise.all([
    db.folders.filter(inHere).toArray(),
    db.notes.filter(inHere).toArray(),
  ]);
  return { folders, notes };
}

/** Every live folder: the tree, the move dialogs, the breadcrumbs. */
export function localAllFolders(db: NoterLocalDb): Promise<Folder[]> {
  return db.folders.filter((f) => f.archivedAt === null).toArray();
}

/** Every live note, for the folders' last-change dates. */
export function localAllNotes(db: NoterLocalDb): Promise<LocalNote[]> {
  return db.notes.filter((n) => n.archivedAt === null).toArray();
}

export async function localNote(db: NoterLocalDb, id: string): Promise<LocalNote | null> {
  return (await db.notes.get(id)) ?? null;
}

/** The archive, newest first. */
export async function localArchived(
  db: NoterLocalDb
): Promise<{ folders: Folder[]; notes: LocalNote[] }> {
  const byArchived = (a: { archivedAt: Date | null }, b: { archivedAt: Date | null }) =>
    (b.archivedAt?.getTime() ?? 0) - (a.archivedAt?.getTime() ?? 0);
  const [folders, notes] = await Promise.all([
    db.folders.filter((f) => f.archivedAt !== null).toArray(),
    db.notes.filter((n) => n.archivedAt !== null).toArray(),
  ]);
  return { folders: folders.sort(byArchived), notes: notes.sort(byArchived) };
}

/** The breadcrumb down to a folder; an archived folder still shows itself. */
export async function localCrumbs(
  db: NoterLocalDb,
  folderId: string
): Promise<{ id: string; name: string }[]> {
  return getFolderCrumbs(folderId, await db.folders.toArray());
}

export function localReminders(db: NoterLocalDb, noteId: string): Promise<Reminder[]> {
  return db.reminders.where("noteId").equals(noteId).toArray();
}
