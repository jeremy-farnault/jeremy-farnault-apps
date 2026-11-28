"use client";

import { cn } from "@jf/ui";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export type FinancerView = "spending" | "assets" | "income" | "overview" | "insights";

interface ViewToggleProps {
  view: FinancerView;
}

export function ViewToggle({ view }: ViewToggleProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function setView(v: FinancerView) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("view", v);
    router.replace(`${pathname}?${params.toString()}`);
  }

  return (
    // Five tabs don't fit a phone: the row scrolls sideways there, and the tabs narrow.
    <div className="flex max-w-full gap-1 overflow-x-auto rounded-[12px] p-1 bg-(--surface-150) self-start">
      {(["spending", "assets", "income", "overview", "insights"] as const).map((v) => (
        <button
          key={v}
          type="button"
          onClick={() => setView(v)}
          className={cn(
            "h-9 shrink-0 px-3 sm:px-4 rounded-[10px] text-sm font-medium capitalize transition-colors",
            view === v
              ? "bg-(--primary) text-(--text-on-strong-hue)"
              : "text-(--text-secondary) hover:bg-(--surface-200)"
          )}
        >
          {v}
        </button>
      ))}
    </div>
  );
}
