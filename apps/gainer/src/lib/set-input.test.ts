import { describe, expect, it } from "vitest";
import { formatWeight, parseDecimal, setDataProblem } from "./set-input";

describe("parseDecimal", () => {
  it("reads a comma or a dot", () => {
    expect(parseDecimal("82,5")).toBe(82.5);
    expect(parseDecimal(" 82.5 ")).toBe(82.5);
    expect(parseDecimal("80")).toBe(80);
  });

  it("refuses what isn't a positive number", () => {
    expect(parseDecimal("")).toBeNull();
    expect(parseDecimal("0")).toBeNull();
    expect(parseDecimal("8,2,5")).toBeNull();
    expect(parseDecimal("-3")).toBeNull();
    expect(parseDecimal("abc")).toBeNull();
  });
});

describe("formatWeight", () => {
  it("keeps at most two decimals", () => {
    expect(formatWeight(82.5)).toBe("82.5");
    expect(formatWeight(82.456)).toBe("82.46");
  });
});

describe("setDataProblem", () => {
  it("accepts a valid set", () => {
    expect(setDataProblem({ weight: "82.5", reps: 8 })).toBeNull();
    expect(setDataProblem({ distanceMeters: 5200, durationSeconds: 1500 })).toBeNull();
  });

  it("names the bad field", () => {
    expect(setDataProblem({ weight: "82,5", reps: 8 })).toBe("Enter a valid weight");
    expect(setDataProblem({ reps: 0 })).toBe("Enter a valid rep count");
    expect(setDataProblem({ durationSeconds: 1.5 })).toBe("Enter a valid duration");
    expect(setDataProblem({ distanceMeters: -1 })).toBe("Enter a valid distance");
    expect(setDataProblem({})).toBe("A set needs a value");
  });
});
