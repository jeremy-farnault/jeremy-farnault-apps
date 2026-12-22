"use server";

import { POOL_COOKIE } from "@/lib/pool-cookie";
import { currentVoterId } from "@/lib/voter-id";
import { type Matchup, voterService } from "@/service";
import { VoterError } from "@/service/errors";
import { POOLS } from "@/service/pools";
import { cookies } from "next/headers";

const ONE_YEAR = 60 * 60 * 24 * 365;

/** Votes for one side of a matchup and returns the next one. */
export async function voteAction(
  matchup: Matchup,
  pick: "left" | "right"
): Promise<Matchup | null> {
  const voterId = await currentVoterId();
  const service = voterService();
  if (voterId) {
    const [winner, loser] =
      pick === "left" ? [matchup.left, matchup.right] : [matchup.right, matchup.left];
    try {
      await service.castVote({
        voterId,
        poolSlug: matchup.poolSlug,
        winner: { personId: winner.personId, photoId: winner.photo.id },
        loser: { personId: loser.personId, photoId: loser.photo.id },
      });
    } catch (error) {
      // A stale matchup (a photo removed meanwhile) just moves on to a fresh one.
      if (!(error instanceof VoterError)) throw error;
    }
  }
  return service.nextMatchup(matchup.poolSlug);
}

/** Remembers the pool this device votes in. */
export async function choosePoolAction(slug: string) {
  if (!POOLS.some((p) => p.slug === slug)) return;
  (await cookies()).set(POOL_COOKIE, slug, { path: "/", maxAge: ONE_YEAR, sameSite: "lax" });
}
