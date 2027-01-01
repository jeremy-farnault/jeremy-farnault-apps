import type { CropBox } from "@/service/adapters";

/** Cards are 3:4 portraits: width / height. */
export const CARD_RATIO = 3 / 4;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** The largest 3:4 box that fits the photo, centred: the crop when no face was found. */
export function centredCrop(imageWidth: number, imageHeight: number): CropBox {
  const fitsWidth = imageWidth / imageHeight <= CARD_RATIO;
  const w = fitsWidth ? imageWidth : imageHeight * CARD_RATIO;
  const h = fitsWidth ? imageWidth / CARD_RATIO : imageHeight;
  return {
    x: (imageWidth - w) / 2 / imageWidth,
    y: (imageHeight - h) / 2 / imageHeight,
    width: w / imageWidth,
    height: h / imageHeight,
  };
}

/** Keeps a crop box (from the browser) inside the photo, with a sane minimum size. */
export function normaliseCrop(crop: CropBox): CropBox | null {
  const values = [crop.x, crop.y, crop.width, crop.height];
  if (!values.every((v) => Number.isFinite(v))) return null;
  const width = clamp(crop.width, 0.05, 1);
  const height = clamp(crop.height, 0.05, 1);
  return {
    x: clamp(crop.x, 0, 1 - width),
    y: clamp(crop.y, 0, 1 - height),
    width,
    height,
  };
}
