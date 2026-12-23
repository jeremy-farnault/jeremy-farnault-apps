/**
 * Marketing content for the Indexer landing page.
 *
 * Descriptions are first-draft copy — edit freely.
 *
 * Screenshots are NOT listed here: image files (png/jpg/webp) in
 *   apps/indexer/public/screenshots/<appId>/
 * are picked up automatically, sorted by filename (01-home.png, 02-detail.png…).
 * They're captured from the demo user rather than taken by hand:
 *   pnpm seed:demo <appId> && pnpm screenshots <appId>
 * which replaces the app's folder (see packages/demo).
 */

import type { AppGate } from "@jf/ui/config/apps";

export interface ShowcaseApp {
  id: string;
  name: string;
  href: string;
  /** CSS custom property name from @jf/ui, e.g. "--green-400". */
  accentColor: string;
  description: string;
  /** Public paths, resolved from the filesystem at request time. */
  screenshots: string[];
  /** Set when the app opens only to approved users: its tile shows a lock below that role. */
  gate?: AppGate;
}

/** Apps intentionally hidden from the landing grid. */
export const EXCLUDED_APP_IDS = new Set<string>([]);

export const descriptions: Record<string, string> = {
  aider:
    "AI assistant, running at home on a Raspberry Pi, so it's slow, but nothing ever leaves the house. Chat with a local model, or ask it questions about your data across the other apps.",
  classer:
    "Rank anything. Build ordered rankings for the things you care about (films, restaurants, games...) and revisit them as your taste changes.",
  doser:
    "Track medications and symptoms. Log your doses, note how you feel over time, and see the patterns between the two.",
  exposer:
    "A photo portfolio that you can share publicly. Publish chronological collections of your visual work as a showcase.",
  financer:
    "Track your finances. Follow assets, income and spending, with charts that show where it all goes and how it evolves over time.",
  gainer:
    "Log your workouts. Record sets and reps, cardio sessions or bodyweight exercises, and visualize how your strength evolves over time.",
  journaler:
    "Log the media you consume, describe and rank it. Movies, TV shows, books, games or manga: keep track of everything you've been through.",
  noter:
    "Organize your thoughts into folders, format them the way you need, pin the important ones and set reminders for key dates.",
  organiser:
    "Organise your todos on a personal kanban board. Drag cards between columns, tag them, set deadlines, and colour-code what matters. Everything you're working on at a glance.",
  placer:
    "Save the places that matter. Pin spots on the map and keep lists of where you've been and where you want to go.",
  routiner:
    "Build routines that fit you: done or not, amount of time achieved, or time-based. Set up your daily checklist and keep your streaks strong.",
  scanner:
    "Keep an eye on the things you want to buy. Paste a product link from a shop, the PlayStation Store or Steam, in any region, and see where each item is cheapest right now, converted to your own currency. Sales show when they end, and the lowest price you've seen tells you whether the deal is actually any good.",
  tracer:
    "Early build. An idle conquest game on a real map of Tokyo, in real time: travel by foot or train, train your character, and fight for control of the city one zone at a time. Every trip takes as long as it would in life, so it plays in the background while you get on with your day.",
  unifier:
    "Keep your people close. Sort the ones who matter into arcs (family, friends, work...) and log a contact in a tap. The orbit puts you at the centre and everyone else at the distance they've drifted, so the person you haven't spoken to in months is impossible to miss.",
  voter:
    "Rank famous faces with everyone else. Two people at a time, swipe for the one you find better looking: every vote moves live leaderboards for women, men or everyone, which you can filter by country, occupation or living only. No sign-up needed to start voting.",
};
