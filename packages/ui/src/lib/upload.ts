import { type UploadRequest, imageProblem } from "./image-limits";

/** Asks the app's server for an upload link: its action, unwrapped. */
export type PresignUpload = (request: UploadRequest) => Promise<{ key: string; url: string }>;

/**
 * Uploads an image the user picked and returns its key. Throws an Error with a message for
 * the user when the file isn't an image, is too large, or the upload fails: the old code
 * ignored the upload's result and saved a key pointing at nothing.
 */
export async function uploadImage(file: Blob, presign: PresignUpload): Promise<string> {
  const problem = imageProblem(file);
  if (problem) throw new Error(problem);
  const { key, url } = await presign({ contentType: file.type, size: file.size });
  let res: Response;
  try {
    res = await fetch(url, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
  } catch {
    throw new Error("The image didn't upload. Check your connection and try again.");
  }
  if (!res.ok) throw new Error("The image didn't upload. Please try again.");
  return key;
}
