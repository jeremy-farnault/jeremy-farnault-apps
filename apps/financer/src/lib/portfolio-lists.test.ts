import { describe, expect, it } from "vitest";
import { normalizeLabels, parseLabels } from "./portfolio-lists";

describe("normalizeLabels", () => {
  it("trims, collapses spaces, lowers the case and drops empty labels and repeats", () => {
    expect(normalizeLabels(["  Kids ", "kids", "", "Emergency   Fund"])).toEqual([
      "kids",
      "emergency fund",
    ]);
  });
});

describe("parseLabels", () => {
  it("splits a comma-separated line", () => {
    expect(parseLabels("Ethical, kids,, ")).toEqual(["ethical", "kids"]);
    expect(parseLabels("")).toEqual([]);
  });
});
