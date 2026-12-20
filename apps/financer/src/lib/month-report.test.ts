import { addMonths } from "@jf/ui/dates";
import { describe, expect, it } from "vitest";
import { buildMonthReport } from "./month-report";

// USD-based month rates, as stored: 10 SEK to the dollar.
const RATES = { USD: 1, SEK: 10 };

type Input = Parameters<typeof buildMonthReport>[0];

function input(overrides: Partial<Input> = {}): Input {
  return {
    spending: [],
    income: [],
    assets: [],
    monthRates: { "2026-10": RATES, "2026-11": RATES },
    homeCurrency: "SEK",
    ...overrides,
  };
}

const spent = (month: string, category: string, value: number, currency = "SEK") => ({
  month,
  category,
  value,
  currency,
});
const earned = (month: string, value: number) => ({
  month,
  sourceId: "salary",
  name: "Salary",
  value,
  currency: "SEK",
});
const held = (month: string, sourceId: string, value: number, currency = "SEK") => ({
  month,
  sourceId,
  value,
  currency,
  kind: "asset" as const,
  locked: false,
});

describe("buildMonthReport", () => {
  it("gives net worth, its change from last month and what was saved", () => {
    const report = buildMonthReport(
      input({
        income: [earned("2026-11", 30000)],
        spending: [spent("2026-11", "Rent", 10000)],
        assets: [held("2026-10", "isk", 100000), held("2026-11", "isk", 125000)],
      }),
      "2026-11",
      { isk: "ISK" }
    );
    expect(report.netWorth).toEqual({ value: 125000, change: 25000, saved: 20000 });
    expect(report.savingsRate).toBeCloseTo(2 / 3);
  });

  it("has no change without last month's net worth, and no rate without income", () => {
    const report = buildMonthReport(
      input({ spending: [spent("2026-11", "Rent", 10000)], assets: [held("2026-11", "isk", 1)] }),
      "2026-11",
      {}
    );
    expect(report.netWorth).toEqual({ value: 1, change: null, saved: null });
    expect(report.savingsRate).toBeNull();
  });

  it("converts into the home currency at the month's rates", () => {
    const report = buildMonthReport(
      input({ assets: [held("2026-10", "us", 100, "USD"), held("2026-11", "us", 110, "USD")] }),
      "2026-11",
      { us: "US account" }
    );
    expect(report.netWorth?.value).toBe(1100);
    expect(report.movers).toEqual([{ kind: "asset", name: "US account", change: 100 }]);
  });

  it("lists the month's categories, biggest first, with their average once there's history", () => {
    // Groceries at 1000 in each of the 12 months before (2025-11 to 2026-10).
    const history = Array.from({ length: 12 }, (_, i) =>
      spent(addMonths("2026-11", -1 - i), "Groceries", 1000)
    );
    const report = buildMonthReport(
      input({
        spending: [...history, spent("2026-11", "Groceries", 3000), spent("2026-11", "Rent", 9000)],
      }),
      "2026-11",
      {}
    );
    expect(report.categories.map((c) => c.category)).toEqual(["Rent", "Groceries"]);
    const groceries = report.categories.find((c) => c.category === "Groceries");
    expect(groceries?.amount).toBe(3000);
    expect(groceries?.average).toBe(1000);
    expect(groceries?.flagged).toBe(true);
  });

  it("ranks movers across assets and spending, ignoring sources not valued both months", () => {
    const report = buildMonthReport(
      input({
        assets: [
          held("2026-10", "isk", 100000),
          held("2026-11", "isk", 104000),
          held("2026-10", "savings", 50000),
          held("2026-11", "savings", 49000),
          held("2026-11", "new", 999999),
        ],
        spending: [
          spent("2026-10", "Travel", 0.01),
          spent("2026-10", "Rent", 9000),
          spent("2026-11", "Rent", 9000),
          spent("2026-11", "Travel", 12000),
        ],
      }),
      "2026-11",
      { isk: "ISK", savings: "Savings", new: "New" }
    );
    expect(report.movers.map((m) => [m.kind, m.name, Math.round(m.change)])).toEqual([
      ["spending", "Travel", 12000],
      ["asset", "ISK", 4000],
      ["asset", "Savings", -1000],
    ]);
  });
});
