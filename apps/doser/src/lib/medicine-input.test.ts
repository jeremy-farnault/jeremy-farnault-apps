import { describe, expect, it } from "vitest";
import { isIsoDate, parseMedicineInput } from "./medicine-input";

const valid = {
  name: "  Pill  ",
  cycleStartDate: "2026-01-31",
  daysOff: 7,
  types: [{ name: " A ", color: "var(--red-400)", days: 21 }],
};

describe("parseMedicineInput", () => {
  it("trims and keeps a valid medicine", () => {
    expect(parseMedicineInput(valid)).toEqual({
      name: "Pill",
      cycleStartDate: "2026-01-31",
      daysOff: 7,
      types: [{ name: "A", color: "var(--red-400)", days: 21 }],
    });
  });

  it("refuses a pill type with no days", () => {
    expect(() =>
      parseMedicineInput({ ...valid, types: [{ name: null, color: "x", days: 0 }] })
    ).toThrow("Each pill type needs from 1 to 366 days");
  });

  it("refuses no pill types, a bad break or a bad date", () => {
    expect(() => parseMedicineInput({ ...valid, types: [] })).toThrow("Add at least one pill type");
    expect(() => parseMedicineInput({ ...valid, daysOff: -1 })).toThrow("Days off");
    expect(() => parseMedicineInput({ ...valid, daysOff: 1.5 })).toThrow("Days off");
    expect(() => parseMedicineInput({ ...valid, cycleStartDate: "2026-02-30" })).toThrow(
      "valid start date"
    );
    expect(() => parseMedicineInput({ ...valid, name: " " })).toThrow("Name is required");
  });
});

describe("isIsoDate", () => {
  it("accepts real dates only", () => {
    expect(isIsoDate("2024-02-29")).toBe(true);
    expect(isIsoDate("2026-02-29")).toBe(false);
    expect(isIsoDate("2026-1-01")).toBe(false);
  });
});
