"use server";

import { currentVoter } from "@/lib/voter";
import { type Matchup, type ReportReason, voterService } from "@/service";
import { VoterError } from "@/service/errors";

export type VoteResult = { matchup: Matchup | null; error?: string };

/**
 * Votes for one side of a matchup, or skips it, and returns the next one. `clientId` is made
 * by the browser for each swipe, so a request sent twice counts once.
 */
export async function voteAction(
  matchup: Matchup,
  pick: "left" | "right" | "skip",
  clientId: string
): Promise<VoteResult> {
  if (!/^[0-9a-f-]{36}$/i.test(clientId)) return { matchup };
  const voter = await currentVoter();
  if (!voter) return { matchup: null };
  const service = voterService();
  const { left, right, poolSlug } = matchup;
  try {
    if (pick === "skip") {
      await service.skipMatchup({
        ...voter,
        poolSlug,
        clientId,
        left: { personId: left.personId, photoId: left.photo.id },
        right: { personId: right.personId, photoId: right.photo.id },
      });
    } else {
      const [winner, loser] = pick === "left" ? [left, right] : [right, left];
      await service.castVote({
        ...voter,
        poolSlug,
        clientId,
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
  if (!voter) return;
  const pools = await voterService().listPools();
  if (!pools.some((p) => p.slug === slug)) return;
  await voterService().setPreferences(voter.voterId, { poolSlug: slug });
}

/** Remembers whether this voter only votes on living people. */
export async function setLivingOnlyAction(livingOnly: boolean) {
  const voter = await currentVoter();
  if (!voter) return;
  await voterService().setPreferences(voter.voterId, { livingOnly });
}

const VOTER_REASONS: ReportReason[] = ["inappropriate", "wrong_person", "copyright"];

/** Reports a photo from a matchup, then moves on: the reporter won't see that photo again. */
export async function reportPhotoAction(
  matchup: Matchup,
  photoId: string,
  reason: ReportReason
): Promise<VoteResult> {
  const voter = await currentVoter();
  if (!voter || !VOTER_REASONS.includes(reason)) return { matchup };
  const service = voterService();
  await service.reportPhoto(voter.voterId, photoId, reason);
  const { livingOnly } = await service.getPreferences(voter.voterId);
  return {
    matchup: await service.nextMatchup(matchup.poolSlug, voter.voterId, { livingOnly }),
  };
}
