import { ActionError } from "@jf/auth/action";
import { db, folders, notes } from "@jf/db";
import { and, eq } from "drizzle-orm";

// Not a "use server" module on purpose: these are helpers for the actions, not actions the
// browser could call.

/**
 * Throws unless `folderId` is one of the user's folders. `null` (the root) always passes.
 * Ids come from the browser, so an action must check them before writing rows that point at them.
 */
export async function assertOwnFolder(folderId: string | null, userId: string): Promise<void> {
  if (folderId === null) return;
  const [row] = await db
    .select({ id: folders.id })
    .from(folders)
    .where(and(eq(folders.id, folderId), eq(folders.userId, userId)))
    .limit(1);
  if (!row) throw new ActionError("Folder not found");
}

/** Throws unless `noteId` is one of the user's notes. */
export async function assertOwnNote(noteId: string, userId: string): Promise<void> {
  const [row] = await db
    .select({ id: notes.id })
    .from(notes)
    .where(and(eq(notes.id, noteId), eq(notes.userId, userId)))
    .limit(1);
  if (!row) throw new ActionError("Note not found");
}
