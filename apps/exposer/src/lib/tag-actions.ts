"use server";

import { requireAppAccess } from "@jf/auth";
import { ActionError, action } from "@jf/auth/action";
import { db, exposerTags } from "@jf/db";
import { and, asc, eq } from "drizzle-orm";

export type Tag = { id: string; name: string; color: string | null };

// Making and changing a portfolio is gated (Exposer stores photos); viewing one isn't.
const requireUserId = () => requireAppAccess("exposer");

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "23505"
  );
}

/** The signed-in user's tags, ordered by name. */
export const getUserTags = action(async function getUserTags(): Promise<Tag[]> {
  const userId = await requireUserId();
  return db
    .select({ id: exposerTags.id, name: exposerTags.name, color: exposerTags.color })
    .from(exposerTags)
    .where(eq(exposerTags.userId, userId))
    .orderBy(asc(exposerTags.name));
});

/** Create a tag, reusing an existing one with the same name (per-user uniqueness). */
export const createTagAction = action(async function createTagAction(
  name: string,
  color?: string | null
): Promise<Tag> {
  const userId = await requireUserId();
  const trimmed = name.trim();
  if (!trimmed) throw new ActionError("Tag name is required.");

  const [inserted] = await db
    .insert(exposerTags)
    .values({ userId, name: trimmed, color: color ?? null })
    .onConflictDoNothing()
    .returning({ id: exposerTags.id, name: exposerTags.name, color: exposerTags.color });
  if (inserted) return inserted;

  // Conflict → the tag already exists; return it.
  const [existing] = await db
    .select({ id: exposerTags.id, name: exposerTags.name, color: exposerTags.color })
    .from(exposerTags)
    .where(and(eq(exposerTags.userId, userId), eq(exposerTags.name, trimmed)))
    .limit(1);
  if (!existing) throw new ActionError("Could not create tag.");
  return existing;
});

export const renameTagAction = action(async function renameTagAction(
  id: string,
  name: string
): Promise<{ error: string } | undefined> {
  const userId = await requireUserId();
  const trimmed = name.trim();
  if (!trimmed) return { error: "Tag name is required." };

  try {
    await db
      .update(exposerTags)
      .set({ name: trimmed })
      .where(and(eq(exposerTags.id, id), eq(exposerTags.userId, userId)));
  } catch (err) {
    if (isUniqueViolation(err)) return { error: "You already have a tag with that name." };
    throw err;
  }
});

export const setTagColorAction = action(async function setTagColorAction(
  id: string,
  color: string | null
): Promise<void> {
  const userId = await requireUserId();
  await db
    .update(exposerTags)
    .set({ color })
    .where(and(eq(exposerTags.id, id), eq(exposerTags.userId, userId)));
});

export const deleteTagAction = action(async function deleteTagAction(id: string): Promise<void> {
  const userId = await requireUserId();
  // Join rows drop via FK cascade; items are untouched.
  await db.delete(exposerTags).where(and(eq(exposerTags.id, id), eq(exposerTags.userId, userId)));
});
