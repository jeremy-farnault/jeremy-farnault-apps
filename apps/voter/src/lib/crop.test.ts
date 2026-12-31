import { describe, expect, it } from "vitest";
import { CARD_RATIO, centredCrop, normaliseCrop, suggestCrop } from "./crop";

const ratioOf = (c: { width: number; height: number }, w: number, h: number) =>
  (c.width * w) / (c.height * h);

const inside = (c: { x: number; y: number; width: number; height: number }) =>
  c.x >= 0 && c.y >= 0 && c.x + c.width <= 1 + 1e-9 && c.y + c.height <= 1 + 1e-9;

describe("crop suggestions", () => {
  it("frames head and shoulders around the face, with room above the head", () => {
    const crop = suggestCrop({ x: 400, y: 300, width: 200, height: 250 }, 1000, 1500);

    expect(ratioOf(crop, 1000, 1500)).toBeCloseTo(CARD_RATIO);
    expect(inside(crop)).toBe(true);
    const top = crop.y * 1500;
    const left = crop.x * 1000;
    const width = crop.width * 1000;
    expect(top).toBeLessThan(300);
    expect(left + width / 2).toBeCloseTo(500);
  });

  it("stays inside the photo when the face is at an edge", () => {
    const crop = suggestCrop({ x: 1800, y: 10, width: 180, height: 220 }, 2000, 1300);

    expect(inside(crop)).toBe(true);
    expect(ratioOf(crop, 2000, 1300)).toBeCloseTo(CARD_RATIO);
  });

  it("uses as much of the photo as it can for a close-up", () => {
    const crop = suggestCrop({ x: 50, y: 100, width: 900, height: 1000 }, 1000, 1400);

    expect(inside(crop)).toBe(true);
    expect(crop.width).toBeCloseTo(1);
  });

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
