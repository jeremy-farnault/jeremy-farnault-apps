import { classerItems, db } from "@jf/db";
import { and, eq } from "drizzle-orm";

type ClasserItemRow = typeof classerItems.$inferSelect;

export async function getClasserItemById(
  userId: string,
  id: string
): Promise<ClasserItemRow | undefined> {
  const rows = await db
    .select()
    .from(classerItems)
    .where(and(eq(classerItems.id, id), eq(classerItems.userId, userId)))
    .limit(1);
  return rows[0];
}

export async function updateClasserItemById(
  userId: string,
  id: string,
  data: { name: string; description: string | null; imageKey: string | null; rank: number }
): Promise<void> {
  await db
    .update(classerItems)
    .set({ ...data, updatedAt: new Date() })
    .where(and(eq(classerItems.id, id), eq(classerItems.userId, userId)));
}
