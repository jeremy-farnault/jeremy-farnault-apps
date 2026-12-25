"use client";

/** Female, Male, Mixed and any pool made from a rule. The screen remembers the choice. */
export function PoolPicker({
  pools,
  current,
  onChoose,
}: {
  pools: { slug: string; name: string }[];
  current: string;
  onChoose: (slug: string) => void;
}) {
  return (
    <div role="tablist" className="flex gap-1 rounded-card bg-(--surface-200) p-1">
      {pools.map((pool) => (
        <button
          key={pool.slug}
          type="button"
          role="tab"
          aria-selected={pool.slug === current}
          onClick={() => onChoose(pool.slug)}
          className={`rounded-control px-4 py-1.5 text-sm font-medium transition-colors ${
            pool.slug === current
              ? "bg-(--primary) text-(--primary-foreground)"
              : "text-(--text-subtle) hover:text-(--text)"
          }`}
        >
          {pool.name}
        </button>
      ))}
    </div>
  );
}
