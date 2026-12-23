"use client";

import { Select, SelectItem, Switch } from "@jf/ui";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

const ALL = "all";

/** Country, occupation and living-only, kept in the URL so a filtered board can be shared. */
export function LeaderboardFilters({
  countries,
  occupations,
}: {
  countries: string[];
  occupations: string[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value === null || value === ALL) next.delete(key);
    else next.set(key, value);
    router.push(`${pathname}?${next.toString()}`);
  };

  return (
    <div className="flex w-full flex-wrap items-center gap-2">
      <Select
        value={params.get("country") ?? ALL}
        onValueChange={(v) => set("country", v)}
        className="min-w-36 flex-1"
      >
        <SelectItem value={ALL}>All countries</SelectItem>
        {countries.map((c) => (
          <SelectItem key={c} value={c}>
            {c}
          </SelectItem>
        ))}
      </Select>
      <Select
        value={params.get("occupation") ?? ALL}
        onValueChange={(v) => set("occupation", v)}
        className="min-w-36 flex-1"
      >
        <SelectItem value={ALL}>All occupations</SelectItem>
        {occupations.map((o) => (
          <SelectItem key={o} value={o}>
            {o.charAt(0).toUpperCase() + o.slice(1)}
          </SelectItem>
        ))}
      </Select>
      <Switch
        label="Living only"
        checked={params.get("era") === "living"}
        onCheckedChange={(checked) => set("era", checked ? "living" : null)}
      />
    </div>
  );
}
