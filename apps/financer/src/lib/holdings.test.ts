import { describe, expect, it } from "vitest";
import { accountValue } from "./holdings";

// USD-based rates, as the month rates are stored.
const rates = { USD: 1, SEK: 10, NZD: 2, EUR: 0.8 };

describe("accountValue", () => {
  it("sums holdings in several currencies into the account's currency", () => {
    const value = accountValue(
      [
        { value: "1000.00", currency: "SEK" },
        { value: "50", currency: "USD" },
        { value: 100, currency: "NZD" },
      ],
      "SEK",
      rates
    );
    expect(value).toBeCloseTo(1000 + 500 + 500);
  });

  it("converts into an account currency other than the holdings'", () => {
    expect(accountValue([{ value: 80, currency: "EUR" }], "USD", rates)).toBeCloseTo(100);
  });

  it("has no value in a month without holding values", () => {
    expect(accountValue([], "SEK", rates)).toBeNull();
  });

  it("is zero when every holding is worth zero", () => {
    expect(accountValue([{ value: "0.00", currency: "USD" }], "SEK", rates)).toBe(0);
  });

  it("adds a holding unconverted when its currency has no rate", () => {
    expect(
      accountValue(
        [
          { value: 100, currency: "JPY" },
          { value: 10, currency: "USD" },
        ],
        "SEK",
        rates
      )
    ).toBeCloseTo(100 + 100);
  });

  it("adds every holding unconverted when the month has no rates", () => {
    expect(
      accountValue(
        [
          { value: 100, currency: "NZD" },
          { value: 10, currency: "USD" },
        ],
        "SEK",
        {}
      )
    ).toBeCloseTo(110);
  });
});
