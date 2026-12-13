import { describe, expect, it } from "vitest";
import { formatDistance, formatDuration, formatPace } from "./format";

describe("Gainer's formatters", () => {
  it("formats durations, distances and paces", () => {
    expect(formatDuration(245)).toBe("4:05");
    expect(formatDuration(3725)).toBe("1:02:05");
    expect(formatDistance(850)).toBe("850 m");
    expect(formatDistance(5250)).toBe("5.25 km");
    expect(formatPace(330)).toBe("5:30 /km");
  });
});
