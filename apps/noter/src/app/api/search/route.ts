import { toPrefixTsQuery } from "@/lib/search-text";
import type { Note } from "@/lib/types";
import { auth } from "@jf/auth";
import { dbRead, notes } from "@jf/db";
import { and, desc, eq, getTableColumns, isNull, sql } from "drizzle-orm";
import { NextResponse } from "next/server";

// GET /api/search?q=: the server's full-text search, ranked by Postgres (`ts_rank`). The grid
// shows the device's own results first and replaces them with these when they arrive (Local
// First ticket 14). Signed out is a 401 with a JSON body.

// The search columns stay in the database: the client never needs them.
const {
  searchText: _searchText,
  searchVector: _searchVector,
  ...noteColumns
} = getTableColumns(notes);

async function searchNotes(userId: string, query: string): Promise<Note[]> {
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

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  const results = query ? await searchNotes(session.user.id, query) : [];
  return NextResponse.json(results, { headers: { "Cache-Control": "no-store" } });
}
