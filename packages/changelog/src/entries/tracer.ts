import type { ChangelogEntry } from "../types";

export const tracerEntries: ChangelogEntry[] = [
  {
    id: "tracer-shop-and-routes",
    date: "2026-12-14",
    kind: "fixed",
    title: "Food you buy shows up in your bag at once",
    description:
      "A purchase now appears in the inventory straight away instead of after a reload. When no route can be found, the game says so instead of calculating forever, and pursuers no longer freeze after a network hiccup.",
    apps: ["tracer"],
  },
  {
    id: "tracer-early-build",
    date: "2026-11-06",
    kind: "new",
    title: "Tracer's first early build",
    description:
      "An idle conquest game on a real map of Tokyo, in real time: travel on foot or by train, train your character and fight for the city one zone at a time. Expect rough edges.",
    apps: ["tracer"],
  },
];
