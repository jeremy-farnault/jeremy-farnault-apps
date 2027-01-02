import { isJobGroup, jobGroupLabel } from "@/lib/job-groups";
import { threeCard } from "@/lib/og-card";
import { voterService } from "@/service";
import { DEFAULT_POOL } from "@/service/pools";

/** A leaderboard's link preview: its podium, for the same pool and filters as the page. */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const service = voterService();
  const pools = await service.listPools();
  const asked = query.get("pool");
  const pool = pools.find((p) => p.slug === asked) ?? pools.find((p) => p.slug === DEFAULT_POOL);
  if (!pool) return new Response("Not found", { status: 404 });
  const country = query.get("country");
  const occupation = query.get("occupation");
  const askedJob = query.get("job") ?? "";
  const job = isJobGroup(askedJob) ? askedJob : null;
  const rows = await service.leaderboard(pool.slug, {
    ...(country && { country }),
    ...(job && { job }),
    ...(occupation && !job && { occupation }),
    ...(query.get("era") === "living" && { living: true }),
  });
  const scope = [job ? jobGroupLabel(job).toLowerCase() : occupation, country && `in ${country}`]
    .filter(Boolean)
    .join(" ");
  return threeCard({
    title: "Most beautiful people",
    subtitle: `${pool.name}${scope ? ` · ${scope}` : ""} · ranked by everyone's votes`,
    people: rows.map((r) => ({ name: r.name, photoUrl: r.photo?.url ?? null })),
  });
}
