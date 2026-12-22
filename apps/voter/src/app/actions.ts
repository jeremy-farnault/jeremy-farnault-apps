"use server";

import { currentVoter } from "@/lib/voter";
import { type Matchup, voterService } from "@/service";
import { VoterError } from "@/service/errors";
import { POOLS } from "@/service/pools";

export type VoteResult = { matchup: Matchup | null; error?: string };

/** Votes for one side of a matchup, or skips it, and returns the next one. */
export async function voteAction(
  matchup: Matchup,
  pick: "left" | "right" | "skip"
): Promise<VoteResult> {
  const voter = await currentVoter();
  if (!voter) return { matchup: null };
  const service = voterService();
  const { left, right, poolSlug } = matchup;
  try {
    if (pick === "skip") {
      await service.skipMatchup({
        ...voter,
        poolSlug,
        left: { personId: left.personId, photoId: left.photo.id },
        right: { personId: right.personId, photoId: right.photo.id },
      });
    } else {
      const [winner, loser] = pick === "left" ? [left, right] : [right, left];
      await service.castVote({
        ...voter,
        poolSlug,
        winner: { personId: winner.personId, photoId: winner.photo.id },
        loser: { personId: loser.personId, photoId: loser.photo.id },
      });
    }
  } catch (error) {
    if (!(error instanceof VoterError)) throw error;
    // Too fast: keep the same matchup. A stale one (a photo removed meanwhile) moves on.
    if (error.code === "rate_limited") return { matchup, error: error.message };
  }
  const { livingOnly } = await service.getPreferences(voter.voterId);
  return { matchup: await service.nextMatchup(poolSlug, voter.voterId, { livingOnly }) };
}

/** Remembers the pool this voter votes in. */
export async function choosePoolAction(slug: string) {
  const voter = await currentVoter();
  if (!voter || !POOLS.some((p) => p.slug === slug)) return;
  await voterService().setPreferences(voter.voterId, { poolSlug: slug });
}

/** Remembers whether this voter only votes on living people. */
export async function setLivingOnlyAction(livingOnly: boolean) {
  const voter = await currentVoter();
  if (!voter) return;
  await voterService().setPreferences(voter.voterId, { livingOnly });
}
