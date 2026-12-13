import "server-only";

import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { ActionError } from "@jf/auth/action";
import { IMAGE_TYPES, type UploadRequest, imageProblem } from "@jf/ui/image-limits";

// Every app's images live in one bucket, under <app>/<userId>/. This module is the only code
// that talks to it, and it is server-only: nothing here is callable from the browser except
// what an app's actions choose to expose.

const s3 = new S3Client({
  region: process.env.AWS_REGION ?? "",
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID ?? "",
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY ?? "",
  },
});

const BUCKET = process.env.AWS_S3_BUCKET_NAME ?? "";

/** How long a browser has to use an upload link. */
const UPLOAD_LINK_SECONDS = 15 * 60;

/** The public URL of an object in the bucket. */
export function publicUrl(key: string): string {
  return `https://${BUCKET}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}`;
}

/** Whether a key is in the user's folder of the app. */
export function ownsKey(app: string, userId: string, key: string): boolean {
  return key.startsWith(`${app}/${userId}/`) && !key.includes("..");
}

/**
 * Throws unless `key` is null or in the user's folder: keys come from the browser, and a
 * stored key is later shown and deleted.
 */
export function assertOwnKey(app: string, userId: string, key: string | null): void {
  if (key !== null && !ownsKey(app, userId, key)) throw new ActionError("Invalid image");
}

/**
 * A fresh key in the user's folder. Unique, so two uploads never share an object: iOS names
 * every photo image.jpg, and a key built from the file name let deleting one item delete
 * another's image.
 */
export function newKey(app: string, userId: string, contentType: string): string {
  return `${app}/${userId}/${crypto.randomUUID()}.${IMAGE_TYPES[contentType] ?? "bin"}`;
}

/**
 * A link the browser PUTs one image to. Its type and size are signed into the link, so S3
 * refuses a different file, and both are checked first (`imageProblem`).
 */
export async function presignImageUpload(
  app: string,
  userId: string,
  request: UploadRequest
): Promise<{ key: string; url: string }> {
  const problem = imageProblem({ type: request.contentType, size: request.size });
  if (problem) throw new ActionError(problem);
  const key = newKey(app, userId, request.contentType);
  const url = await getSignedUrl(
    s3,
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      ContentType: request.contentType,
      ContentLength: request.size,
    }),
    { expiresIn: UPLOAD_LINK_SECONDS, signableHeaders: new Set(["content-type", "content-length"]) }
  );
  return { key, url };
}

/** Stores bytes the server fetched itself (Scanner's shop images) under a fresh key. */
export async function putImage(
  app: string,
  userId: string,
  body: Uint8Array,
  contentType: string
): Promise<string> {
  const key = newKey(app, userId, contentType);
  await s3.send(
    new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: body, ContentType: contentType })
  );
  return key;
}

/**
 * Deletes the user's objects. Keys outside their folder are skipped, and a failed delete is
 * logged rather than thrown: an orphaned object costs nothing worth failing a user's action.
 */
export async function deleteObjects(
  app: string,
  userId: string,
  keys: readonly (string | null | undefined)[]
): Promise<void> {
  await Promise.all(
    keys
      .filter((key): key is string => !!key && ownsKey(app, userId, key))
      .map(async (key) => {
        try {
          await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
        } catch (err) {
          console.error(`Could not delete ${key}`, err);
        }
      })
  );
}

/** After a save: deletes the image a record had, if the save replaced or removed it. */
export async function deleteReplaced(
  app: string,
  userId: string,
  previous: string | null | undefined,
  current: string | null | undefined
): Promise<void> {
  if (previous && previous !== current) await deleteObjects(app, userId, [previous]);
}
