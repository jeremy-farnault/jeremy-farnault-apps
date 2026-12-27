"use client";

import type { MatchupSide, ReportReason } from "@/service";
import { Button } from "@jf/ui";
import { FlagIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { BottomSheet } from "./bottom-sheet";
import { Photo } from "./photo";

export const REPORT_REASONS: { reason: ReportReason; label: string }[] = [
  { reason: "inappropriate", label: "Inappropriate" },
  { reason: "wrong_person", label: "Wrong person" },
  { reason: "copyright", label: "Copyright" },
];

/**
 * All of a person's photos in a sheet, before voting. They come with the queued pair, so it
 * opens instantly; it sits outside the swipeable pair, so swiping through photos never votes.
 */
export function PhotoSheet({
  side,
  onClose,
  onReport,
}: {
  side: MatchupSide | null;
  onClose: () => void;
  onReport: (photoId: string, reason: ReportReason) => void;
}) {
  return (
    <BottomSheet open={side !== null} onClose={onClose} title={side?.name ?? ""}>
      {side && (
        <div className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-1">
          {side.photos.map((photo) => (
            <SheetPhoto
              key={photo.id}
              photo={photo}
              alt={side.name}
              onReport={(reason) => onReport(photo.id, reason)}
            />
          ))}
        </div>
      )}
      {side && side.photos.length > 1 && (
        <p className="text-center text-xs text-(--text-subtle)">
          {side.photos.length} photos · swipe to see them all
        </p>
      )}
    </BottomSheet>
  );
}

function SheetPhoto({
  photo,
  alt,
  onReport,
}: {
  photo: MatchupSide["photo"];
  alt: string;
  onReport: (reason: ReportReason) => void;
}) {
  const [reporting, setReporting] = useState(false);
  return (
    <figure className="flex w-[78%] shrink-0 snap-center flex-col gap-1.5">
      <div className="overflow-hidden rounded-card bg-(--photo-backdrop)">
        <Photo
          width={500}
          src={photo.url}
          alt={alt}
          draggable={false}
          className="aspect-[3/4] max-h-[55dvh] w-full select-none object-cover"
        />
      </div>
      <figcaption className="flex items-center gap-2 px-1">
        <span className="min-w-0 flex-1 truncate text-xs text-(--text-subtle)">{photo.credit}</span>
        <button
          type="button"
          onClick={() => setReporting((r) => !r)}
          aria-label="Report this photo"
          aria-expanded={reporting}
          className="text-(--text-subtle) hover:text-(--text)"
        >
          <FlagIcon size={14} />
        </button>
      </figcaption>
      {reporting && (
        <div className="flex flex-wrap gap-1.5 px-1">
          {REPORT_REASONS.map((r) => (
            <Button
              key={r.reason}
              size="sm"
              variant="outline"
              onClick={() => {
                setReporting(false);
                onReport(r.reason);
              }}
            >
              {r.label}
            </Button>
          ))}
        </div>
      )}
    </figure>
  );
}
