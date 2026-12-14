import { db, folders, notes } from "@jf/db";
import { and, desc, eq, getTableColumns, isNotNull, isNull, sql } from "drizzle-orm";
import { toPrefixTsQuery } from "./search-text";

// ─── Types ────────────────────────────────────────────────────────────────────

export type Folder = typeof folders.$inferSelect;
// The search columns stay in the database: pages never need them.
const {
  searchText: _searchText,
  searchVector: _searchVector,
  ...noteColumns
} = getTableColumns(notes);

export type Note = Omit<typeof notes.$inferSelect, "searchText" | "searchVector">;

export type { SortOption, GridItem } from "./grid-utils";
export { getDescendantIds, computeFolderEffectiveDates } from "./folder-utils";

// ─── Queries ─────────────────────────────────────────────────────────────────

export async function getAllNotesMinimal(
  userId: string
): Promise<{ id: string; parentFolderId: string | null; updatedAt: Date }[]> {
  return db
    .select({ id: notes.id, parentFolderId: notes.parentFolderId, updatedAt: notes.updatedAt })
    .from(notes)
    .where(and(eq(notes.userId, userId), isNull(notes.archivedAt)));
}

export async function getAllFolders(userId: string): Promise<Folder[]> {
  return db
    .select()
    .from(folders)
    .where(and(eq(folders.userId, userId), isNull(folders.archivedAt)));
}

export async function getFolderById(userId: string, folderId: string): Promise<Folder | null> {
  const [folder] = await db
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
  const folderRows = await db
    .select()
    .from(folders)
    .where(
      and(
        eq(folders.userId, userId),
        folderId ? eq(folders.parentFolderId, folderId) : isNull(folders.parentFolderId),
        isNull(folders.archivedAt)
      )
    );

  const noteRows = await db
    .select(noteColumns)
    .from(notes)
    .where(
      and(
        eq(notes.userId, userId),
        folderId ? eq(notes.parentFolderId, folderId) : isNull(notes.parentFolderId),
        isNull(notes.archivedAt)
      )
    );

  return { folders: folderRows, notes: noteRows };
}

export async function getFolderBreadcrumb(
  folderId: string
): Promise<{ id: string; name: string }[]> {
  const crumbs: { id: string; name: string }[] = [];
  let currentId: string | null = folderId;

  while (currentId) {
    const [folder] = await db.select().from(folders).where(eq(folders.id, currentId)).limit(1);

    if (!folder) break;

    crumbs.unshift({ id: folder.id, name: folder.name });
    currentId = folder.parentFolderId ?? null;
  }

  return crumbs;
}

export async function getArchivedFolders(userId: string): Promise<Folder[]> {
  return db
    .select()
    .from(folders)
    .where(and(eq(folders.userId, userId), isNotNull(folders.archivedAt)))
    .orderBy(desc(folders.archivedAt));
}

export async function getArchivedNotes(userId: string): Promise<Note[]> {
  return db
    .select(noteColumns)
    .from(notes)
    .where(and(eq(notes.userId, userId), isNotNull(notes.archivedAt)))
    .orderBy(desc(notes.archivedAt));
}

export async function getNoteById(userId: string, noteId: string): Promise<Note | null> {
  const [note] = await db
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
  return db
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
