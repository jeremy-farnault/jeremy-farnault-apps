"use server";

import { requireAppAccess } from "@jf/auth";
import { ActionError, action } from "@jf/auth/action";
import { db, folders, notes, withTransaction } from "@jf/db";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDescendantIds } from "./folder-utils";
import { assertOwnFolder } from "./ownership";
import { type Note, getAllFolders, searchNotes } from "./queries";
import { noteSearchText } from "./search-text";

// ─── Folder actions ───────────────────────────────────────────────────────────

export const createFolder = action(async function createFolder(
  parentFolderId: string | null,
  name: string
): Promise<void> {
  if (!name.trim()) throw new ActionError("Name is required");
  const userId = await requireAppAccess("noter");
  await assertOwnFolder(parentFolderId, userId);
  await db.insert(folders).values({
    userId,
    parentFolderId,
    name: name.trim(),
  });
  revalidatePath("/", "layout");
});

export const renameFolder = action(async function renameFolder(
  folderId: string,
  name: string
): Promise<void> {
  if (!name.trim()) throw new ActionError("Name is required");
  const userId = await requireAppAccess("noter");
  await db
    .update(folders)
    .set({ name: name.trim(), updatedAt: new Date() })
    .where(and(eq(folders.id, folderId), eq(folders.userId, userId)));
  revalidatePath("/", "layout");
});

export const moveFolder = action(async function moveFolder(
  folderId: string,
  newParentFolderId: string | null
): Promise<void> {
  const userId = await requireAppAccess("noter");
  await assertOwnFolder(newParentFolderId, userId);
  if (newParentFolderId !== null) {
    const allFolders = await getAllFolders(userId);
    const descendantIds = getDescendantIds(folderId, allFolders);
    if (descendantIds.includes(newParentFolderId)) {
      throw new ActionError("Cannot move a folder into one of its own descendants");
    }
  }
  await db
    .update(folders)
    .set({ parentFolderId: newParentFolderId, updatedAt: new Date() })
    .where(and(eq(folders.id, folderId), eq(folders.userId, userId)));
  revalidatePath("/", "layout");
});

export const archiveFolder = action(async function archiveFolder(folderId: string): Promise<void> {
  const userId = await requireAppAccess("noter");
  const allFolders = await getAllFolders(userId);
  const folderIds = getDescendantIds(folderId, allFolders);
  const now = new Date();

  await withTransaction(async (tx) => {
    await tx
      .update(folders)
      .set({ archivedAt: now, updatedAt: now })
      .where(and(eq(folders.userId, userId), inArray(folders.id, folderIds)));
    await tx
      .update(notes)
      .set({ archivedAt: now, updatedAt: now })
      .where(and(eq(notes.userId, userId), inArray(notes.parentFolderId, folderIds)));
  });

  revalidatePath("/", "layout");
});

export const restoreFolder = action(async function restoreFolder(folderId: string): Promise<void> {
  const userId = await requireAppAccess("noter");

  const [folder] = await db
    .select()
    .from(folders)
    .where(and(eq(folders.id, folderId), eq(folders.userId, userId)))
    .limit(1);
  if (!folder) throw new ActionError("Folder not found");

  let targetParentId = folder.parentFolderId;
  if (targetParentId) {
    const [parent] = await db
      .select()
      .from(folders)
      .where(and(eq(folders.id, targetParentId), isNull(folders.archivedAt)))
      .limit(1);
    if (!parent) targetParentId = null;
  }

  const allUserFolders = await db.select().from(folders).where(eq(folders.userId, userId));
  const folderIds = getDescendantIds(folderId, allUserFolders);
  const descendantIds = folderIds.filter((id) => id !== folderId);
  const now = new Date();

  await withTransaction(async (tx) => {
    await tx
      .update(folders)
      .set({ archivedAt: null, parentFolderId: targetParentId, updatedAt: now })
      .where(and(eq(folders.id, folderId), eq(folders.userId, userId)));

    if (descendantIds.length > 0) {
      await tx
        .update(folders)
        .set({ archivedAt: null, updatedAt: now })
        .where(and(eq(folders.userId, userId), inArray(folders.id, descendantIds)));
    }

    await tx
      .update(notes)
      .set({ archivedAt: null, updatedAt: now })
      .where(and(eq(notes.userId, userId), inArray(notes.parentFolderId, folderIds)));
  });

  revalidatePath("/", "layout");
});

// ─── Note actions ─────────────────────────────────────────────────────────────

export const createNote = action(async function createNote(
  parentFolderId: string | null,
  title: string | null,
  body: string | null,
  color: string
): Promise<string> {
  const userId = await requireAppAccess("noter");
  await assertOwnFolder(parentFolderId, userId);
  const result = await db
    .insert(notes)
    .values({
      userId,
      parentFolderId,
      title: title || null,
      body: body || null,
      searchText: noteSearchText(title, body),
      backgroundColor: color,
    })
    .returning({ id: notes.id });
  const created = result[0];
  if (!created) throw new ActionError("Failed to create note");
  return created.id;
});

export const updateNote = action(async function updateNote(
  noteId: string,
  title: string | null,
  body: string | null,
  color: string
): Promise<void> {
  const userId = await requireAppAccess("noter");
  await db
    .update(notes)
    .set({
      title: title || null,
      body: body || null,
      searchText: noteSearchText(title, body),
      backgroundColor: color,
      updatedAt: new Date(),
    })
    .where(and(eq(notes.id, noteId), eq(notes.userId, userId)));
});

export const archiveNote = action(async function archiveNote(noteId: string): Promise<void> {
  const userId = await requireAppAccess("noter");
  await db
    .update(notes)
    .set({ archivedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(notes.id, noteId), eq(notes.userId, userId)));
  revalidatePath("/", "layout");
});

export const restoreNote = action(async function restoreNote(noteId: string): Promise<void> {
  const userId = await requireAppAccess("noter");
  const [note] = await db
    .select()
    .from(notes)
    .where(and(eq(notes.id, noteId), eq(notes.userId, userId)))
    .limit(1);
  if (!note) throw new ActionError("Note not found");

  let targetFolderId = note.parentFolderId;
  if (targetFolderId) {
    const [parent] = await db
      .select()
      .from(folders)
      .where(and(eq(folders.id, targetFolderId), isNull(folders.archivedAt)))
      .limit(1);
    if (!parent) targetFolderId = null;
  }

  await db
    .update(notes)
    .set({ archivedAt: null, parentFolderId: targetFolderId, updatedAt: new Date() })
    .where(and(eq(notes.id, noteId), eq(notes.userId, userId)));
  revalidatePath("/", "layout");
});

export const toggleNotePin = action(async function toggleNotePin(noteId: string): Promise<void> {
  const userId = await requireAppAccess("noter");
  const [note] = await db
    .select()
    .from(notes)
    .where(and(eq(notes.id, noteId), eq(notes.userId, userId)))
    .limit(1);
  if (!note) throw new ActionError("Note not found");

  await db
    .update(notes)
    .set({ pinned: !note.pinned, updatedAt: new Date() })
    .where(and(eq(notes.id, noteId), eq(notes.userId, userId)));

  revalidatePath("/", "layout");
});

export const deleteNote = action(async function deleteNote(noteId: string): Promise<void> {
  const userId = await requireAppAccess("noter");
  await db.delete(notes).where(and(eq(notes.id, noteId), eq(notes.userId, userId)));
  revalidatePath("/", "layout");
});

export const updateFolderColor = action(async function updateFolderColor(
  folderId: string,
  color: string | null
): Promise<void> {
  const userId = await requireAppAccess("noter");
  await db
    .update(folders)
    .set({ color, updatedAt: new Date() })
    .where(and(eq(folders.id, folderId), eq(folders.userId, userId)));
  revalidatePath("/", "layout");
});

export const deleteFolder = action(async function deleteFolder(folderId: string): Promise<void> {
  const userId = await requireAppAccess("noter");
  await db.delete(folders).where(and(eq(folders.id, folderId), eq(folders.userId, userId)));
  revalidatePath("/", "layout");
});

export const searchNotesAction = action(async function searchNotesAction(
  query: string
): Promise<Note[]> {
  if (!query.trim()) return [];
  const userId = await requireAppAccess("noter");
  return searchNotes(userId, query.trim());
});

export const moveNote = action(async function moveNote(
  noteId: string,
  newParentFolderId: string | null
): Promise<void> {
  const userId = await requireAppAccess("noter");
  await assertOwnFolder(newParentFolderId, userId);
  await db
    .update(notes)
    .set({ parentFolderId: newParentFolderId, updatedAt: new Date() })
    .where(and(eq(notes.id, noteId), eq(notes.userId, userId)));
  revalidatePath("/", "layout");
});
