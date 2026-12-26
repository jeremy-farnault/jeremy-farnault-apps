export type Pick = "left" | "right" | "skip";

/** How far a drag must travel to count as a vote or a skip, in pixels. */
export const SWIPE_DISTANCE = 60;

/**
 * What a drag means so far: the pick it's heading for (left, right or up to skip), and how
 * far along it is, from 0 (just started) to 1 (released now, it counts). A drag mostly
 * downwards heads nowhere.
 */
export function swipeIntent(dx: number, dy: number): { pick: Pick | null; progress: number } {
  if (Math.abs(dx) >= Math.abs(dy)) {
    if (dx === 0) return { pick: null, progress: 0 };
    return {
      pick: dx < 0 ? "left" : "right",
      progress: Math.min(1, Math.abs(dx) / SWIPE_DISTANCE),
    };
  }
  if (dy < 0) return { pick: "skip", progress: Math.min(1, -dy / SWIPE_DISTANCE) };
  return { pick: null, progress: 0 };
}

/** The pick a released drag casts, or null when it springs back. */
export function swipeRelease(dx: number, dy: number): Pick | null {
  const { pick, progress } = swipeIntent(dx, dy);
  return progress >= 1 ? pick : null;
}
