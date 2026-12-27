import { Intro } from "@/components/intro";
import { NavTabs } from "@/components/nav-tabs";
import { VoteScreen } from "@/components/vote-screen";
import { currentVoter } from "@/lib/voter";
import { voterService } from "@/service";
import { DEFAULT_POOL } from "@/service/pools";

// A fresh queue on every visit.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const service = voterService();
  // The middleware gives every device an id before this renders.
  const voter = await currentVoter();
  const voterId = voter?.voterId ?? "";
  const [preferences, votes] = await Promise.all([
    service.getPreferences(voterId),
    service.voteCount(voterId),
  ]);
  const { livingOnly } = preferences;
  // Every pool comes with its queue, so switching pools doesn't wait on the server.
  const pools = await service.matchupsForPools(voterId, { livingOnly, count: 3 });
  const current = pools.some((p) => p.slug === preferences.poolSlug)
    ? (preferences.poolSlug ?? DEFAULT_POOL)
    : DEFAULT_POOL;

  return (
    <main className="flex w-full max-w-xl flex-1 flex-col items-center gap-5 px-4 py-6">
      <NavTabs />
      <VoteScreen
        pools={pools}
        initialPool={current}
        initialLivingOnly={livingOnly}
        initialVotes={votes}
        signedIn={voter?.anonymous === false}
      />
      <Intro hasVoted={votes > 0} />
    </main>
  );
}
