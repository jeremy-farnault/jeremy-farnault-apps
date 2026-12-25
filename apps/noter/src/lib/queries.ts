import { dbRead, folders, notes } from "@jf/db";
import { and, desc, eq, getTableColumns, isNull, sql } from "drizzle-orm";
import { toPrefixTsQuery } from "./search-text";
import type { Folder, Note } from "./types";

// The server's reads that are left: the screens read the device's store (lib/local) since Local
// First ticket 10. Search moves there in ticket 14.

export type { Folder, Note, Reminder } from "./types";

// The search columns stay in the database: the client never needs them.
const {
  searchText: _searchText,
  searchVector: _searchVector,
  ...noteColumns
} = getTableColumns(notes);

export async function getAllFolders(userId: string): Promise<Folder[]> {
  return dbRead
    .select()
    .from(folders)
    .where(and(eq(folders.userId, userId), isNull(folders.archivedAt)));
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
