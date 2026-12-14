import type { ChangelogEntry } from "../types";

export const doserEntries: ChangelogEntry[] = [
  {
    id: "doser-zero-day-medicine",
    date: "2026-12-14",
    kind: "fixed",
    title: "A medicine without pill days can't break the calendar",
    description:
      "Saving a medicine now checks that each pill type lasts at least a day and the dates are real. One saved before with no days no longer stops the calendar from loading.",
    apps: ["doser"],
  },
  {
    id: "doser-launch",
    date: "2026-07-28",
    kind: "new",
    title: "Doser is live",
    description:
      "Log your doses and how you feel, and see the patterns between the two. Install it on your phone too.",
    apps: ["doser"],
  },
];
