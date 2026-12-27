import { describe, expect, it } from "vitest";
import { SWIPE_DISTANCE, swipeIntent, swipeRelease } from "./swipe";

describe("swipe", () => {
  it("heads for the side dragged towards, growing with the distance", () => {
    expect(swipeIntent(-SWIPE_DISTANCE / 2, 5)).toEqual({ pick: "left", progress: 0.5 });
    expect(swipeIntent(SWIPE_DISTANCE * 3, 0)).toEqual({ pick: "right", progress: 1 });
  });

  it("heads for a skip when dragged mostly up, and nowhere when dragged down", () => {
    expect(swipeIntent(10, -SWIPE_DISTANCE)).toEqual({ pick: "skip", progress: 1 });
    expect(swipeIntent(5, 80)).toEqual({ pick: null, progress: 0 });
    expect(swipeIntent(0, 0)).toEqual({ pick: null, progress: 0 });
  });

  it("casts only once the drag reaches the swipe distance, else springs back", () => {
    expect(swipeRelease(-SWIPE_DISTANCE, 0)).toBe("left");
    expect(swipeRelease(SWIPE_DISTANCE - 1, 0)).toBeNull();
    expect(swipeRelease(0, -SWIPE_DISTANCE - 10)).toBe("skip");
  });
});
