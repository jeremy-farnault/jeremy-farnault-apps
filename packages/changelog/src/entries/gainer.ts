import type { ChangelogEntry } from "../types";

export const gainerEntries: ChangelogEntry[] = [
  {
    id: "gainer-comma-decimals",
    date: "2026-12-14",
    kind: "fixed",
    title: "Weights and distances with a comma",
    description:
      '"82,5" kg now saves like "82.5", and a cardio distance typed with a comma keeps its decimals instead of being cut to whole kilometres.',
    apps: ["gainer"],
  },
  {
    id: "gainer-last-set-hint",
    date: "2026-11-09",
    kind: "fixed",
    title: "The right last set",
    description: "The hint under an exercise shows your actual last set from the previous session.",
    apps: ["gainer"],
  },
  {
    id: "gainer-session-insights",
    date: "2026-06-22",
    kind: "improved",
    title: "More from each session",
    description:
      "Each day shows its volume and best sets, each exercise shows your last set, and you can hide the built-in exercises you don't use.",
    apps: ["gainer"],
  },
  {
    id: "gainer-launch",
    date: "2026-06-21",
    kind: "new",
    title: "Gainer is live",
    description:
      "Log your workouts, from sets and reps to cardio and bodyweight exercises, and watch your strength grow in charts.",
    apps: ["gainer"],
  },
];
