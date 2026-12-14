import type { EntryCategory } from "./queries";

export const ENTRY_CATEGORIES: readonly EntryCategory[] = [
  "Book",
  "Game",
  "Manga",
  "Movie",
  "TV Show",
];

/** The ratings an entry can have: the database allows 1 to 10. */
export const RATINGS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export type EntryInput = {
  title: string;
  category: EntryCategory;
  date: string;
  comment: string | null;
  rating: number | null;
};

/** What's wrong with an entry from the form, or null when the database will take it. */
export function entryProblem(input: EntryInput): string | null {
  if (typeof input.title !== "string" || !input.title.trim()) return "Title is required";
  if (!ENTRY_CATEGORIES.includes(input.category)) return "Choose a category";
  if (typeof input.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
    return "Choose a date";
  }
  if (input.rating !== null && !(RATINGS as readonly number[]).includes(input.rating)) {
    return "Rating goes from 1 to 10";
  }
  return null;
}
