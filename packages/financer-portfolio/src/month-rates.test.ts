import { describe, expect, it } from "vitest";
import { monthConverter } from "./month-rates";

// USD-based rates, as the month rates are stored.
const rates = {
  "2026-10": { USD: 1, SEK: 10, NZD: 2 },
  "2026-11": { USD: 1, SEK: 11, NZD: 1.6 },
};

describe("monthConverter", () => {
  const toSek = monthConverter(rates, "SEK");

  it("converts an amount at its own month's rates", () => {
    expect(toSek(100, "NZD", "2026-10")).toBeCloseTo(500);
    expect(toSek(100, "NZD", "2026-11")).toBeCloseTo(687.5);
  });

  it("reads amounts given as strings, as the database returns them", () => {
    expect(toSek("100.50", "USD", "2026-10")).toBeCloseTo(1005);
  });

  it("leaves an amount already in the home currency unchanged", () => {
    expect(toSek(1234.56, "SEK", "2026-11")).toBeCloseTo(1234.56);
  });

  it("leaves the amount unconverted when its month has no rates", () => {
    expect(toSek(100, "NZD", "2025-01")).toBe(100);
  });

  it("leaves the amount unconverted when a currency's rate is missing", () => {
    expect(toSek(100, "EUR", "2026-10")).toBe(100);
    expect(monthConverter(rates, "JPY")(100, "SEK", "2026-10")).toBe(100);
  });
});
