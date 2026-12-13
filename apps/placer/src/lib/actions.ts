"use server";

import { requireAppAccess } from "@jf/auth";
import { ActionError, action } from "@jf/auth/action";
import { db, placerCategories, placerSpots } from "@jf/db";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { generatePresignedUploadUrl } from "./s3";

// Refuses signed-out users and users below Placer's gate (it stores photos).
const getAuthUserId = () => requireAppAccess("placer");

/**
 * Checks what a spot points at before it's written: the ids and keys come from the browser.
 * The category must be the user's (or none), the photo one of the user's uploads
 * (`placer/<userId>/…`), and the coordinates a real place.
 */
async function assertSpotInput(
  data: {
    lat: number;
    lng: number;
    categoryId: string | null;
    photoKey?: string | null | undefined;
  },
  userId: string
): Promise<void> {
  if (
    !Number.isFinite(data.lat) ||
    !Number.isFinite(data.lng) ||
    Math.abs(data.lat) > 90 ||
    Math.abs(data.lng) > 180
  ) {
    throw new ActionError("Invalid location");
  }
  if (data.photoKey && !data.photoKey.startsWith(`placer/${userId}/`)) {
    throw new ActionError("Invalid photo");
  }
  if (data.categoryId !== null) {
    const [category] = await db
      .select({ id: placerCategories.id })
      .from(placerCategories)
      .where(and(eq(placerCategories.id, data.categoryId), eq(placerCategories.userId, userId)))
      .limit(1);
    if (!category) throw new ActionError("Category not found");
  }
}

export const createCategory = action(async function createCategory(data: {
  name: string;
  color: string;
  icon: string;
}): Promise<void> {
  if (!data.name.trim()) throw new ActionError("Name is required");
  const userId = await getAuthUserId();
  await db.insert(placerCategories).values({
    userId,
    name: data.name.trim(),
    color: data.color,
    icon: data.icon,
  });
  revalidatePath("/", "layout");
});

export const deleteCategory = action(async function deleteCategory(id: string): Promise<void> {
  const userId = await getAuthUserId();
  await db
    .delete(placerCategories)
    .where(and(eq(placerCategories.id, id), eq(placerCategories.userId, userId)));
  revalidatePath("/", "layout");
});

export const generatePresignedUploadUrlAction = action(
  async function generatePresignedUploadUrlAction(
    filename: string
  ): Promise<{ key: string; url: string }> {
    return generatePresignedUploadUrl(filename);
  }
);

export const updateSpot = action(async function updateSpot(data: {
  id: string;
  name: string;
  lat: number;
  lng: number;
  categoryId: string | null;
  description: string | null;
  photoKey: string | null | undefined;
}): Promise<void> {
  if (!data.name.trim()) throw new ActionError("Name is required");
  const userId = await getAuthUserId();
  await assertSpotInput(data, userId);
  const setData: Partial<typeof placerSpots.$inferInsert> = {
    name: data.name.trim(),
    lat: data.lat,
    lng: data.lng,
    categoryId: data.categoryId,
    description: data.description,
    updatedAt: new Date(),
  };
  if (data.photoKey !== undefined) setData.photoKey = data.photoKey;
  await db
    .update(placerSpots)
    .set(setData)
    .where(and(eq(placerSpots.id, data.id), eq(placerSpots.userId, userId)));
  revalidatePath("/", "layout");
});

export const createSpot = action(async function createSpot(data: {
  name: string;
  lat: number;
  lng: number;
  categoryId: string | null;
  description: string | null;
  photoKey: string | null;
}): Promise<void> {
  if (!data.name.trim()) throw new ActionError("Name is required");
  const userId = await getAuthUserId();
  await assertSpotInput(data, userId);
  await db.insert(placerSpots).values({
    userId,
    name: data.name.trim(),
    lat: data.lat,
    lng: data.lng,
    categoryId: data.categoryId,
    description: data.description,
    photoKey: data.photoKey,
  });
  revalidatePath("/", "layout");
});
