import { LivingOnlyToggle } from "@/components/living-only-toggle";
import { MatchupView } from "@/components/matchup-view";
import { NavTabs } from "@/components/nav-tabs";
import { PoolPicker } from "@/components/pool-picker";
import { LIVING_COOKIE } from "@/lib/living-cookie";
import { POOL_COOKIE } from "@/lib/pool-cookie";
import { currentVoterId } from "@/lib/voter-id";
import { voterService } from "@/service";
import { DEFAULT_POOL } from "@/service/pools";
import { cookies } from "next/headers";

// A fresh random matchup on every visit.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const service = voterService();
  const pools = await service.listPools();
  const jar = await cookies();
  const remembered = jar.get(POOL_COOKIE)?.value;
  const livingOnly = jar.get(LIVING_COOKIE)?.value === "1";
  const current = pools.some((p) => p.slug === remembered)
    ? (remembered ?? DEFAULT_POOL)
    : DEFAULT_POOL;
  // The middleware gives every device an id before this renders.
  const voterId = (await currentVoterId()) ?? "";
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
        <MatchupView key={`${current}-${livingOnly}`} initial={matchup} />
      ) : (
        <p className="py-16 text-center text-(--text-subtle)">
          Nothing left to vote on here. Check back soon.
        </p>
      )}
    </main>
  );
}
