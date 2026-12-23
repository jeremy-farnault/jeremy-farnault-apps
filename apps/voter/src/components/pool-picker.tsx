"use client";

import { choosePoolAction } from "@/app/actions";
import { useRouter } from "next/navigation";

/** Female, Male or Mixed. The choice is remembered on this device. */
export function PoolPicker({
  pools,
  current,
}: {
  pools: { slug: string; name: string }[];
  current: string;
}) {
  const router = useRouter();

  const choose = async (slug: string) => {
    await choosePoolAction(slug);
    router.refresh();
  };

  return (
    <div role="tablist" className="flex gap-1 rounded-card bg-(--surface-200) p-1">
      {pools.map((pool) => (
        <button
          key={pool.slug}
          type="button"
          role="tab"
          aria-selected={pool.slug === current}
          onClick={() => choose(pool.slug)}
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
