"use server";

import type { ClasserCardData } from "@/components/classer-card";
import { requireAppAccess } from "@jf/auth";
import { ActionError, action } from "@jf/auth/action";
import { classerItems, db, withTransaction } from "@jf/db";
import {
  type UploadRequest,
  assertOwnKey,
  deleteObjects,
  deleteReplaced,
  presignImageUpload,
  publicUrl,
} from "@jf/storage";
import { and, count, eq, gt, gte, lt, lte, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import {
  archiveClasserById,
  deleteClasserById,
  getClasserById,
  insertClasser,
  restoreClasserById,
  updateClasserById,
} from "./classer-mutations";
import { getClasserItemById, updateClasserItemById } from "./item-mutations";
import type { ClasserCursor, ClasserRow, SortOption } from "./queries";
import { getClassers, parseSort, searchClassers } from "./queries";

export type ClasserResult = {
  id: string;
  name: string;
  description: string | null;
  imageKey: string | null;
  imageUrl: string | null;
};

// Refuses signed-out users and users below Classer's gate (it stores photos).
const getUserId = () => requireAppAccess("classer");

export const generatePresignedUploadUrlAction = action(
  async function generatePresignedUploadUrlAction(
    request: UploadRequest
  ): Promise<{ key: string; url: string }> {
    return presignImageUpload("classer", await getUserId(), request);
  }
);

export const createClasserAction = action(async function createClasserAction(input: {
  name: string;
  description: string | null;
  imageKey: string | null;
}): Promise<ClasserResult> {
  const userId = await getUserId();
  assertOwnKey("classer", userId, input.imageKey);
  const { id } = await insertClasser(userId, input);
  return {
    id,
    name: input.name,
    description: input.description,
    imageKey: input.imageKey,
    imageUrl: input.imageKey ? publicUrl(input.imageKey) : null,
  };
});

// ─── Read actions ─────────────────────────────────────────────────────────────

function toCardClasser(row: ClasserRow): ClasserCardData {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    imageKey: row.imageKey,
    imageUrl: row.imageKey ? publicUrl(row.imageKey) : null,
    itemCount: row.itemCount,
    updatedAt: row.updatedAt,
  };
}

export const fetchClassersAction = action(async function fetchClassersAction(
  sort: SortOption,
  cursor: ClasserCursor | null
): Promise<{ classers: ClasserCardData[]; nextCursor: ClasserCursor | null }> {
  const userId = await getUserId();
  const { classers, nextCursor } = await getClassers(userId, parseSort(sort), cursor);
  return { classers: classers.map(toCardClasser), nextCursor };
});

export const searchClassersAction = action(async function searchClassersAction(
  query: string
): Promise<ClasserCardData[]> {
  if (!query.trim()) return [];
  const userId = await getUserId();
  const results = await searchClassers(userId, query.trim());
  return results.map(toCardClasser);
});

export const archiveClasserAction = action(async function archiveClasserAction(
  id: string
): Promise<void> {
  const userId = await getUserId();
  await archiveClasserById(userId, id);
  revalidatePath("/", "layout");
});

export const restoreClasserAction = action(async function restoreClasserAction(
  id: string
): Promise<void> {
  const userId = await getUserId();
  await restoreClasserById(userId, id);
  revalidatePath("/", "layout");
});

export const deleteClasserAction = action(async function deleteClasserAction(
  id: string
): Promise<void> {
  const userId = await getUserId();
  const existing = await getClasserById(userId, id);
  if (!existing) return;

  const items = await db
    .select({ imageKey: classerItems.imageKey })
    .from(classerItems)
    .where(eq(classerItems.classerId, id));

  await deleteClasserById(userId, id);
  await deleteObjects("classer", userId, [existing.imageKey, ...items.map((i) => i.imageKey)]);
  revalidatePath("/", "layout");
});

// ─── Write actions ────────────────────────────────────────────────────────────

export const updateClasserAction = action(async function updateClasserAction(input: {
  id: string;
  name: string;
  description: string | null;
  imageKey: string | null;
  removeImage: boolean;
}): Promise<ClasserResult> {
  const userId = await getUserId();
  assertOwnKey("classer", userId, input.imageKey);
  const existing = await getClasserById(userId, input.id);
  if (!existing) throw new ActionError("Classer not found");

  const newImageKey = input.removeImage ? null : input.imageKey;

  await updateClasserById(userId, input.id, {
    name: input.name,
    description: input.description,
    imageKey: newImageKey,
  });
  await deleteReplaced("classer", userId, existing.imageKey, newImageKey);
  return {
    id: input.id,
    name: input.name,
    description: input.description,
    imageKey: newImageKey,
    imageUrl: newImageKey ? publicUrl(newImageKey) : null,
  };
});

// ─── Item actions ─────────────────────────────────────────────────────────────

export type ItemResult = {
  id: string;
  name: string;
  description: string | null;
  imageKey: string | null;
  imageUrl: string | null;
  rank: number;
};

/** How many items a classer holds: the rank range comes from here, never from the browser. */
async function countItems(userId: string, classerId: string): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(classerItems)
    .where(and(eq(classerItems.classerId, classerId), eq(classerItems.userId, userId)));
  return row?.total ?? 0;
}

function assertRank(rank: number, max: number): void {
  if (!Number.isInteger(rank) || rank < 1 || rank > max) {
    throw new ActionError(`Rank must be between 1 and ${max}`);
  }
}

export const createItemAction = action(async function createItemAction(input: {
  classerId: string;
  name: string;
  description: string | null;
  imageKey: string | null;
  rank: number;
}): Promise<ItemResult> {
  const userId = await getUserId();
  assertOwnKey("classer", userId, input.imageKey);
  // The classer id comes from the browser: the item must go into one of the user's classers.
  if (!(await getClasserById(userId, input.classerId))) throw new ActionError("Classer not found");
  // A new item takes any rank up to one past the last.
  assertRank(input.rank, (await countItems(userId, input.classerId)) + 1);

  const { id } = await withTransaction(async (tx) => {
    // Two-step rank shift to avoid unique constraint violations during bulk update.
    // Step 1: move affected ranks out of range into a safe staging area.
    await tx
      .update(classerItems)
      .set({ rank: sql`${classerItems.rank} + 1000000`, updatedAt: new Date() })
      .where(
        and(
          eq(classerItems.classerId, input.classerId),
          eq(classerItems.userId, userId),
          gte(classerItems.rank, input.rank)
        )
      );
    // Step 2: land them at their final values (net: +1).
    await tx
      .update(classerItems)
      .set({ rank: sql`${classerItems.rank} - 999999`, updatedAt: new Date() })
      .where(
        and(
          eq(classerItems.classerId, input.classerId),
          eq(classerItems.userId, userId),
          gt(classerItems.rank, 999999)
        )
      );

    const rows = await tx
      .insert(classerItems)
      .values({
        userId,
        classerId: input.classerId,
        name: input.name,
        description: input.description,
        imageKey: input.imageKey,
        rank: input.rank,
      })
      .returning({ id: classerItems.id });

    const row = rows[0];
    if (!row) throw new ActionError("Insert failed to return a row");
    return row;
  });

  revalidatePath(`/classers/${input.classerId}`);

  return {
    id,
    name: input.name,
    description: input.description,
    imageKey: input.imageKey,
    imageUrl: input.imageKey ? publicUrl(input.imageKey) : null,
    rank: input.rank,
  };
});

export const updateItemAction = action(async function updateItemAction(input: {
  id: string;
  name: string;
  description: string | null;
  imageKey: string | null;
  removeImage: boolean;
  rank: number;
}): Promise<ItemResult> {
  const userId = await getUserId();
  assertOwnKey("classer", userId, input.imageKey);
  const existing = await getClasserItemById(userId, input.id);
  if (!existing) throw new ActionError("Item not found");

  // Checked before anything is written or deleted: a refused rank leaves the item as it was.
  if (input.rank !== existing.rank) {
    assertRank(input.rank, await countItems(userId, existing.classerId));
  }
  const newImageKey = input.removeImage ? null : input.imageKey;

  if (input.rank === existing.rank) {
    await updateClasserItemById(userId, input.id, {
      name: input.name,
      description: input.description,
      imageKey: newImageKey,
      rank: existing.rank,
    });
    await deleteReplaced("classer", userId, existing.imageKey, newImageKey);
    revalidatePath(`/classers/${existing.classerId}`);
    return {
      id: input.id,
      name: input.name,
      description: input.description,
      imageKey: newImageKey,
      imageUrl: newImageKey ? publicUrl(newImageKey) : null,
      rank: existing.rank,
    };
  }

  const rankA = existing.rank;
  const rankB = input.rank;

  await withTransaction(async (tx) => {
    await tx
      .update(classerItems)
      .set({ rank: -1, updatedAt: new Date() })
      .where(and(eq(classerItems.id, input.id), eq(classerItems.userId, userId)));

    if (rankB < rankA) {
      await tx
        .update(classerItems)
        .set({ rank: sql`${classerItems.rank} + 1000000`, updatedAt: new Date() })
        .where(
          and(
            eq(classerItems.classerId, existing.classerId),
            eq(classerItems.userId, userId),
            gte(classerItems.rank, rankB),
            lt(classerItems.rank, rankA)
          )
        );
      await tx
        .update(classerItems)
        .set({ rank: sql`${classerItems.rank} - 999999`, updatedAt: new Date() })
        .where(
          and(
            eq(classerItems.classerId, existing.classerId),
            eq(classerItems.userId, userId),
            gt(classerItems.rank, 999999)
          )
        );
    } else {
      await tx
        .update(classerItems)
        .set({ rank: sql`${classerItems.rank} + 1000000`, updatedAt: new Date() })
        .where(
          and(
            eq(classerItems.classerId, existing.classerId),
            eq(classerItems.userId, userId),
            gt(classerItems.rank, rankA),
            lte(classerItems.rank, rankB)
          )
        );
      await tx
        .update(classerItems)
        .set({ rank: sql`${classerItems.rank} - 1000001`, updatedAt: new Date() })
        .where(
          and(
            eq(classerItems.classerId, existing.classerId),
            eq(classerItems.userId, userId),
            gt(classerItems.rank, 999999)
          )
        );
    }

    await tx
      .update(classerItems)
      .set({
        rank: rankB,
        name: input.name,
        description: input.description,
        imageKey: newImageKey,
        updatedAt: new Date(),
      })
      .where(and(eq(classerItems.id, input.id), eq(classerItems.userId, userId)));
  });
  await deleteReplaced("classer", userId, existing.imageKey, newImageKey);
  revalidatePath(`/classers/${existing.classerId}`);

  return {
    id: input.id,
    name: input.name,
    description: input.description,
    imageKey: newImageKey,
    imageUrl: newImageKey ? publicUrl(newImageKey) : null,
    rank: rankB,
  };
});

export const deleteItemAction = action(async function deleteItemAction(input: {
  id: string;
  classerId: string;
}): Promise<void> {
  const userId = await getUserId();
  const existing = await getClasserItemById(userId, input.id);
  if (!existing) throw new ActionError("Item not found");

  const deletedRank = existing.rank;

  await withTransaction(async (tx) => {
    await tx
      .delete(classerItems)
      .where(and(eq(classerItems.id, input.id), eq(classerItems.userId, userId)));

    await tx
      .update(classerItems)
      .set({ rank: sql`${classerItems.rank} + 1000000`, updatedAt: new Date() })
      .where(
        and(
          eq(classerItems.classerId, input.classerId),
          eq(classerItems.userId, userId),
          gt(classerItems.rank, deletedRank)
        )
      );
    await tx
      .update(classerItems)
      .set({ rank: sql`${classerItems.rank} - 1000001`, updatedAt: new Date() })
      .where(
        and(
          eq(classerItems.classerId, input.classerId),
          eq(classerItems.userId, userId),
          gt(classerItems.rank, 999999)
        )
      );
  });

  await deleteObjects("classer", userId, [existing.imageKey]);

  revalidatePath(`/classers/${input.classerId}`);
});
