"use client";

import { INSIGHTS_RANGES, type InsightsRange } from "@/lib/insights";
import { cn } from "@jf/ui";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

const LABELS: Record<InsightsRange, string> = {
  "12m": "12 months",
  ytd: "This year",
  all: "All time",
};

/** The Insights tab's range, kept in the URL (`?range=`) so a refresh or a link keeps it. */
export function RangePicker({ range }: { range: InsightsRange }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function setRange(v: InsightsRange) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("range", v);
    router.replace(`${pathname}?${params.toString()}`);
  }

  return (
    <div className="flex gap-1 rounded-[12px] p-1 bg-(--surface-150) self-start">
      {INSIGHTS_RANGES.map((v) => (
        <button
          key={v}
          type="button"
          onClick={() => setRange(v)}
          className={cn(
            "h-9 px-4 rounded-[10px] text-sm font-medium transition-colors",
            range === v
              ? "bg-(--primary) text-(--text-on-strong-hue)"
              : "text-(--text-secondary) hover:bg-(--surface-200)"
          )}
        >
          {LABELS[v]}
        </button>
      ))}
    </div>
  );
}
