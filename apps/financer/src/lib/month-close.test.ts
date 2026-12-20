import type { ChecklistItem } from "@jf/financer-portfolio";
import { describe, expect, it } from "vitest";
import {
  type MonthCloseInput,
  buildMonthClose,
  defaultMonth,
  firstIncompleteStep,
  monthsToCheck,
} from "./month-close";

function input(overrides: Partial<MonthCloseInput> = {}): MonthCloseInput {
  return {
    month: "2026-11",
    spending: [{ category: "Groceries", currency: "SEK", value: 500 }],
    spendingLastMonth: [],
    income: { sources: [], thisMonth: [], lastMonth: [] },
    assetSources: [],
    assetEntries: { thisMonth: [], lastMonth: [] },
    checklist: [],
    ...overrides,
  };
}

const source = (id: string, kind: "asset" | "debt" | "holdings" = "asset") => ({
  id,
  name: id,
  currency: "SEK",
  kind,
});
const missing = (
  kind: ChecklistItem["kind"],
  id: string,
  dimension?: ChecklistItem["dimension"]
): ChecklistItem => ({
  kind,
  about: { type: "source", id, name: id },
  ...(dimension ? { dimension } : {}),
});

const stepOf = (close: ReturnType<typeof buildMonthClose>, id: string) => {
  const found = close.steps.find((s) => s.id === id);
  if (!found) throw new Error(`no step ${id}`);
  return found;
};

describe("buildMonthClose", () => {
  it("is complete when every step is done", () => {
    const close = buildMonthClose(input());
    expect(close.complete).toBe(true);
    expect(close.steps.map((s) => s.status)).toEqual(["done", "done", "done", "done", "done"]);
    expect(firstIncompleteStep(close)).toBeNull();
  });

  it("counts spending as done once anything is logged, with the totals so far", () => {
    const none = buildMonthClose(input({ spending: [] }));
    expect(stepOf(none, "spending").status).toBe("missing");
    expect(firstIncompleteStep(none)).toBe("spending");

    const some = buildMonthClose(
      input({
        spending: [
          { category: "Groceries", currency: "SEK", value: 300 },
          { category: "Groceries", currency: "SEK", value: 200 },
          { category: "Rent", currency: "SEK", value: 9000 },
        ],
      })
    );
    expect(stepOf(some, "spending").status).toBe("done");
    expect(some.spending.rows).toBe(3);
    expect(some.spending.totals).toEqual([
      { category: "Groceries", currency: "SEK", total: 500 },
      { category: "Rent", currency: "SEK", total: 9000 },
    ]);
  });

  const incomeSource = (id: string, hasEntries = true) => ({
    id,
    name: id,
    currency: "SEK",
    hasEntries,
  });

  it("expects the income sources paid last month, and new ones never paid", () => {
    const close = buildMonthClose(
      input({
        income: {
          sources: [incomeSource("salary"), incomeSource("bonus"), incomeSource("new-job", false)],
          thisMonth: [],
          lastMonth: [{ sourceId: "salary", value: 30000 }],
        },
      })
    );
    // The bonus wasn't paid last month: not expected, so not missing.
    expect(stepOf(close, "income").missing.map((i) => i.id)).toEqual(["salary", "new-job"]);
  });

  it("folds the income already entered into done, with its entries to correct", () => {
    const close = buildMonthClose(
      input({
        income: {
          sources: [incomeSource("mine"), incomeSource("hers")],
          thisMonth: [{ id: "e1", sourceId: "mine", value: 30000 }],
          lastMonth: [
            { sourceId: "mine", value: 29000 },
            { sourceId: "hers", value: 25000 },
          ],
        },
      })
    );
    const income = stepOf(close, "income");
    expect(income.missing.map((i) => i.id)).toEqual(["hers"]);
    expect(income.done).toEqual([
      { id: "mine", name: "mine", currency: "SEK", entries: [{ id: "e1", value: 30000 }] },
    ]);
  });

  it("gives last month's income per source, summing its entries", () => {
    const close = buildMonthClose(
      input({
        income: {
          sources: [incomeSource("salary"), incomeSource("rent-out")],
          thisMonth: [],
          lastMonth: [
            { sourceId: "salary", value: 30000 },
            { sourceId: "salary", value: 1500 },
          ],
        },
      })
    );
    expect(close.lastMonth.income).toEqual({ salary: 31500 });
    // No value last month: no placeholder.
    expect(close.lastMonth.income["rent-out"]).toBeUndefined();
  });

  it("gives last month's spending per category and currency", () => {
    const close = buildMonthClose(
      input({
        spendingLastMonth: [
          { category: "Rent", currency: "SEK", value: 9000 },
          { category: "Groceries", currency: "SEK", value: 400 },
          { category: "Groceries", currency: "SEK", value: 600 },
        ],
      })
    );
    expect(close.lastMonth.spending).toEqual([
      { category: "Groceries", currency: "SEK", total: 1000 },
      { category: "Rent", currency: "SEK", total: 9000 },
    ]);
  });

  it("lists single-value assets and debts without a value, and the filled ones as done", () => {
    const close = buildMonthClose(
      input({
        assetSources: [source("savings"), source("loan", "debt"), source("isk", "holdings")],
        checklist: [missing("sourceWithoutValue", "loan")],
      })
    );
    const assets = stepOf(close, "assets");
    expect(assets.status).toBe("missing");
    expect(assets.missing).toEqual([
      { id: "loan", name: "loan (owed)", detail: "No value", currency: "SEK" },
    ]);
    // An account with holdings belongs to the holdings step.
    expect(assets.done.map((i) => i.id)).toEqual(["savings"]);
  });

  it("shows debts as typed: last month's value and this month's entries read positive", () => {
    const close = buildMonthClose(
      input({
        assetSources: [source("savings"), source("loan", "debt")],
        assetEntries: {
          thisMonth: [{ id: "e1", sourceId: "loan", value: -120000 }],
          lastMonth: [
            { sourceId: "savings", value: 50000 },
            { sourceId: "loan", value: -125000 },
          ],
        },
        checklist: [missing("sourceWithoutValue", "savings")],
      })
    );
    expect(close.lastMonth.assets).toEqual({ savings: 50000, loan: 125000 });
    expect(stepOf(close, "assets").done).toEqual([
      {
        id: "loan",
        name: "loan (owed)",
        currency: "SEK",
        entries: [{ id: "e1", value: 120000 }],
      },
    ]);
  });

  it("lists accounts without holding values and sources without their flow", () => {
    const close = buildMonthClose(
      input({
        assetSources: [source("isk", "holdings"), source("ips", "holdings"), source("savings")],
        checklist: [missing("accountWithoutValues", "isk"), missing("flowMissing", "savings")],
      })
    );
    const holdings = stepOf(close, "holdings");
    expect(holdings.missing.map((i) => [i.id, i.detail])).toEqual([
      ["isk", "No holding values"],
      ["savings", "No net flow"],
    ]);
    expect(holdings.done.map((i) => i.id)).toEqual(["ips"]);
  });

  it("lists the checklist's tag items in the tags step", () => {
    const close = buildMonthClose(
      input({
        checklist: [
          missing("untagged", "fund", "assetClass"),
          missing("splitNotComplete", "fund", "region"),
          missing("regionUnsplit", "etf", "region"),
        ],
      })
    );
    expect(stepOf(close, "tags").missing.map((i) => i.detail)).toEqual([
      "No asset class",
      "region split not at 100%",
      "Region left global",
    ]);
    expect(close.complete).toBe(false);
    expect(firstIncompleteStep(close)).toBe("tags");
  });
});

describe("gaps", () => {
  it("lists everything still missing with its step, in step order", () => {
    const close = buildMonthClose(
      input({
        spending: [],
        assetSources: [source("loan", "debt")],
        checklist: [missing("sourceWithoutValue", "loan"), missing("untagged", "fund", "region")],
      })
    );
    expect(close.gaps.map((g) => [g.step, g.id])).toEqual([
      ["spending", "spending"],
      ["assets", "loan"],
      ["tags", "fund"],
    ]);
    expect(buildMonthClose(input()).gaps).toEqual([]);
  });
});

describe("defaultMonth", () => {
  it("opens on the oldest incomplete month", () => {
    expect(defaultMonth({ "2026-09": true, "2026-10": false, "2026-11": false }, "2026-12")).toBe(
      "2026-10"
    );
  });

  it("falls back to last month when every month checked is complete", () => {
    expect(defaultMonth({ "2026-10": true, "2026-11": true }, "2026-12")).toBe("2026-11");
  });

  it("never picks the current month, which is still running", () => {
    expect(defaultMonth({ "2026-12": false }, "2026-12")).toBe("2026-11");
  });

  it("checks the three months before the current one", () => {
    expect(monthsToCheck("2027-01")).toEqual(["2026-10", "2026-11", "2026-12"]);
  });
});
