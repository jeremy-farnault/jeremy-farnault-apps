import { LivingOnlyToggle } from "@/components/living-only-toggle";
import { MatchupView } from "@/components/matchup-view";
import { NavTabs } from "@/components/nav-tabs";
import { PoolPicker } from "@/components/pool-picker";
import { currentVoter } from "@/lib/voter";
import { voterService } from "@/service";
import { DEFAULT_POOL } from "@/service/pools";

// A fresh matchup on every visit.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const service = voterService();
  // The middleware gives every device an id before this renders.
  const voter = await currentVoter();
  const voterId = voter?.voterId ?? "";
  const [pools, preferences, votes] = await Promise.all([
    service.listPools(),
    service.getPreferences(voterId),
    service.voteCount(voterId),
  ]);
  const current = pools.some((p) => p.slug === preferences.poolSlug)
    ? (preferences.poolSlug ?? DEFAULT_POOL)
    : DEFAULT_POOL;
  const { livingOnly } = preferences;
  const matchup = await service.nextMatchup(current, voterId, { livingOnly });

  return (
    <main className="flex w-full max-w-xl flex-1 flex-col items-center gap-4 px-4 py-6">
      <NavTabs />
      <PoolPicker pools={pools} current={current} />
      <LivingOnlyToggle checked={livingOnly} />
      <p className="text-center text-sm text-(--text-subtle)">
        Who's better looking? Swipe or tap to vote.
      </p>
      {matchup ? (
        // Keyed by pool and filter, so switching starts from the server's fresh matchup.
        <MatchupView key={`${current}-${livingOnly}`} initial={matchup} initialVotes={votes} />
      ) : (
        <p className="py-16 text-center text-(--text-subtle)">
          Nothing left to vote on here. Check back soon.
        </p>
      )}
    </main>
  );
}
