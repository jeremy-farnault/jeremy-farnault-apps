import type { ChangelogEntry } from "../types";

export const journalerEntries: ChangelogEntry[] = [
  {
    id: "journaler-ratings-1-to-10",
    date: "2026-12-14",
    kind: "fixed",
    title: "Ratings go from 1 to 10",
    description:
      "The rating picker no longer offers a 0 that could never be saved. A save that fails says why and doesn't leave its photo behind, and the entry form opens above the header.",
    apps: ["journaler"],
  },
  {
    id: "journaler-launch",
    date: "2026-04-20",
    kind: "new",
    title: "Journaler is live",
    description:
      "Log the films, shows, books, games and manga you go through, with a date, a rating out of 10, a comment and a cover image. Filter by category, rating or date to look back on any season.",
    apps: ["journaler"],
  },
];
