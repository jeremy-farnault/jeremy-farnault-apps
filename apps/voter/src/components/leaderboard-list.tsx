import { Photo } from "@/components/photo";
import type { LeaderboardRow } from "@/service";
import Link from "next/link";
import { TrendBadge } from "./trend-badge";

/**
 * A board's rows as a list. `trendsReady` hides trend marks until the pool has a week of
 * history, so a young board doesn't show 'New' on every row.
 */
export function LeaderboardList({
  rows,
  trendsReady,
}: {
  rows: LeaderboardRow[];
  trendsReady: boolean;
}) {
  if (rows.length === 0) return null;
  return (
    <ol className="flex w-full flex-col gap-2">
      {rows.map((row) => (
        <li key={row.personId}>
          <Link
            href={`/people/${row.personId}`}
            className="flex items-center gap-3 rounded-card voter-card card-hover-lift px-3 py-2.5"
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
              <div className="h-12 w-12 shrink-0 rounded-control voter-well" />
            )}
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-medium">{row.name}</span>
            </span>
            {row.provisional && (
              <span
                title={`Few votes so far (${row.voteCount})`}
                className="text-[10px] font-medium tracking-wide text-(--text-subtle) uppercase"
              >
                Few votes
              </span>
            )}
            {trendsReady && <TrendBadge trend={row.trend} />}
          </Link>
        </li>
      ))}
    </ol>
  );
}
