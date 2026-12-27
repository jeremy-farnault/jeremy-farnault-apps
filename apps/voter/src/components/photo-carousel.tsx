"use client";

import { useRef, useState } from "react";
import { Photo } from "./photo";

/** A person's photos, full width, swiped sideways, each with its credit and a counter. */
export function PhotoCarousel({
  photos,
  name,
}: {
  photos: { id: string; url: string; credit: string }[];
  name: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  if (photos.length === 0) return null;

  return (
    <div className="relative -mx-4 sm:mx-0">
      <div
        ref={track}
        onScroll={(event) => {
          const el = event.currentTarget;
          setIndex(Math.round(el.scrollLeft / el.clientWidth));
        }}
        className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] sm:rounded-card"
      >
        {photos.map((p, i) => (
          <figure
            key={p.id}
            className="relative aspect-[4/5] w-full shrink-0 snap-center bg-(--photo-backdrop)"
          >
            <Photo
              width={500}
              src={p.url}
              alt={name}
              loading={i === 0 ? "eager" : "lazy"}
              className="h-full w-full object-cover"
            />
            <figcaption className="absolute inset-x-0 bottom-0 truncate bg-(image:--photo-scrim) px-4 pt-8 pb-2.5 text-[10px] text-white/70">
              {p.credit}
            </figcaption>
          </figure>
        ))}
      </div>
      {photos.length > 1 && (
        <span className="absolute top-3 right-3 rounded-full bg-black/45 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
          {index + 1} / {photos.length}
        </span>
      )}
    </div>
  );
}
