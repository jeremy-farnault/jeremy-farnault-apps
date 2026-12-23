import type { ChangelogEntry } from "../types";

export const unifierEntries: ChangelogEntry[] = [
  {
    id: "unifier-opens-again",
    date: "2026-12-23",
    kind: "fixed",
    title: "Unifier opens again",
    description: "The app stopped loading with an error after signing in. It opens normally again.",
    apps: ["unifier"],
  },
  {
    id: "unifier-move-keeps-details",
    date: "2026-12-16",
    kind: "improved",
    title: "Moving someone keeps everything you knew",
    description:
      "Details that have no matching field in the new arc are kept on the person's page under the arc they came from, and fill the field again if they move back or the arc gains one with that name.",
    apps: ["unifier"],
  },
  {
    id: "unifier-fresh-orbit-and-local-days",
    date: "2026-12-14",
    kind: "fixed",
    title: "The orbit stays current when you go back",
    description:
      'Going back after logging a touch or editing someone shows the change instead of the old orbit. "Today" and touch times follow your own time zone, and moving people between arcs saves completely or not at all.',
    apps: ["unifier"],
  },
  {
    id: "unifier-log-past-touch",
    date: "2026-09-20",
    kind: "improved",
    title: "Log a past contact",
    description: "Log a catch-up on the day it happened, not just today.",
    apps: ["unifier"],
  },
  {
    id: "unifier-launch",
    date: "2026-09-14",
    kind: "new",
    title: "Unifier is live",
    description:
      "Sort the people who matter into arcs and log a contact in a tap. The orbit shows who you haven't spoken to in a while.",
    apps: ["unifier"],
  },
];
