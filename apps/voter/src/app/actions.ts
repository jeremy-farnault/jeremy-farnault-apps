"use server";

import { LIVING_COOKIE } from "@/lib/living-cookie";
import { POOL_COOKIE } from "@/lib/pool-cookie";
import { currentVoterId } from "@/lib/voter-id";
import { type Matchup, voterService } from "@/service";
import { VoterError } from "@/service/errors";
import { POOLS } from "@/service/pools";
import { cookies } from "next/headers";

const ONE_YEAR = 60 * 60 * 24 * 365;

/** Votes for one side of a matchup, or skips it, and returns the next one. */
export async function voteAction(
  matchup: Matchup,
  pick: "left" | "right" | "skip"
): Promise<Matchup | null> {
  const voterId = await currentVoterId();
  if (!voterId) return null;
  const service = voterService();
  const { left, right, poolSlug } = matchup;
  try {
    if (pick === "skip") {
      await service.skipMatchup({
        voterId,
        poolSlug,
        left: { personId: left.personId, photoId: left.photo.id },
        right: { personId: right.personId, photoId: right.photo.id },
      });
    } else {
      const [winner, loser] = pick === "left" ? [left, right] : [right, left];
      await service.castVote({
        voterId,
        poolSlug,
        winner: { personId: winner.personId, photoId: winner.photo.id },
        loser: { personId: loser.personId, photoId: loser.photo.id },
      });
    }
  } catch (error) {
    // A stale matchup (a photo removed meanwhile) just moves on to a fresh one.
    if (!(error instanceof VoterError)) throw error;
  }
  const livingOnly = (await cookies()).get(LIVING_COOKIE)?.value === "1";
  return service.nextMatchup(poolSlug, voterId, { livingOnly });
}

/** Remembers the pool this device votes in. */
export async function choosePoolAction(slug: string) {
  if (!POOLS.some((p) => p.slug === slug)) return;
  (await cookies()).set(POOL_COOKIE, slug, { path: "/", maxAge: ONE_YEAR, sameSite: "lax" });
}

/** Remembers whether this device only votes on living people. */
export async function setLivingOnlyAction(livingOnly: boolean) {
  const jar = await cookies();
  if (livingOnly) jar.set(LIVING_COOKIE, "1", { path: "/", maxAge: ONE_YEAR, sameSite: "lax" });
  else jar.delete(LIVING_COOKIE);
}
