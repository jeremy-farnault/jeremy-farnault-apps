import { LeaderboardList } from "@/components/leaderboard-list";
import { NavTabs } from "@/components/nav-tabs";
import { PoolLinks } from "@/components/pool-links";
import { voterService } from "@/service";
import { DEFAULT_POOL } from "@/service/pools";

export const dynamic = "force-dynamic";

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ pool?: string }>;
}) {
  const { pool } = await searchParams;
  const service = voterService();
  const pools = await service.listPools();
  const current = pools.some((p) => p.slug === pool) ? (pool ?? DEFAULT_POOL) : DEFAULT_POOL;
  const rows = await service.leaderboard(current);

  return (
    <main className="flex w-full max-w-xl flex-1 flex-col items-center gap-4 px-4 py-6">
      <NavTabs />
      <PoolLinks pools={pools} current={current} hrefFor={(slug) => `/leaderboard?pool=${slug}`} />
      <LeaderboardList rows={rows} />
    </main>
  );
}
