import { describe, expect, it } from "vitest";
import type { MonthlyTotals } from "./queries";
import {
  buildAssetSeries,
  buildDetailSeries,
  colorsForSources,
  convertIncomeRows,
  convertSpendingRows,
  last12Months,
} from "./view-data";

const rates = { SEK: 10, EUR: 1 };

describe("convertIncomeRows", () => {
  it("converts to the home currency and keeps sources apart by id, A→Z", () => {
    const rows = convertIncomeRows(
      [
        { sourceId: "b", name: "Salary", currency: "EUR", total: 100 },
        { sourceId: "a", name: "Bonus", currency: "SEK", total: 50 },
        { sourceId: "c", name: "Salary", currency: "SEK", total: 20 },
      ],
      rates,
      "SEK"
    );
    expect(rows).toEqual([
      { sourceId: "a", name: "Bonus", currency: "SEK", total: 50 },
      { sourceId: "b", name: "Salary", currency: "SEK", total: 1000 },
      { sourceId: "c", name: "Salary", currency: "SEK", total: 20 },
    ]);
  });

  it("leaves a total unconverted when a rate is missing", () => {
    expect(
      convertIncomeRows([{ sourceId: "a", name: "A", currency: "JPY", total: 7 }], rates, "SEK")
    ).toEqual([{ sourceId: "a", name: "A", currency: "SEK", total: 7 }]);
  });
});

describe("convertSpendingRows", () => {
  it("merges a category's currencies into one home-currency total", () => {
    expect(
      convertSpendingRows(
        [
          { category: "Food", currency: "EUR", total: 1 },
          { category: "Food", currency: "SEK", total: 5 },
          { category: "Bills", currency: "SEK", total: 3 },
        ],
        rates,
        "SEK"
      )
    ).toEqual([
      { category: "Bills", currency: "SEK", total: 3 },
      { category: "Food", currency: "SEK", total: 15 },
    ]);
  });
});

describe("buildDetailSeries", () => {
  const month = (m: string, income: Record<string, number>): MonthlyTotals => ({
    month: m,
    spending: 0,
    assets: {},
    debts: {},
    income,
    spendingByCategory: {},
  });

  it("gives one series per key, named and sorted by name, with gaps as null", () => {
    const names: Record<string, string> = { x: "Salary", y: "Bonus" };
    const series = buildDetailSeries(
      [month("2026-01", { x: 1 }), month("2026-02", { x: 2, y: 3 })],
      (m) => m.income,
      (key) => `colour-${key}`,
      (key) => names[key] ?? key
    );
    expect(series).toEqual([
      { name: "Bonus", color: "colour-y", values: [null, 3] },
      { name: "Salary", color: "colour-x", values: [1, 2] },
    ]);
  });
});

describe("buildAssetSeries", () => {
  const month = (
    m: string,
    assets: Record<string, number>,
    debts: Record<string, number> = {}
  ): MonthlyTotals => ({
    month: m,
    spending: 0,
    assets,
    debts,
    income: {},
    spendingByCategory: {},
  });
  const names: Record<string, string> = { h: "House", l: "Loan" };

  it("adds each debt after the owned sources, as a positive amount owed", () => {
    const series = buildAssetSeries(
      [month("2026-01", { h: 300 }, { l: -120 }), month("2026-02", { h: 310 }, { l: -100 })],
      (id) => `colour-${id}`,
      (id) => names[id] ?? id
    );
    expect(series).toEqual([
      { name: "House", color: "colour-h", values: [300, 310] },
      { name: "Loan (owed)", color: "colour-l", values: [120, 100] },
    ]);
  });

  it("is the owned sources alone when there are no debts", () => {
    const series = buildAssetSeries(
      [month("2026-01", { h: 300 })],
      (id) => `colour-${id}`,
      (id) => names[id] ?? id
    );
    expect(series).toEqual([{ name: "House", color: "colour-h", values: [300] }]);
  });
});

describe("colorsForSources", () => {
  it("uses a source's own colour, else the palette by position", () => {
    expect(
      colorsForSources(
        [
          { id: "a", color: "red" },
          { id: "b", color: null },
        ],
        ["p0", "p1"]
      )
    ).toEqual({ a: "red", b: "p1" });
  });
});

describe("last12Months", () => {
  it("ends on the month, oldest first", () => {
    const months = last12Months("2026-03");
    expect(months).toHaveLength(12);
    expect(months[0]).toBe("2025-04");
    expect(months[11]).toBe("2026-03");
  });
});
