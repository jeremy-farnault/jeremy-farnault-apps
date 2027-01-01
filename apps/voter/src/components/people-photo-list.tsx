"use client";

import { TextInput } from "@jf/ui";
import Link from "next/link";
import { useState } from "react";

/** Everyone with their live photos' count, fewest first; tap one to manage their photos. */
export function PeoplePhotoList({
  people,
}: {
  people: { personId: string; name: string; livePhotos: number }[];
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = q ? people.filter((p) => p.name.toLowerCase().includes(q)) : people;

  return (
    <div className="flex flex-col gap-2">
      <TextInput value={query} onChange={setQuery} placeholder={`Search ${people.length} people`} />
      {shown.length === 0 ? (
        <p className="text-sm text-(--text-subtle)">Nobody by that name.</p>
      ) : (
        <ul className="flex flex-col gap-1.5 text-sm">
          {shown.map((p) => (
            <li key={p.personId}>
              <Link
                href={`/admin/photos/${p.personId}`}
                className="flex items-center justify-between gap-3 rounded-control voter-card px-3 py-2.5 hover:underline"
              >
                <span className="font-medium">{p.name}</span>
                <span
                  className={
                    p.livePhotos === 0 ? "font-medium text-(--error)" : "text-(--text-subtle)"
                  }
                >
                  {p.livePhotos} photo{p.livePhotos === 1 ? "" : "s"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
