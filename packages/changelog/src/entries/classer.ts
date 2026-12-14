import type { ChangelogEntry } from "../types";

export const classerEntries: ChangelogEntry[] = [
  {
    id: "classer-server-sort-and-rank-check",
    date: "2026-12-14",
    kind: "fixed",
    title: "Sorting covers every classer, not just the first page",
    description:
      "Sorting by name or item count now orders the whole list as you scroll. An item moved to a rank that no longer exists is refused with a message instead of silently dropping your edits, and the forms open above the header.",
    apps: ["classer"],
  },
  {
    id: "classer-sort",
    date: "2026-05-03",
    kind: "improved",
    title: "Sort your lists",
    description: "Order your rankings by last change, name or number of items.",
    apps: ["classer"],
  },
  {
    id: "classer-launch",
    date: "2026-04-30",
    kind: "new",
    title: "Classer is live",
    description:
      "Rank anything: films, restaurants, games. Each item gets a picture, and you reorder a list whenever your taste changes.",
    apps: ["classer"],
  },
];
