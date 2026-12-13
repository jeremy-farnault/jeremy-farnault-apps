"use server";

import type { CardEntry } from "@/components/entry-card";
import { requireAppAccess } from "@jf/auth";
import { ActionError, action } from "@jf/auth/action";
import { deleteEntryById, getEntryById, insertEntry, updateEntryById } from "./entry-mutations";
import {
  DEFAULT_FILTERS,
  type EntryCategory,
  type EntryCursor,
  type FilterParams,
  type JournalerEntry,
  getCalendarDays,
  getCalendarMonths,
  getCalendarYears,
  getEntries,
  searchEntries,
} from "./queries";
import { deleteS3Object, generatePresignedUploadUrl } from "./s3";
import { getPublicImageUrl } from "./s3-url";

// Refuses signed-out users and users below Journaler's gate (it stores photos).
const getUserId = () => requireAppAccess("journaler");

function toCardEntry(e: JournalerEntry): CardEntry {
  return {
    id: e.id,
    title: e.title,
    category: e.category,
    date: e.date,
    comment: e.comment,
    rating: e.rating,
    imageKey: e.imageKey,
    imageUrl: e.imageKey ? getPublicImageUrl(e.imageKey) : null,
  };
}

// ─── Read actions ─────────────────────────────────────────────────────────────

export const fetchEntriesAction = action(async function fetchEntriesAction(
  cursor: EntryCursor | null,
  filters: FilterParams = DEFAULT_FILTERS
) {
  const userId = await getUserId();
  const { entries, nextCursor } = await getEntries(userId, cursor, filters);
  return { entries: entries.map(toCardEntry), nextCursor };
});

export const searchEntriesAction = action(async function searchEntriesAction(
  query: string,
  filters: FilterParams = DEFAULT_FILTERS
) {
  if (!query.trim()) return [];
  const userId = await getUserId();
  const results = await searchEntries(userId, query.trim(), filters);
  return results.map(toCardEntry);
});

export const getCalendarYearsAction = action(async function getCalendarYearsAction(
  filters: Pick<FilterParams, "categories" | "rating"> = { categories: [], rating: null }
) {
  const userId = await getUserId();
  return getCalendarYears(userId, filters);
});

export const getCalendarMonthsAction = action(async function getCalendarMonthsAction(
  year: number,
  filters: Pick<FilterParams, "categories" | "rating"> = { categories: [], rating: null }
) {
  const userId = await getUserId();
  return getCalendarMonths(userId, year, filters);
});

export const getCalendarDaysAction = action(async function getCalendarDaysAction(
  year: number,
  month: number,
  filters: Pick<FilterParams, "categories" | "rating"> = { categories: [], rating: null }
) {
  const userId = await getUserId();
  return getCalendarDays(userId, year, month, filters);
});

// ─── Mutation actions ─────────────────────────────────────────────────────────

export const generatePresignedUploadUrlAction = action(
  async function generatePresignedUploadUrlAction(
    filename: string
  ): Promise<{ key: string; url: string }> {
    return generatePresignedUploadUrl(filename);
  }
);

export const createEntryAction = action(async function createEntryAction(input: {
  title: string;
  category: EntryCategory;
  date: string;
  comment: string | null;
  rating: number | null;
  imageKey: string | null;
}): Promise<CardEntry> {
  const userId = await getUserId();
  const { id } = await insertEntry(userId, input);
  return {
    id,
    title: input.title,
    category: input.category,
    date: input.date,
    comment: input.comment,
    rating: input.rating,
    imageKey: input.imageKey,
    imageUrl: input.imageKey ? getPublicImageUrl(input.imageKey) : null,
  };
});

export const updateEntryAction = action(async function updateEntryAction(input: {
  id: string;
  title: string;
  category: EntryCategory;
  date: string;
  comment: string | null;
  rating: number | null;
  imageKey: string | null;
  removeImage: boolean;
}): Promise<CardEntry> {
  const userId = await getUserId();
  const existing = await getEntryById(userId, input.id);
  if (!existing) throw new ActionError("Entry not found");

  let newImageKey = input.imageKey;

  if (input.removeImage && existing.imageKey) {
    await deleteS3Object(existing.imageKey);
    newImageKey = null;
  } else if (input.imageKey && input.imageKey !== existing.imageKey && existing.imageKey) {
    await deleteS3Object(existing.imageKey);
  }

  await updateEntryById(userId, input.id, {
    title: input.title,
    category: input.category,
    date: input.date,
    comment: input.comment,
    rating: input.rating,
    imageKey: newImageKey,
  });

  return {
    id: input.id,
    title: input.title,
    category: input.category,
    date: input.date,
    comment: input.comment,
    rating: input.rating,
    imageKey: newImageKey,
    imageUrl: newImageKey ? getPublicImageUrl(newImageKey) : null,
  };
});

export const deleteEntryAction = action(async function deleteEntryAction(
  id: string
): Promise<void> {
  const userId = await getUserId();
  const existing = await getEntryById(userId, id);
  if (!existing) throw new ActionError("Entry not found");

  if (existing.imageKey) {
    await deleteS3Object(existing.imageKey);
  }

  await deleteEntryById(userId, id);
});
