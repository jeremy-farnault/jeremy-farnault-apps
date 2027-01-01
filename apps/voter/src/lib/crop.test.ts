import { describe, expect, it } from "vitest";
import { CARD_RATIO, centredCrop, normaliseCrop } from "./crop";

const ratioOf = (c: { width: number; height: number }, w: number, h: number) =>
  (c.width * w) / (c.height * h);

const inside = (c: { x: number; y: number; width: number; height: number }) =>
  c.x >= 0 && c.y >= 0 && c.x + c.width <= 1 + 1e-9 && c.y + c.height <= 1 + 1e-9;

describe("crop suggestions", () => {
  it("centres the largest card on a photo with no face", () => {
    const wide = centredCrop(2000, 1000);
    expect(ratioOf(wide, 2000, 1000)).toBeCloseTo(CARD_RATIO);
    expect(wide.height).toBeCloseTo(1);
    expect(wide.x + wide.width / 2).toBeCloseTo(0.5);
  });

  it("keeps a crop from the browser inside the photo, refusing nonsense", () => {
    expect(normaliseCrop({ x: 0.9, y: -1, width: 0.5, height: 2 })).toEqual({
      x: 0.5,
      y: 0,
      width: 0.5,
      height: 1,
    });
    expect(normaliseCrop({ x: Number.NaN, y: 0, width: 1, height: 1 })).toBeNull();
  });
});
