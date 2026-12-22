import Link from "next/link";

/** Pool tabs as links, so a leaderboard's pool is in its URL and can be shared. */
export function PoolLinks({
  pools,
  current,
  hrefFor,
}: {
  pools: { slug: string; name: string }[];
  current: string;
  hrefFor: (slug: string) => string;
}) {
  return (
    <div className="flex gap-1 rounded-card bg-(--surface-200) p-1">
      {pools.map((pool) => (
        <Link
          key={pool.slug}
          href={hrefFor(pool.slug)}
          aria-current={pool.slug === current ? "page" : undefined}
          className={`rounded-control px-4 py-1.5 text-sm font-medium transition-colors ${
            pool.slug === current
              ? "bg-(--primary) text-(--primary-foreground)"
              : "text-(--text-subtle) hover:text-(--text)"
          }`}
        >
          {pool.name}
        </Link>
      ))}
    </div>
  );
}
