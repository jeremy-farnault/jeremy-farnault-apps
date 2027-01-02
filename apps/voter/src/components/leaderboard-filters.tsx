"use client";

import { Switch } from "@jf/ui";
import { FunnelSimpleIcon } from "@phosphor-icons/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { BottomSheet } from "./bottom-sheet";

const ALL = "";

/**
 * Country and living-only behind one 'Filter' button showing how many are on (job groups are
 * chips on the page). An old link's raw occupation still counts, so Clear removes it.
 * Kept in the URL, so a filtered board can still be shared. Native selects, since the shared
 * Select opens in a portal that would sit behind the sheet (and phones show their own picker).
 */
export function LeaderboardFilters({ countries }: { countries: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const country = params.get("country") ?? ALL;
  const occupation = params.get("occupation") ?? ALL;
  const living = params.get("era") === "living";
  const active = [country, occupation].filter(Boolean).length + (living ? 1 : 0);

  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (!value) next.delete(key);
    else next.set(key, value);
    router.push(`${pathname}?${next.toString()}`);
  };

  const select =
    "w-full appearance-none rounded-control voter-well px-4 py-3 font-medium text-(--text)";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="flex items-center gap-1.5 rounded-full voter-card px-4 py-1.5 text-sm font-medium"
      >
        <FunnelSimpleIcon size={14} weight="bold" />
        Filter
        {active > 0 && (
          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-(--primary) px-1 text-xs font-semibold text-(--primary-foreground)">
            {active}
          </span>
        )}
      </button>
      <BottomSheet open={open} onClose={() => setOpen(false)} title="Filter the ranking">
        {countries.length > 0 && (
          <label className="flex flex-col gap-1.5 text-sm text-(--text-muted)">
            Country
            <select
              value={country}
              onChange={(e) => set("country", e.target.value)}
              className={select}
            >
              <option value={ALL}>All countries</option>
              {countries.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        )}
        <Switch
          label="Living only"
          checked={living}
          onCheckedChange={(checked) => set("era", checked ? "living" : null)}
        />
        {active > 0 && (
          <button
            type="button"
            onClick={() => {
              // The pool and job group stay: they're chosen on the page, not here.
              const next = new URLSearchParams();
              for (const key of ["pool", "job"]) {
                const value = params.get(key);
                if (value) next.set(key, value);
              }
              router.push(next.size > 0 ? `${pathname}?${next.toString()}` : pathname);
            }}
            className="self-start text-sm font-medium text-(--primary) hover:underline"
          >
            Clear filters
          </button>
        )}
      </BottomSheet>
    </>
  );
}
