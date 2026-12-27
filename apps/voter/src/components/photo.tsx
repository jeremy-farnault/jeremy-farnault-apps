"use client";

import { type PhotoWidth, photoUrl } from "@/lib/photo-url";
import { type ComponentProps, useEffect, useRef, useState } from "react";

/** How long to wait before asking a busy photo host again (ms). */
const RETRY_MS = 2000;

/**
 * A person's photo at the size it's shown: a Wikimedia photo is loaded as a thumbnail of
 * `width` pixels instead of the full image. Wikimedia turns away bursts of requests (429), so
 * a photo that fails is asked for again after a pause, then from the stored address.
 */
export function Photo({
  src,
  width,
  ...props
}: Omit<ComponentProps<"img">, "src" | "width"> & { src: string; width: PhotoWidth }) {
  // 0: the thumbnail; 1: the thumbnail again, after a pause; 2: the stored photo.
  const [attempt, setAttempt] = useState(0);
  const ref = useRef<HTMLImageElement>(null);
  const thumbnail = photoUrl(src, width);
  const url =
    attempt === 2
      ? src
      : attempt === 1
        ? `${thumbnail}${thumbnail.includes("?") ? "&" : "?"}retry=1`
        : thumbnail;

  const failed = () => {
    if (attempt === 0) setTimeout(() => setAttempt(1), RETRY_MS);
    else if (attempt === 1) setAttempt(2);
  };

  // An image that failed before React took over the page never reported it: check on mount.
  useEffect(() => {
    const img = ref.current;
    if (!img?.complete || img.naturalWidth > 0) return;
    const id = setTimeout(() => setAttempt(1), RETRY_MS);
    return () => clearTimeout(id);
  }, []);

  return (
    // biome-ignore lint/a11y/useAltText: alt comes in props, as on a plain img.
    <img {...props} ref={ref} src={url} onError={failed} />
  );
}
