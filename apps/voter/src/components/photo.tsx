"use client";

import { type PhotoWidth, photoUrl } from "@/lib/photo-url";
import { type ComponentProps, useState } from "react";

/**
 * A person's photo at the size it's shown: a Wikimedia photo is loaded as a thumbnail of
 * `width` pixels instead of the full image. If that thumbnail fails (an original narrower
 * than `width`), the stored photo is shown instead.
 */
export function Photo({
  src,
  width,
  ...props
}: Omit<ComponentProps<"img">, "src" | "width"> & { src: string; width: PhotoWidth }) {
  const [failed, setFailed] = useState(false);
  return (
    // biome-ignore lint/a11y/useAltText: alt comes in props, as on a plain img.
    <img {...props} src={failed ? src : photoUrl(src, width)} onError={() => setFailed(true)} />
  );
}
