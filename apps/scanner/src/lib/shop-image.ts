import "server-only";

import { IMAGE_TYPES, putImage } from "@jf/storage";
import { publicFetch, readCapped } from "./public-fetch";

/** Shop images above this are skipped rather than stored: the list shows them at 56px. */
const MAX_COPY_BYTES = 5 * 1024 * 1024;

/**
 * Copies a shop's product image into the bucket and returns its key, or null when the image
 * can't be fetched, isn't an image, or is too large. Never throws: an item without an image
 * is still worth adding.
 */
export async function copyImage(userId: string, imageUrl: string): Promise<string | null> {
  try {
    const res = await publicFetch(sizedForList(imageUrl), {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
        Accept: "image/avif,image/webp,image/png,image/jpeg,image/*",
      },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const type = (res.headers.get("content-type") ?? "").split(";")[0]?.trim() ?? "";
    if (!(type in IMAGE_TYPES)) return null;
    const body = await readCapped(res, MAX_COPY_BYTES);
    if (body.byteLength === 0) return null;

    return await putImage("scanner", userId, body, type);
  } catch {
    return null;
  }
}

/**
 * The PS Store's image CDN resizes on request; its originals are print-sized PNGs. Other
 * shops' URLs are left as they are.
 */
function sizedForList(imageUrl: string): string {
  try {
    const url = new URL(imageUrl);
    if (url.hostname === "image.api.playstation.com") url.searchParams.set("w", "512");
    return url.toString();
  } catch {
    return imageUrl;
  }
}
