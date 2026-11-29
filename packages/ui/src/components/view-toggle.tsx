"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { cn } from "../lib/utils";

interface ViewToggleProps<V extends string> {
  // The tabs, in order. Each value is also its label (shown capitalised).
  views: readonly V[];
  view: V;
  // The search param that holds the view. Other params are kept when it changes.
  param?: string;
}

// The in-page tab row that switches an app between its views and keeps the choice in the URL.
export function ViewToggle<V extends string>({ views, view, param = "view" }: ViewToggleProps<V>) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function setView(v: V) {
    const params = new URLSearchParams(searchParams.toString());
    params.set(param, v);
    router.replace(`${pathname}?${params.toString()}`);
  }

  return (
    // When the tabs don't fit a phone, the row scrolls sideways and the tabs narrow.
    <div className="flex max-w-full gap-1 overflow-x-auto rounded-[12px] p-1 bg-(--surface-150) self-start">
      {views.map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={view === v}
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
