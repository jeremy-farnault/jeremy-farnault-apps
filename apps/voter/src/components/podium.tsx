import { Photo } from "@/components/photo";
import type { LeaderboardRow } from "@/service";
import Link from "next/link";

const SPOT = {
  1: { height: "h-56", badge: "bg-(--primary) text-(--primary-foreground)", order: "order-2" },
  2: { height: "h-44", badge: "bg-(--surface-raised) text-(--text)", order: "order-1" },
  3: { height: "h-40", badge: "bg-(--surface-raised) text-(--text)", order: "order-3" },
} as const;

/** The top 3 of the current filter, with big photos: first in the middle, raised. */
export function Podium({ rows }: { rows: LeaderboardRow[] }) {
  return (
    <ol className="grid w-full grid-cols-3 items-end gap-2.5">
      {rows.slice(0, 3).map((row) => {
        const spot = SPOT[row.position as 1 | 2 | 3];
        return (
          <li key={row.personId} className={spot.order}>
            <Link
              href={`/people/${row.personId}`}
              className={`relative block ${spot.height} overflow-hidden rounded-card bg-(--photo-backdrop) card-raised card-hover-lift`}
            >
              {row.photo && (
                <Photo
                  width={500}
                  src={row.photo.url}
                  alt={row.name}
                  className="h-full w-full object-cover"
                />
              )}
              <span
                className={`absolute top-2 left-2 flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold shadow-(--shadow-raised) ${spot.badge}`}
              >
                {row.position}
              </span>
              <span className="absolute inset-x-0 bottom-0 bg-(image:--photo-scrim) px-2 pt-8 pb-2 text-sm leading-tight font-semibold text-white">
                {row.name}
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
