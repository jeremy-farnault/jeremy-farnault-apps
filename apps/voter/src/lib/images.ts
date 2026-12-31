import type { ImageAdapter } from "@/service/adapters";

/** A card photo's size: the cards' 3:4 portrait shape, sharp on a phone. */
const CARD = { width: 600, height: 800 };

/**
 * Cuts a card photo with sharp: from the crop box when given, else around what sharp finds
 * most eye-catching (usually the face). Saved as JPEG.
 */
export const sharpImages: ImageAdapter = {
  async toCard(image, crop) {
    const { default: sharp } = await import("sharp");
    let pipeline = sharp(image).rotate();
    if (crop) {
      const { width = 0, height = 0 } = await sharp(image).rotate().metadata();
      const left = Math.round(Math.max(0, crop.x) * width);
      const top = Math.round(Math.max(0, crop.y) * height);
      pipeline = pipeline.extract({
        left,
        top,
        width: Math.max(1, Math.min(width - left, Math.round(crop.width * width))),
        height: Math.max(1, Math.min(height - top, Math.round(crop.height * height))),
      });
    }
    const out = await pipeline
      .resize({ ...CARD, fit: "cover", position: crop ? "centre" : "attention" })
      .jpeg({ quality: 84, mozjpeg: true })
      .toBuffer();
    return { image: new Uint8Array(out), contentType: "image/jpeg" };
  },
};
