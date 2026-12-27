import { YOUR_TOP_MIN_PEOPLE } from "@/lib/your-top";
import type { YourTop } from "@/service";
import Link from "next/link";
import { Photo } from "./photo";

/** A voter's own top 10, or an invitation to keep voting while it would be noise. */
export function YourTopList({
  top,
}: {
  top: { people: YourTop["people"] };
}) {
  if (top.people.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-(--text-muted)">
        Vote on a few more pairs and your own top 10 shows up here. It needs votes on at least{" "}
        {YOUR_TOP_MIN_PEOPLE} people.
      </p>
    );
  }
  return (
    <ol className="flex w-full flex-col gap-2">
      {top.people.map((p) => (
        <li key={p.personId}>
          <Link
            href={`/people/${p.personId}`}
            className="flex items-center gap-3 rounded-card voter-card card-hover-lift px-3 py-2.5"
          >
            <span className="w-6 text-center text-lg font-semibold text-(--text-muted)">
              {p.rank}
            </span>
            <span className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-(--photo-backdrop)">
              {p.photoUrl && (
                <Photo
                  width={250}
                  src={p.photoUrl}
                  alt={p.name}
                  className="h-full w-full object-cover"
                />
              )}
            </span>
            <span className="font-medium">{p.name}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
