"use client";

import { keepCandidateAction, turnDownCandidateAction } from "@/app/admin/actions";
import { centredCrop, suggestCrop } from "@/lib/crop";
import { detectFaces } from "@/lib/face-detect";
import type { CropBox, PhotoCandidate } from "@/service/adapters";
import { CheckIcon, CropIcon, XIcon } from "@phosphor-icons/react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CropEditor } from "./crop-editor";

/**
 * Where the browser loads a candidate's preview from. Wikimedia allows other sites to read
 * its images' pixels, so its previews load directly: each admin's own browser, never a burst
 * from Voter's server, which Wikimedia throttles. Other sites go through Voter.
 */
export function previewSrc(url: string): string {
  return new URL(url).hostname === "upload.wikimedia.org"
    ? url
    : `/api/admin/photo?url=${encodeURIComponent(url)}`;
}

interface Framing {
  /** Faces found; null when detection failed. */
  faces: number | null;
  crop: CropBox;
  /** The preview's pixel size, for the crop editor. */
  width: number;
  height: number;
}

/** One face first, then not yet looked at, then no face or several. */
const order = (f: Framing | undefined) => (!f ? 1 : f.faces === 1 ? 0 : f.faces === null ? 1 : 2);

/**
 * The photo candidates in a grid, each framed around the face it shows. Tap a photo to keep
 * it with that crop; adjust the crop first, or turn the photo down.
 */
export function PhotoPickerGrid({
  personId,
  candidates,
}: {
  personId: string;
  candidates: PhotoCandidate[];
}) {
  const [kept, setKept] = useState<Set<string>>(new Set());
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [framing, setFraming] = useState<Record<string, Framing>>({});
  const [editing, setEditing] = useState<PhotoCandidate | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const frame = async (c: PhotoCandidate, img: HTMLImageElement) => {
    const { naturalWidth: w, naturalHeight: h } = img;
    let next: Framing;
    try {
      const faces = await detectFaces(img);
      const face = faces[0];
      next = {
        faces: faces.length,
        crop: face ? suggestCrop(face, w, h) : centredCrop(w, h),
        width: w,
        height: h,
      };
    } catch {
      next = { faces: null, crop: centredCrop(w, h), width: w, height: h };
    }
    setFraming((f) => ({ ...f, [c.sourceId]: next }));
  };

  const keep = (c: PhotoCandidate, crop?: CropBox) => {
    if (kept.has(c.sourceId) || busy) return;
    setBusy(c.sourceId);
    startTransition(async () => {
      const result = await keepCandidateAction(personId, c, crop ?? framing[c.sourceId]?.crop);
      setBusy(null);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setEditing(null);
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

  const shown = candidates
    .filter((c) => !hidden.has(c.sourceId))
    .map((c, rank) => ({ c, rank }))
    .sort((a, b) => order(framing[a.c.sourceId]) - order(framing[b.c.sourceId]) || a.rank - b.rank)
    .map(({ c }) => c);
  if (shown.length === 0) {
    return <p className="py-10 text-center text-(--text-subtle)">No more candidates.</p>;
  }
  const editingFraming = editing ? framing[editing.sourceId] : undefined;

  return (
    <>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {shown.map((c) => {
          const isKept = kept.has(c.sourceId);
          const f = framing[c.sourceId];
          return (
            <li key={`${c.source}-${c.sourceId}`} className="relative flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => keep(c)}
                disabled={isKept || busy !== null || !f}
                aria-label={isKept ? `Kept: ${c.title}` : `Keep ${c.title}`}
                className="relative aspect-[3/4] overflow-hidden rounded-card bg-(--photo-backdrop) card-raised disabled:cursor-default"
              >
                <img
                  src={previewSrc(c.previewUrl)}
                  // Lets the face detector read the pixels of a photo from another site.
                  crossOrigin="anonymous"
                  alt={c.title}
                  loading="lazy"
                  onLoad={(e) => frame(c, e.currentTarget)}
                  className={`h-full w-full object-contain transition-opacity ${busy === c.sourceId ? "opacity-50" : ""}`}
                />
                {f && !isKept && <CropShade framing={f} />}
                {isKept && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-white">
                    <CheckIcon size={40} weight="bold" />
                  </span>
                )}
                <span className="absolute top-2 left-2 rounded-full bg-black/50 px-2 py-0.5 text-[10px] text-white">
                  {c.width}×{c.height}
                  {c.takenAt ? ` · ${c.takenAt.slice(0, 4)}` : ""}
                  {f?.faces === 0 ? " · no face" : ""}
                  {f?.faces && f.faces > 1 ? ` · ${f.faces} faces` : ""}
                </span>
              </button>
              {!isKept && (
                <div className="absolute top-2 right-2 flex gap-1.5">
                  {f && (
                    <button
                      type="button"
                      onClick={() => setEditing(c)}
                      aria-label={`Adjust the crop: ${c.title}`}
                      title="Adjust the crop"
                      className="flex size-8 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/75"
                    >
                      <CropIcon size={16} weight="bold" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => turnDown(c)}
                    disabled={busy === c.sourceId}
                    aria-label={`Not this one: ${c.title}`}
                    title="Not this one"
                    className="flex size-8 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/75"
                  >
                    <XIcon size={16} weight="bold" />
                  </button>
                </div>
              )}
              <a
                href={c.pageUrl}
                target="_blank"
                rel="noreferrer"
                className="truncate px-1 text-xs text-(--text-subtle) hover:underline"
                title={`${c.author}, ${c.licence.name}`}
              >
                {c.source === "flickr" ? "Flickr" : "Commons"} · {c.author}, {c.licence.name}
              </a>
            </li>
          );
        })}
      </ul>
      {editing && editingFraming && (
        <CropEditor
          src={previewSrc(editing.previewUrl)}
          title={editing.title}
          imageWidth={editingFraming.width}
          imageHeight={editingFraming.height}
          initial={editingFraming.crop}
          busy={busy === editing.sourceId}
          onKeep={(crop) => keep(editing, crop)}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

/**
 * Darkens what the card would leave out. The tile shows the whole photo (object-contain), so
 * the crop is placed over the photo's letterboxed area.
 */
function CropShade({ framing }: { framing: Framing }) {
  const tile = 3 / 4;
  const photo = framing.width / framing.height;
  // The photo's box inside the tile, as fractions of the tile.
  const pw = photo >= tile ? 1 : photo / tile;
  const ph = photo >= tile ? tile / photo : 1;
  const px = (1 - pw) / 2;
  const py = (1 - ph) / 2;
  const { crop } = framing;
  const pct = (v: number) => `${v * 100}%`;
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute rounded-sm border-2 border-white/90 bg-transparent shadow-[0_0_0_999px_rgb(0_0_0/0.45)]"
      style={{
        left: pct(px + crop.x * pw),
        top: pct(py + crop.y * ph),
        width: pct(crop.width * pw),
        height: pct(crop.height * ph),
      }}
    />
  );
}
