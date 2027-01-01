"use client";

import { CARD_RATIO } from "@/lib/crop";
import type { CropBox } from "@/service/adapters";
import { Button } from "@jf/ui";
import { type ReactNode, useRef, useState } from "react";

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * The photo with its 3:4 card crop: drag the box to move it, use the slider to resize it,
 * then save the photo with that crop.
 */
export function CropEditor({
  src,
  title,
  imageWidth,
  imageHeight,
  initial,
  busy,
  keepLabel = "Keep with this crop",
  onKeep,
  onClose,
  children,
}: {
  src: string;
  title: string;
  imageWidth: number;
  imageHeight: number;
  initial: CropBox;
  busy: boolean;
  keepLabel?: string;
  onKeep: (crop: CropBox) => void;
  onClose: () => void;
  /** Extra fields shown under the photo, such as its credit. */
  children?: ReactNode;
}) {
  const [crop, setCrop] = useState(initial);
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; crop: CropBox } | null>(null);

  // A crop's height for a given width, both fractions of the photo: the card stays 3:4.
  const heightFor = (width: number) => (width * imageWidth) / (imageHeight * CARD_RATIO);
  const maxWidth = Math.min(1, (imageHeight * CARD_RATIO) / imageWidth);

  const resize = (width: number) =>
    setCrop((c) => {
      const w = clamp(width, maxWidth * 0.2, maxWidth);
      const h = heightFor(w);
      const cx = c.x + c.width / 2;
      const cy = c.y + c.height / 2;
      return {
        x: clamp(cx - w / 2, 0, 1 - w),
        y: clamp(cy - h / 2, 0, 1 - h),
        width: w,
        height: h,
      };
    });

  const onPointerDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, crop };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const start = drag.current;
    const box = frame.current?.getBoundingClientRect();
    if (!start || !box) return;
    const dx = (e.clientX - start.x) / box.width;
    const dy = (e.clientY - start.y) / box.height;
    setCrop({
      ...start.crop,
      x: clamp(start.crop.x + dx, 0, 1 - start.crop.width),
      y: clamp(start.crop.y + dy, 0, 1 - start.crop.height),
    });
  };
  const onPointerUp = () => {
    drag.current = null;
  };

  const pct = (v: number) => `${v * 100}%`;
  return (
    <dialog
      open
      aria-modal="true"
      aria-label={`Crop ${title}`}
      className="fixed inset-0 z-50 m-0 flex h-full max-h-none w-full max-w-none items-center justify-center border-0 bg-black/70 p-4 text-(--text)"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <div className="flex max-h-full w-full max-w-md flex-col gap-4 rounded-card voter-card p-4">
        <div
          ref={frame}
          className="relative mx-auto max-h-[60vh] touch-none select-none overflow-hidden"
          style={{ aspectRatio: `${imageWidth} / ${imageHeight}` }}
        >
          <img src={src} alt={title} draggable={false} className="h-full w-full object-cover" />
          <div
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            className="absolute cursor-move rounded-sm border-2 border-white shadow-[0_0_0_999px_rgb(0_0_0/0.5)]"
            style={{
              left: pct(crop.x),
              top: pct(crop.y),
              width: pct(crop.width),
              height: pct(crop.height),
            }}
          />
        </div>
        <label className="flex items-center gap-3 text-sm">
          <span className="text-(--text-muted)">Size</span>
          <input
            type="range"
            min={maxWidth * 0.2}
            max={maxWidth}
            step={0.005}
            value={crop.width}
            onChange={(e) => resize(Number(e.target.value))}
            className="flex-1"
          />
        </label>
        {children}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => onKeep(crop)} disabled={busy}>
            {busy ? "Saving…" : keepLabel}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
