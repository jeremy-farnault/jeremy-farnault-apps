/**
 * The longest side photos are shrunk to before upload: a portrait comes out about 600 px wide,
 * plenty for a photo shown at half a phone's width.
 */
const MAX_SIDE = 800;

/**
 * Shrinks a photo in the browser to a JPEG no wider or taller than `maxSide` (MAX_SIDE unless
 * given), so uploads stay
 * small and fast whatever the phone camera produced.
 */
export async function resizeImage(file: File, maxSide = MAX_SIDE): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.85)
  );
  if (!blob) throw new Error("Could not read that photo");
  return new File([blob], "photo.jpg", { type: "image/jpeg" });
}
