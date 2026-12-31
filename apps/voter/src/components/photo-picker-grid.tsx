"use client";

import { keepCandidateAction, turnDownCandidateAction } from "@/app/admin/actions";
import type { PhotoCandidate } from "@/service/adapters";
import { CheckIcon, XIcon } from "@phosphor-icons/react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

/** The photo candidates in a grid: tap one to keep it as a live photo. */
export function PhotoPickerGrid({
  personId,
  candidates,
}: {
  personId: string;
  candidates: PhotoCandidate[];
}) {
  const [kept, setKept] = useState<Set<string>>(new Set());
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const keep = (c: PhotoCandidate) => {
    if (kept.has(c.sourceId) || busy) return;
    setBusy(c.sourceId);
    startTransition(async () => {
      const result = await keepCandidateAction(personId, c);
      setBusy(null);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setKept((k) => new Set(k).add(c.sourceId));
      toast.success("Kept, live now");
    });
  };

  const turnDown = (c: PhotoCandidate) => {
    setHidden((h) => new Set(h).add(c.sourceId));
    startTransition(async () => {
      const result = await turnDownCandidateAction(personId, c.source, c.sourceId);
      if (!result.ok) {
        toast.error(result.message);
        setHidden((h) => {
          const next = new Set(h);
          next.delete(c.sourceId);
          return next;
        });
      }
    });
  };

  const shown = candidates.filter((c) => !hidden.has(c.sourceId));
  if (shown.length === 0) {
    return <p className="py-10 text-center text-(--text-subtle)">No more candidates.</p>;
  }

  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {shown.map((c) => {
        const isKept = kept.has(c.sourceId);
        return (
          <li key={`${c.source}-${c.sourceId}`} className="relative flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => keep(c)}
              disabled={isKept || busy !== null}
              aria-label={isKept ? `Kept: ${c.title}` : `Keep ${c.title}`}
              className="relative aspect-[3/4] overflow-hidden rounded-card bg-(--photo-backdrop) card-raised disabled:cursor-default"
            >
              <img
                src={c.previewUrl}
                alt={c.title}
                loading="lazy"
                className={`h-full w-full object-cover transition-opacity ${busy === c.sourceId ? "opacity-50" : ""}`}
              />
              {isKept && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-white">
                  <CheckIcon size={40} weight="bold" />
                </span>
              )}
              <span className="absolute top-2 left-2 rounded-full bg-black/50 px-2 py-0.5 text-[10px] text-white">
                {c.width}×{c.height}
                {c.takenAt ? ` · ${c.takenAt.slice(0, 4)}` : ""}
              </span>
            </button>
            {!isKept && (
              <button
                type="button"
                onClick={() => turnDown(c)}
                disabled={busy === c.sourceId}
                aria-label={`Not this one: ${c.title}`}
                title="Not this one"
                className="absolute top-2 right-2 flex size-8 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/75"
              >
                <XIcon size={16} weight="bold" />
              </button>
            )}
            <a
              href={c.pageUrl}
              target="_blank"
              rel="noreferrer"
              className="truncate px-1 text-xs text-(--text-subtle) hover:underline"
              title={`${c.author}, ${c.licence.name}`}
            >
              {c.author}, {c.licence.name}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
