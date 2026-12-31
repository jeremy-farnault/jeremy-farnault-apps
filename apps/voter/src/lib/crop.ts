import type { CropBox } from "@/service/adapters";

/** Cards are 3:4 portraits: width / height. */
export const CARD_RATIO = 3 / 4;

/** A face found on a photo, in the photo's pixels. */
export interface FaceBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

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

/**
 * A 3:4 crop around a face: head and shoulders, the face a little above the middle with
 * room above the head. Fractions of the photo, inside it.
 */
export function suggestCrop(face: FaceBox, imageWidth: number, imageHeight: number): CropBox {
  // About three face-heights tall, never larger than the photo allows.
  let h = Math.min(face.height * 3.2, imageHeight, imageWidth / CARD_RATIO);
  let w = h * CARD_RATIO;
  // A face too large for that (a close-up) gets the most the photo has.
  if (w < face.width * 1.2) {
    w = Math.min(imageWidth, imageHeight * CARD_RATIO);
    h = w / CARD_RATIO;
  }
  const faceCentreX = face.x + face.width / 2;
  const left = clamp(faceCentreX - w / 2, 0, imageWidth - w);
  // Head room: the face's top sits about 22% down the card.
  const top = clamp(face.y - h * 0.22, 0, imageHeight - h);
  return {
    x: left / imageWidth,
    y: top / imageHeight,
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
