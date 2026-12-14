import type { ChangelogEntry } from "../types";

export const placerEntries: ChangelogEntry[] = [
  {
    id: "placer-search-on-enter",
    date: "2026-12-14",
    kind: "fixed",
    title: "Searching for a place no longer hangs",
    description:
      "Typing coordinates in the search bar could freeze the page; now it goes straight to them. Saved spots still filter as you type, and addresses are looked up when you press Enter, as OpenStreetMap asks. The map credits OpenStreetMap.",
    apps: ["placer"],
  },
  {
    id: "placer-launch",
    date: "2026-06-15",
    kind: "new",
    title: "Placer is live",
    description:
      "Pin places on a map and keep lists of where you've been and where you want to go. Edit a place any time, straight from the map.",
    apps: ["placer"],
  },
];
