/**
 * Widths Wikimedia serves thumbnails at. Other widths are refused (HTTP 400), so only these.
 */
export type PhotoWidth = 250 | 500;

const COMMONS =
  /^(https:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/commons)\/(?:thumb\/)?([0-9a-f]\/[0-9a-f]{2})\/([^/]+?)(?:\/\d+px-[^/]+)?$/;

/** Whether a photo is served by Wikimedia Commons, rather than from Voter's own storage. */
export function isWikimediaPhoto(url: string): boolean {
  return COMMONS.test(url);
}

/**
 * The URL of a photo at about `width` pixels wide. A Wikimedia Commons photo (an original or
 * a thumbnail of any size) becomes that thumbnail; any other photo (uploads, already small)
 * is left as it is.
 */
export function photoUrl(url: string, width: PhotoWidth): string {
  const match = COMMONS.exec(url);
  if (!match) return url;
  const [, base, hash, file = ""] = match;
  // Thumbnails of SVGs are PNGs.
  const name = /\.svg$/i.test(file) ? `${file}.png` : file;
  return `${base}/thumb/${hash}/${file}/${width}px-${name}`;
}
