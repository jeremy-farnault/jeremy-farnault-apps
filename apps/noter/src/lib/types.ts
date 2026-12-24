import type { folders, notes, reminders } from "@jf/db";

// Row types only, so client code (the grid helpers, later the local store) can name them
// without importing the server queries.

export type Folder = typeof folders.$inferSelect;

/** The search columns stay in the database: pages never need them. */
export type Note = Omit<typeof notes.$inferSelect, "searchText" | "searchVector">;

export type Reminder = typeof reminders.$inferSelect;
