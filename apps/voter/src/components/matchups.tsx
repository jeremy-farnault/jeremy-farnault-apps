import type { Opponent } from "@/service";
import Link from "next/link";
import { Photo } from "./photo";

/** Who a person beats most and loses to most in a pool, from head-to-head votes. */
export function Matchups({ best, worst }: { best: Opponent[]; worst: Opponent[] }) {
  if (best.length === 0 && worst.length === 0) return null;
  return (
    <div className="grid grid-cols-2 gap-3">
      <Column title="Beats most" people={best} />
      <Column title="Loses to most" people={worst} />
    </div>
  );
}

function Column({ title, people }: { title: string; people: Opponent[] }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[10px] font-medium tracking-wide text-(--text-subtle) uppercase">
        {title}
      </span>
      {people.length === 0 && <span className="text-xs text-(--text-subtle)">Nobody yet</span>}
      {people.map((o) => (
        <Link
          key={o.personId}
          href={`/people/${o.personId}`}
          className="flex min-w-0 items-center gap-2 hover:underline"
        >
          <span className="h-7 w-7 shrink-0 overflow-hidden rounded-full bg-(--photo-backdrop)">
            {o.photoUrl && (
              <Photo width={250} src={o.photoUrl} alt="" className="h-full w-full object-cover" />
            )}
          </span>
          <span className="min-w-0 flex-1 truncate text-sm">{o.name}</span>
          <span className="text-xs text-(--text-subtle) tabular-nums">
            {o.won}–{o.lost}
          </span>
        </Link>
      ))}
    </div>
  );
}
