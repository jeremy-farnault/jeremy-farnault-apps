import { dbRead, folders, notes } from "@jf/db";
import { and, desc, eq, getTableColumns, isNotNull, isNull, sql } from "drizzle-orm";
import { toPrefixTsQuery } from "./search-text";
import type { Folder, Note } from "./types";

// ─── Types ────────────────────────────────────────────────────────────────────

export type { Folder, Note, Reminder } from "./types";

// The search columns stay in the database: pages never need them.
const {
  searchText: _searchText,
  searchVector: _searchVector,
  ...noteColumns
} = getTableColumns(notes);

export type { SortOption, GridItem } from "./grid-utils";
export { getDescendantIds, computeFolderEffectiveDates, getFolderCrumbs } from "./folder-utils";

// ─── Queries ─────────────────────────────────────────────────────────────────
// On Neon's HTTP driver: each query is one request, so start independent ones together.

export async function getAllNotesMinimal(
  userId: string
): Promise<{ id: string; parentFolderId: string | null; updatedAt: Date }[]> {
  return dbRead
    .select({ id: notes.id, parentFolderId: notes.parentFolderId, updatedAt: notes.updatedAt })
    .from(notes)
    .where(and(eq(notes.userId, userId), isNull(notes.archivedAt)));
}

export async function getAllFolders(userId: string): Promise<Folder[]> {
  return dbRead
    .select()
    .from(folders)
    .where(and(eq(folders.userId, userId), isNull(folders.archivedAt)));
}

export async function getFolderById(userId: string, folderId: string): Promise<Folder | null> {
  const [folder] = await dbRead
    .select()
    .from(folders)
    .where(and(eq(folders.id, folderId), eq(folders.userId, userId)))
    .limit(1);

  return folder ?? null;
}

export async function getFolderContents(
  userId: string,
  folderId: string | null
): Promise<{ folders: Folder[]; notes: Note[] }> {
  const [folderRows, noteRows] = await Promise.all([
    dbRead
      .select()
      .from(folders)
      .where(
        and(
          eq(folders.userId, userId),
          folderId ? eq(folders.parentFolderId, folderId) : isNull(folders.parentFolderId),
          isNull(folders.archivedAt)
        )
      ),
    dbRead
      .select(noteColumns)
      .from(notes)
      .where(
        and(
          eq(notes.userId, userId),
          folderId ? eq(notes.parentFolderId, folderId) : isNull(notes.parentFolderId),
          isNull(notes.archivedAt)
        )
      ),
  ]);

  return { folders: folderRows, notes: noteRows };
}

export async function getArchivedFolders(userId: string): Promise<Folder[]> {
  return dbRead
    .select()
    .from(folders)
    .where(and(eq(folders.userId, userId), isNotNull(folders.archivedAt)))
    .orderBy(desc(folders.archivedAt));
}

export async function getArchivedNotes(userId: string): Promise<Note[]> {
  return dbRead
    .select(noteColumns)
    .from(notes)
    .where(and(eq(notes.userId, userId), isNotNull(notes.archivedAt)))
    .orderBy(desc(notes.archivedAt));
}

export async function getNoteById(userId: string, noteId: string): Promise<Note | null> {
  const [note] = await dbRead
    .select(noteColumns)
    .from(notes)
    .where(and(eq(notes.id, noteId), eq(notes.userId, userId)))
    .limit(1);

  return note ?? null;
}

export async function searchNotes(userId: string, query: string): Promise<Note[]> {
  const prefixQuery = toPrefixTsQuery(query);
  if (!prefixQuery) return [];
  const tsQuery = sql`to_tsquery('simple', ${prefixQuery})`;
  return dbRead
    .select(noteColumns)
    .from(notes)
    .where(
      and(
        eq(notes.userId, userId),
        isNull(notes.archivedAt),
        sql`${notes.searchVector} @@ ${tsQuery}`
      )
    )
    .orderBy(desc(sql`ts_rank(${notes.searchVector}, ${tsQuery})`))
    .limit(50);
}
