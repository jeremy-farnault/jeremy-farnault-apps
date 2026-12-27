import type { PoolStanding } from "@/service";

/** A person's best spot across their pools, like "#4 in Female", or null before any. */
export function bestRank(standings: PoolStanding[]): string | null {
  const best = standings
    .filter((s) => s.position !== null)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))[0];
  return best ? `#${best.position} in ${best.poolName}` : null;
}
