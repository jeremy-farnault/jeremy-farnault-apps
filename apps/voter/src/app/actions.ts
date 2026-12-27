"use server";

import { currentVoter } from "@/lib/voter";
import { type Matchup, type ReportReason, voterService } from "@/service";
import { VoterError } from "@/service/errors";

export type RecordResult = { ok: true } | { ok: false; rateLimited: true };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Records a vote for one side of a matchup, or a skip. The browser has already moved on, so
 * this only answers whether it counted; `clientId` (made per swipe) makes a resend count
 * once. A stale matchup (a photo removed meanwhile) is dropped quietly.
 */
export async function recordAction(
  matchup: Matchup,
  pick: "left" | "right" | "skip",
  clientId: string
): Promise<RecordResult> {
  if (!UUID.test(clientId)) return { ok: true };
  const voter = await currentVoter();
  if (!voter) return { ok: true };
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
    if (error.code === "rate_limited") return { ok: false, rateLimited: true };
  }
  return { ok: true };
}

/** The most pairs the browser may ask to leave out: the ones it holds and just sent. */
const MAX_EXCLUDED = 100;

/** More matchups for the browser's queue, leaving out the pairs it holds or just sent. */
export async function moreMatchupsAction(
  poolSlug: string,
  livingOnly: boolean,
  exclude: [string, string][],
  count: number
): Promise<Matchup[]> {
  const voter = await currentVoter();
  if (!voter) return [];
  const pairs = exclude
    .slice(-MAX_EXCLUDED)
    .filter((p): p is [string, string] => Array.isArray(p) && p.every((id) => UUID.test(id)));
  try {
    return await voterService().nextMatchups(poolSlug, voter.voterId, {
      livingOnly,
      exclude: pairs,
      count: Math.min(Math.max(count, 1), 5),
    });
  } catch (error) {
    if (error instanceof VoterError) return [];
    throw error;
  }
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

/** Reports a photo from a matchup. The browser drops the matchups showing it. */
export async function reportPhotoAction(photoId: string, reason: ReportReason) {
  const voter = await currentVoter();
  if (!voter || !VOTER_REASONS.includes(reason) || !UUID.test(photoId)) return;
  await voterService().reportPhoto(voter.voterId, photoId, reason);
}

/** The voter's own top 10 in a pool, for the vote screen once the pool runs out. */
export async function yourTopAction(poolSlug: string) {
  const voter = await currentVoter();
  if (!voter) return null;
  try {
    return await voterService().yourTop(voter.voterId, poolSlug);
  } catch (error) {
    if (error instanceof VoterError) return null;
    throw error;
  }
}

/** Saves the voter's top 10 in a pool for sharing; returns the link's path, or null. */
export async function shareTopAction(poolSlug: string): Promise<string | null> {
  const voter = await currentVoter();
  if (!voter) return null;
  try {
    const id = await voterService().shareTop(voter.voterId, poolSlug);
    return id ? `/top/${id}` : null;
  } catch (error) {
    if (error instanceof VoterError) return null;
    throw error;
  }
}
