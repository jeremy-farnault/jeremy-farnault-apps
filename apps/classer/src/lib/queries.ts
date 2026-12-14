import { classerItems, classers, db } from "@jf/db";
import { and, asc, count, desc, eq, ilike, isNotNull, isNull, sql } from "drizzle-orm";

export type Classer = typeof classers.$inferSelect;

/** Where the next page starts in the sorted list. */
export type ClasserCursor = { offset: number };

export const CLASSER_SORTS = [
  "modified-desc",
  "name-asc",
  "name-desc",
  "count-asc",
  "count-desc",
] as const;
export type SortOption = (typeof CLASSER_SORTS)[number];

/** A sort from the URL or the browser, or the default. */
export function parseSort(value: unknown): SortOption {
  return CLASSER_SORTS.includes(value as SortOption) ? (value as SortOption) : "modified-desc";
}

export type ClasserRow = {
  id: string;
  name: string;
  description: string | null;
  imageKey: string | null;
  itemCount: number;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * A page of the user's classers in `sort` order. The database sorts, so each page continues
 * the order of the ones before it (sorting in the browser only ordered the pages loaded).
 */
export async function getClassers(
  userId: string,
  sort: SortOption,
  cursor: ClasserCursor | null,
  limit = 20
): Promise<{ classers: ClasserRow[]; nextCursor: ClasserCursor | null }> {
  const itemCount = count(classerItems.id);
  const name = sql`lower(${classers.name})`;
  const order = {
    "modified-desc": [desc(classers.updatedAt)],
    "name-asc": [asc(name)],
    "name-desc": [desc(name)],
    "count-asc": [asc(itemCount)],
    "count-desc": [desc(itemCount)],
  }[sort];
  const offset = Math.max(0, Math.trunc(cursor?.offset ?? 0));

  const rows = await db
    .select({
      id: classers.id,
      name: classers.name,
      description: classers.description,
      imageKey: classers.imageKey,
      itemCount,
      createdAt: classers.createdAt,
      updatedAt: classers.updatedAt,
    })
    .from(classers)
    .leftJoin(classerItems, eq(classerItems.classerId, classers.id))
    .where(and(eq(classers.userId, userId), isNull(classers.archivedAt)))
    .groupBy(classers.id)
    // Ties go newest first, then by id, so pages never overlap or skip.
    .orderBy(...order, desc(classers.createdAt), desc(classers.id))
    .limit(limit + 1)
    .offset(offset);

  const hasMore = rows.length > limit;
  const result = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor: ClasserCursor | null = hasMore ? { offset: offset + limit } : null;

  return { classers: result, nextCursor };
}

export type ClasserDetail = {
  id: string;
  name: string;
  description: string | null;
  imageKey: string | null;
  archivedAt: Date | null;
};

export type ClasserItemRow = {
  id: string;
  name: string;
  rank: number;
  description: string | null;
  imageKey: string | null;
};

export type ClasserDetailResult = { classer: ClasserDetail; items: ClasserItemRow[] };

export async function getClasserDetail(
  userId: string,
  classerId: string
): Promise<ClasserDetailResult | null> {
  const [row] = await db
    .select({
      id: classers.id,
      name: classers.name,
      description: classers.description,
      imageKey: classers.imageKey,
      archivedAt: classers.archivedAt,
    })
    .from(classers)
    .where(and(eq(classers.id, classerId), eq(classers.userId, userId)))
    .limit(1);

  if (!row) return null;

  const items = await db
    .select({
      id: classerItems.id,
      name: classerItems.name,
      rank: classerItems.rank,
      description: classerItems.description,
      imageKey: classerItems.imageKey,
    })
    .from(classerItems)
    .where(eq(classerItems.classerId, classerId))
    .orderBy(asc(classerItems.rank));

  return { classer: row, items };
}

export async function getArchivedClassers(userId: string): Promise<ClasserRow[]> {
  return db
    .select({
      id: classers.id,
      name: classers.name,
      description: classers.description,
      imageKey: classers.imageKey,
      itemCount: count(classerItems.id),
      createdAt: classers.createdAt,
      updatedAt: classers.updatedAt,
    })
    .from(classers)
    .leftJoin(classerItems, eq(classerItems.classerId, classers.id))
    .where(and(eq(classers.userId, userId), isNotNull(classers.archivedAt)))
    .groupBy(classers.id)
    .orderBy(desc(classers.archivedAt), desc(classers.id));
}

export async function searchClassers(
  userId: string,
  query: string,
  limit = 50
): Promise<ClasserRow[]> {
  return db
    .select({
      id: classers.id,
      name: classers.name,
      description: classers.description,
      imageKey: classers.imageKey,
      itemCount: count(classerItems.id),
      createdAt: classers.createdAt,
      updatedAt: classers.updatedAt,
    })
    .from(classers)
    .leftJoin(classerItems, eq(classerItems.classerId, classers.id))
    .where(
      and(
        eq(classers.userId, userId),
        isNull(classers.archivedAt),
        ilike(classers.name, `%${query}%`)
      )
    )
    .groupBy(classers.id)
    .orderBy(desc(classers.createdAt), desc(classers.id))
    .limit(limit);
}
