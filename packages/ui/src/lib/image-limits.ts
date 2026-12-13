// What an image upload may be. Shared by the browser (which checks a file before asking for
// an upload link) and @jf/storage (which signs the type and size into the link). Pure.

/** The largest image a user can upload. Phone photos are 2 to 6 MB. */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/**
 * The image types an upload may be, with the extension its key gets. No HEIC: only Safari
 * shows it, and iOS hands over a JPEG when the picker doesn't accept HEIC.
 */
export const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

/** The image a browser wants to upload: what `File` says about itself. */
export type UploadRequest = { contentType: string; size: number };

/** Why a file can't be uploaded, or null when it can. Written for the user. */
export function imageProblem(file: { type: string; size: number }): string | null {
  if (!(file.type in IMAGE_TYPES)) return "Choose a JPEG, PNG, WebP, GIF or AVIF image.";
  if (file.size <= 0) return "That image is empty.";
  if (file.size > MAX_IMAGE_BYTES) return "Choose an image under 10 MB.";
  return null;
}

/** A file input's `accept`: only the types an upload may be. */
export const IMAGE_ACCEPT = Object.keys(IMAGE_TYPES).join(",");
