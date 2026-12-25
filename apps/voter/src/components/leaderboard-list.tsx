import { Photo } from "@/components/photo";
import type { LeaderboardRow } from "@/service";
import Link from "next/link";
import { TrendBadge } from "./trend-badge";

export function LeaderboardList({ rows }: { rows: LeaderboardRow[] }) {
  if (rows.length === 0) {
    return (
      <p className="py-16 text-center text-(--text-subtle)">Nobody has a vote here yet. Go vote!</p>
    );
  }
  return (
    <ol className="flex w-full flex-col gap-2">
      {rows.map((row) => (
        <li key={row.personId}>
          <Link
            href={`/people/${row.personId}`}
            className="flex items-center gap-3 rounded-card bg-(--surface-200) px-3 py-2"
          >
            <span className="w-8 text-right font-semibold tabular-nums">{row.position}</span>
            {row.photo ? (
              <Photo
                width={250}
                src={row.photo.url}
                alt=""
                className="h-12 w-12 shrink-0 rounded-control object-cover"
                loading="lazy"
              />
            ) : (
              <div className="h-12 w-12 shrink-0 rounded-control bg-(--surface-sunken)" />
            )}
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-medium">{row.name}</span>
              {row.provisional && (
                <span className="text-xs text-(--text-subtle)">Few votes · {row.voteCount}</span>
              )}
            </span>
            <TrendBadge trend={row.trend} />
          </Link>
        </li>
      ))}
    </ol>
  );
}
