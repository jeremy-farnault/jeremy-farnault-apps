import { SETTINGS } from "./settings";

export interface Candidate {
  personId: string;
  rating: number;
  deviation: number;
}

/** A pair's key, the same whichever order the two come in. */
export function pairKey(a: string, b: string): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

/** Picks one item, each weighted by `weight`. */
export function weightedPick<T>(
  items: T[],
  weight: (item: T) => number,
  random: () => number
): T | null {
  const total = items.reduce((sum, item) => sum + weight(item), 0);
  let target = random() * total;
  for (const item of items) {
    target -= weight(item);
    if (target <= 0) return item;
  }
  return items.at(-1) ?? null;
}

/**
 * The next pair to show. The first person favours high rating deviation (the under-voted);
 * the opponent is usually close in rating, sometimes anyone. Pairs in `seen` are never
 * offered. Null when every pair has been seen.
 */
export function pickPair<T extends Candidate>(
  candidates: T[],
  seen: Set<string>,
  random: () => number
): [T, T] | null {
  const remaining = [...candidates];
  while (remaining.length > 1) {
    const first = weightedPick(remaining, (c) => c.deviation ** 2, random);
    if (!first) return null;
    const opponents = candidates.filter(
      (c) => c.personId !== first.personId && !seen.has(pairKey(first.personId, c.personId))
    );
    if (opponents.length > 0) {
      const { randomShare, nearestOpponents } = SETTINGS.matchmaking;
      const pool =
        random() < randomShare
          ? opponents
          : [...opponents]
              .sort((a, b) => Math.abs(a.rating - first.rating) - Math.abs(b.rating - first.rating))
              .slice(0, nearestOpponents);
      const opponent = pool[Math.floor(random() * pool.length)] ?? opponents[0];
      if (opponent) return [first, opponent];
    }
    // Everyone this person could face has been seen: try someone else first.
    remaining.splice(remaining.indexOf(first), 1);
  }
  return null;
}

/**
 * A photo's chance of being shown: its win rate, smoothed so a new photo starts at even odds
 * and keeps getting shown until its record says otherwise.
 */
export function photoWeight(photo: { wins: number; appearances: number }): number {
  return (photo.wins + 1) / (photo.appearances + 2);
}
