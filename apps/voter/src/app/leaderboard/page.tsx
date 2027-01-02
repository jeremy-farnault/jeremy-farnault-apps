import { JobChips } from "@/components/job-chips";
import { LeaderboardFilters } from "@/components/leaderboard-filters";
import { LeaderboardList } from "@/components/leaderboard-list";
import { NavTabs } from "@/components/nav-tabs";
import { Podium } from "@/components/podium";
import { PoolLinks } from "@/components/pool-links";
import { type JobGroup, isJobGroup, jobGroupLabel } from "@/lib/job-groups";
import { voterService } from "@/service";
import { DEFAULT_POOL } from "@/service/pools";
import type { Metadata } from "next";

/** The job group in a link, or null for an unknown one. */
const jobParam = (value: string | undefined): JobGroup | null =>
  value && isJobGroup(value) ? value : null;

export const dynamic = "force-dynamic";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{
    pool?: string;
    country?: string;
    job?: string;
    occupation?: string;
    era?: string;
  }>;
}): Promise<Metadata> {
  const { pool, country, occupation, era } = await searchParams;
  const job = jobParam((await searchParams).job);
  const pools = await voterService().listPools();
  const poolName = pools.find((p) => p.slug === pool)?.name ?? "Mixed";
  const scope = [
    era === "living" ? "living" : null,
    job ? jobGroupLabel(job).toLowerCase() : occupation,
    country ? `in ${country}` : null,
  ]
    .filter(Boolean)
    .join(" ");
  const title = `Most beautiful people${scope ? `, ${scope}` : ""} · ${poolName}`;
  const query = new URLSearchParams({
    ...(pool && { pool }),
    ...(country && { country }),
    ...(job && { job }),
    ...(occupation && { occupation }),
    ...(era && { era }),
  }).toString();
  const image = { url: `/api/og/leaderboard${query ? `?${query}` : ""}`, width: 1200, height: 630 };
  return {
    title,
    openGraph: { title, description: "Ranked by everyone's votes on Voter", images: [image] },
    twitter: { card: "summary_large_image", images: [image.url] },
  };
}

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{
    pool?: string;
    country?: string;
    job?: string;
    occupation?: string;
    era?: string;
  }>;
}) {
  const { pool, country, occupation, era } = await searchParams;
  const job = jobParam((await searchParams).job);
  const service = voterService();
  const pools = await service.listPools();
  const current = pools.some((p) => p.slug === pool) ? (pool ?? DEFAULT_POOL) : DEFAULT_POOL;
  const [rows, options, trendsReady] = await Promise.all([
    service.leaderboard(current, {
      ...(country && { country }),
      ...(job && { job }),
      ...(occupation && { occupation }),
      ...(era === "living" && { living: true }),
    }),
    service.filterOptions(current),
    service.trendsReady(current),
  ]);

  // Switching pool or job keeps the other filters.
  const hrefWith = (slug: string, jobGroup: JobGroup | null) => {
    const params = new URLSearchParams({
      pool: slug,
      ...(country && { country }),
      ...(jobGroup && { job: jobGroup }),
      ...(occupation && !jobGroup && { occupation }),
      ...(era && { era }),
    });
    return `/leaderboard?${params.toString()}`;
  };
  const hrefFor = (slug: string) => hrefWith(slug, job);

  return (
    <main className="flex w-full max-w-xl flex-1 flex-col items-center gap-5 px-4 py-6">
      <NavTabs />
      <PoolLinks pools={pools} current={current} hrefFor={hrefFor} />
      <JobChips jobs={options.jobs} current={job} hrefFor={(j) => hrefWith(current, j)} />
      <LeaderboardFilters countries={options.countries} />
      {rows.length === 0 ? (
        <p className="py-16 text-center text-(--text-subtle)">
          Nobody has a vote here yet. Go vote!
        </p>
      ) : (
        <>
          <Podium rows={rows} />
          <LeaderboardList rows={rows.slice(3)} trendsReady={trendsReady} />
        </>
      )}
    </main>
  );
}
