"use server";

import type { CardEntry } from "@/components/entry-card";
import { requireAppAccess } from "@jf/auth";
import { ActionError, action } from "@jf/auth/action";
import {
  type UploadRequest,
  assertOwnKey,
  deleteObjects,
  deleteReplaced,
  presignImageUpload,
  publicUrl,
} from "@jf/storage";
import { entryProblem } from "./entry-input";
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
    imageUrl: e.imageKey ? publicUrl(e.imageKey) : null,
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
    request: UploadRequest
  ): Promise<{ key: string; url: string }> {
    return presignImageUpload("journaler", await getUserId(), request);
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
  const problem = entryProblem(input);
  if (problem) throw new ActionError(problem);
  const userId = await getUserId();
  assertOwnKey("journaler", userId, input.imageKey);
  let id: string;
  try {
    ({ id } = await insertEntry(userId, input));
  } catch (err) {
    // The photo was uploaded for this entry: with no entry, nothing would ever use it.
    await deleteObjects("journaler", userId, [input.imageKey]);
    throw err;
  }
  return {
    id,
    title: input.title,
    category: input.category,
    date: input.date,
    comment: input.comment,
    rating: input.rating,
    imageKey: input.imageKey,
    imageUrl: input.imageKey ? publicUrl(input.imageKey) : null,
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
  const problem = entryProblem(input);
  if (problem) throw new ActionError(problem);
  const userId = await getUserId();
  assertOwnKey("journaler", userId, input.imageKey);
  const existing = await getEntryById(userId, input.id);
  if (!existing) throw new ActionError("Entry not found");

  const newImageKey = input.removeImage ? null : input.imageKey;

  try {
    await updateEntryById(userId, input.id, {
      title: input.title,
      category: input.category,
      date: input.date,
      comment: input.comment,
      rating: input.rating,
      imageKey: newImageKey,
    });
  } catch (err) {
    // A photo uploaded for this save and never stored would stay in the bucket for good.
    if (input.imageKey !== existing.imageKey) {
      await deleteObjects("journaler", userId, [input.imageKey]);
    }
    throw err;
  }
  await deleteReplaced("journaler", userId, existing.imageKey, newImageKey);

  return {
    id: input.id,
    title: input.title,
    category: input.category,
    date: input.date,
    comment: input.comment,
    rating: input.rating,
    imageKey: newImageKey,
    imageUrl: newImageKey ? publicUrl(newImageKey) : null,
  };
});

export const deleteEntryAction = action(async function deleteEntryAction(
  id: string
): Promise<void> {
  const userId = await getUserId();
  const existing = await getEntryById(userId, id);
  if (!existing) throw new ActionError("Entry not found");

  await deleteEntryById(userId, id);
  await deleteObjects("journaler", userId, [existing.imageKey]);
});
