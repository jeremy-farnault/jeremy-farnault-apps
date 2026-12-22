import type { PhotoStore } from "@/service/adapters";

/**
 * Photos go to the S3 bucket configured for Voter, under voter/<uploader>/. Loaded lazily:
 * @jf/storage is server-only, and the seed script imports the service outside Next.
 */
export const s3PhotoStore: PhotoStore = {
  async put(image, contentType, uploaderId) {
    const { publicUrl, putImage } = await import("@jf/storage");
    return publicUrl(await putImage("voter", uploaderId, image, contentType));
  },
};
