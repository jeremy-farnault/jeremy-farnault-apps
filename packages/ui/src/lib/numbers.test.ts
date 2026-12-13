import { describe, expect, it } from "vitest";
import { formatAmount, formatCompact, formatMoney, formatShare } from "./numbers";

describe("formatAmount", () => {
  it("fixes the decimals", () => {
    expect(formatAmount(1234.5)).toBe("1,234.50");
    expect(formatAmount(1234.5, 0)).toBe("1,235");
  });
});

describe("formatMoney", () => {
  it("rounds, prefixes the currency and signs negatives with a minus", () => {
    expect(formatMoney(1234.5, "SEK")).toBe("SEK 1,235");
    expect(formatMoney(-1234.5, "SEK")).toBe("−SEK 1,235");
    expect(formatMoney(12, "EUR", { signed: true })).toBe("+EUR 12");
    expect(formatMoney(0, "EUR", { signed: true })).toBe("EUR 0");
    expect(formatMoney(null, "SEK")).toBe("—");
  });
});

describe("formatCompact", () => {
  it("shortens thousands and millions", () => {
    expect(formatCompact(850)).toBe("850");
    expect(formatCompact(1500)).toBe("1.5k");
    expect(formatCompact(15_400)).toBe("15k");
    expect(formatCompact(-2_300_000)).toBe("-2.3M");
  });
});

describe("formatShare", () => {
  it("shows a share as a percentage", () => {
    expect(formatShare(0.256)).toBe("25.6%");
  });
});
