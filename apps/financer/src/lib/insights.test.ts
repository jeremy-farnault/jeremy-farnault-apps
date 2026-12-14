import { describe, expect, it } from "vitest";
import { type InsightsInput, buildInsights } from "./insights";

// USD-based month rates, as stored: 10 SEK and 2 NZD to the dollar, so 1 NZD = 5 SEK.
const RATES = { USD: 1, SEK: 10, NZD: 2 };

function input(overrides: Partial<InsightsInput> = {}): InsightsInput {
  return {
    spending: [],
    income: [],
    assets: [],
    monthRates: {},
    homeCurrency: "SEK",
    range: "12m",
    currentMonth: "2026-11",
    ...overrides,
  };
}

const spent = (month: string, value: number, currency = "SEK") => ({
  month,
  category: "Groceries",
  value: value.toFixed(2),
  currency,
});
const earned = (month: string, value: number, currency = "SEK", name = "Salary") => ({
  month,
  sourceId: name.toLowerCase(),
  name,
  value: value.toFixed(2),
  currency,
});
const held = (month: string, value: number, { locked = false, currency = "SEK" } = {}) => ({
  month,
  sourceId: locked ? "pension" : "nordnet",
  value: value.toFixed(2),
  currency,
  kind: "asset" as const,
  locked,
});
// A debt as stored: a positive amount owed becomes a negative value.
const owed = (month: string, value: number, { currency = "SEK" } = {}) => ({
  month,
  sourceId: "mortgage",
  value: (-value).toFixed(2),
  currency,
  kind: "debt" as const,
  locked: false,
});

describe("buildInsights: ranges", () => {
  it("covers the 12 months up to the current one", () => {
    const { months } = buildInsights(input());
    expect(months).toHaveLength(12);
    expect(months[0]).toBe("2025-12");
    expect(months[11]).toBe("2026-11");
  });

  it("covers this year so far", () => {
    const { months } = buildInsights(input({ range: "ytd" }));
    expect(months[0]).toBe("2026-01");
    expect(months).toHaveLength(11);
  });

  it("covers all time from the earliest month with any data", () => {
    const { months } = buildInsights(
      input({ range: "all", assets: [held("2024-03", 1000)], spending: [spent("2025-01", 10)] })
    );
    expect(months[0]).toBe("2024-03");
    expect(months[months.length - 1]).toBe("2026-11");
  });

  it("covers just the current month when there's no data at all", () => {
    expect(buildInsights(input({ range: "all" })).months).toEqual(["2026-11"]);
  });
});

describe("buildInsights: savings rate", () => {
  it("is (income − spending) ÷ income for each month", () => {
    const result = buildInsights(
      input({ income: [earned("2026-11", 40000)], spending: [spent("2026-11", 30000)] })
    ).savingsRate;
    if (result.status !== "ready") throw new Error(result.reason);
    const november = result.points.find((p) => p.month === "2026-11");
    expect(november?.rate).toBeCloseTo(0.25);
  });

  it("converts each month at its own rates before dividing", () => {
    // 1000 NZD earned at 5 SEK each = 5000 SEK; 4000 SEK spent: 20% kept.
    const result = buildInsights(
      input({
        monthRates: { "2026-11": RATES },
        income: [earned("2026-11", 1000, "NZD")],
        spending: [spent("2026-11", 4000)],
      })
    ).savingsRate;
    if (result.status !== "ready") throw new Error(result.reason);
    expect(result.points.at(-1)?.rate).toBeCloseTo(0.2);
  });

  it("skips months missing income or spending, rather than showing 0% or 100%", () => {
    const result = buildInsights(
      input({
        income: [earned("2026-09", 40000), earned("2026-10", 40000)],
        spending: [spent("2026-09", 20000), spent("2026-11", 5000)],
      })
    ).savingsRate;
    if (result.status !== "ready") throw new Error(result.reason);
    const rate = (month: string) => result.points.find((p) => p.month === month)?.rate;
    expect(rate("2026-09")).toBeCloseTo(0.5);
    expect(rate("2026-10")).toBeNull(); // no spending logged
    expect(rate("2026-11")).toBeNull(); // no income logged
  });

  it("averages the rates over the month and the 11 before, skipped months left out", () => {
    const result = buildInsights(
      input({
        income: [earned("2025-12", 100), earned("2026-10", 100), earned("2026-11", 100)],
        spending: [spent("2025-12", 90), spent("2026-10", 50), spent("2026-11", 70)],
      })
    ).savingsRate;
    if (result.status !== "ready") throw new Error(result.reason);
    // November's window (Dec 2025 – Nov 2026): 10%, 50% and 30%.
    expect(result.points.at(-1)?.average).toBeCloseTo(0.3);
  });

  it("reads months before the range for the average", () => {
    const result = buildInsights(
      input({
        range: "ytd",
        income: [earned("2025-12", 100), earned("2026-01", 100)],
        spending: [spent("2025-12", 0), spent("2026-01", 50)],
      })
    ).savingsRate;
    if (result.status !== "ready") throw new Error(result.reason);
    expect(result.points[0]?.average).toBeCloseTo(0.75); // 100% in December, 50% in January
  });

  it("waits for a month with both income and spending", () => {
    const result = buildInsights(input({ income: [earned("2026-11", 100)] })).savingsRate;
    expect(result.status).toBe("waiting");
  });
});

describe("buildInsights: runway", () => {
  it("is usable assets ÷ average monthly spending", () => {
    const result = buildInsights(
      input({
        assets: [held("2026-11", 120000)],
        spending: [spent("2026-10", 18000), spent("2026-11", 22000)],
      })
    ).runway;
    if (result.status !== "ready") throw new Error(result.reason);
    expect(result.monthlySpending).toBeCloseTo(20000);
    expect(result.months).toBeCloseTo(6);
  });

  it("leaves out debts: a mortgage doesn't shorten how long the cash lasts", () => {
    const result = buildInsights(
      input({
        assets: [
          held("2026-11", 60000),
          held("2026-11", 500000, { locked: true }),
          owed("2026-11", 2000000),
        ],
        spending: [spent("2026-11", 10000)],
      })
    ).runway;
    if (result.status !== "ready") throw new Error(result.reason);
    expect(result.usableAssets).toBeCloseTo(60000);
    expect(result.months).toBeCloseTo(6);
  });

  it("leaves out sources locked until retirement", () => {
    const result = buildInsights(
      input({
        assets: [held("2026-11", 60000), held("2026-11", 500000, { locked: true })],
        spending: [spent("2026-11", 10000)],
      })
    ).runway;
    if (result.status !== "ready") throw new Error(result.reason);
    expect(result.usableAssets).toBeCloseTo(60000);
    expect(result.months).toBeCloseTo(6);
  });

  it("uses the latest month with asset values, when the current one isn't logged yet", () => {
    const result = buildInsights(
      input({
        assets: [held("2026-09", 30000), held("2026-10", 40000)],
        spending: [spent("2026-10", 10000)],
      })
    ).runway;
    if (result.status !== "ready") throw new Error(result.reason);
    expect(result.assetsMonth).toBe("2026-10");
    expect(result.months).toBeCloseTo(4);
  });

  it("averages spending over the 12 months up to the last one logged", () => {
    const spending = [spent("2025-10", 99999), spent("2025-11", 10000), spent("2026-10", 30000)];
    const result = buildInsights(input({ assets: [held("2026-11", 40000)], spending })).runway;
    if (result.status !== "ready") throw new Error(result.reason);
    // October 2025 falls outside the 12 months ending October 2026.
    expect(result.monthlySpending).toBeCloseTo(20000);
  });

  it("converts assets at their own month's rates", () => {
    const result = buildInsights(
      input({
        monthRates: { "2026-11": RATES },
        assets: [held("2026-11", 2000, { currency: "NZD" })],
        spending: [spent("2026-11", 5000)],
      })
    ).runway;
    if (result.status !== "ready") throw new Error(result.reason);
    expect(result.months).toBeCloseTo(2); // 2000 NZD = 10 000 SEK
  });

  it("waits for an asset value", () => {
    expect(buildInsights(input({ spending: [spent("2026-11", 100)] })).runway.status).toBe(
      "waiting"
    );
  });

  it("waits for a month of spending", () => {
    expect(buildInsights(input({ assets: [held("2026-11", 100)] })).runway.status).toBe("waiting");
  });
});

describe("buildInsights: net worth", () => {
  it("is every asset logged that month, locked ones included", () => {
    const result = buildInsights(
      input({ assets: [held("2026-11", 100000), held("2026-11", 400000, { locked: true })] })
    ).netWorth;
    if (result.status !== "ready") throw new Error(result.reason);
    expect(result.points.at(-1)?.netWorth).toBeCloseTo(500000);
  });

  it("subtracts what's owed", () => {
    const result = buildInsights(
      input({ assets: [held("2026-11", 500000), owed("2026-11", 200000)] })
    ).netWorth;
    if (result.status !== "ready") throw new Error(result.reason);
    expect(result.points.at(-1)?.netWorth).toBeCloseTo(300000);
  });

  it("counts a month where only a debt was logged", () => {
    const result = buildInsights(
      input({ assets: [held("2026-10", 100000), owed("2026-11", 40000)] })
    ).netWorth;
    if (result.status !== "ready") throw new Error(result.reason);
    expect(result.points.at(-1)?.netWorth).toBeCloseTo(-40000);
  });

  it("splits each month's change into what was saved and everything else, adding up", () => {
    const result = buildInsights(
      input({
        assets: [held("2026-10", 100000), held("2026-11", 112000)],
        income: [earned("2026-11", 40000)],
        spending: [spent("2026-11", 30000)],
      })
    ).netWorth;
    if (result.status !== "ready") throw new Error(result.reason);
    const november = result.points.at(-1);
    expect(november?.saved).toBeCloseTo(10000);
    expect(november?.other).toBeCloseTo(2000);
    expect((november?.saved ?? 0) + (november?.other ?? 0)).toBeCloseTo(12000);
  });

  it("puts a fall in markets or currency in the second part, even after saving", () => {
    const result = buildInsights(
      input({
        assets: [held("2026-10", 100000), held("2026-11", 95000)],
        income: [earned("2026-11", 20000)],
        spending: [spent("2026-11", 10000)],
      })
    ).netWorth;
    if (result.status !== "ready") throw new Error(result.reason);
    expect(result.points.at(-1)?.other).toBeCloseTo(-15000);
  });

  it("counts unlogged income or spending as 0 in what was saved", () => {
    const result = buildInsights(
      input({
        assets: [held("2026-10", 100000), held("2026-11", 101000)],
        spending: [spent("2026-11", 4000)],
      })
    ).netWorth;
    if (result.status !== "ready") throw new Error(result.reason);
    expect(result.points.at(-1)?.saved).toBeCloseTo(-4000);
    expect(result.points.at(-1)?.other).toBeCloseTo(5000);
  });

  it("reads the month before the range for the first month's split", () => {
    const result = buildInsights(
      input({ range: "ytd", assets: [held("2025-12", 100000), held("2026-01", 103000)] })
    ).netWorth;
    if (result.status !== "ready") throw new Error(result.reason);
    expect(result.points[0]?.other).toBeCloseTo(3000);
  });

  it("has no split when the month before has no net worth", () => {
    const result = buildInsights(input({ assets: [held("2026-11", 100000)] })).netWorth;
    if (result.status !== "ready") throw new Error(result.reason);
    expect(result.points.at(-1)?.netWorth).toBeCloseTo(100000);
    expect(result.points.at(-1)?.saved).toBeNull();
  });

  it("converts each month at its own rates", () => {
    const result = buildInsights(
      input({
        monthRates: { "2026-10": RATES, "2026-11": { USD: 1, SEK: 10, NZD: 2.5 } },
        assets: [
          held("2026-10", 1000, { currency: "NZD" }),
          held("2026-11", 1000, { currency: "NZD" }),
        ],
      })
    ).netWorth;
    if (result.status !== "ready") throw new Error(result.reason);
    // 5000 SEK, then 4000 SEK: the NZD fell, nothing was saved.
    expect(result.points.at(-1)?.other).toBeCloseTo(-1000);
  });

  it("waits for an asset value", () => {
    expect(buildInsights(input({ spending: [spent("2026-11", 100)] })).netWorth.status).toBe(
      "waiting"
    );
  });
});

describe("buildInsights: category trends", () => {
  const groceries = (month: string, value: number) => ({ ...spent(month, value) });
  const restaurant = (month: string, value: number) => ({
    ...spent(month, value),
    category: "Restaurant",
  });
  const history = ["2026-07", "2026-08", "2026-09", "2026-10"].map((m) => groceries(m, 3000));

  function trendOf(spending: InsightsInput["spending"], category = "Groceries") {
    const result = buildInsights(input({ spending })).categoryTrends;
    if (result.status !== "ready") throw new Error(result.reason);
    const trend = result.categories.find((c) => c.category === category);
    if (!trend) throw new Error(`no ${category}`);
    return trend;
  }

  it("compares each month with the category's average over the 12 months before", () => {
    const november = trendOf([...history, groceries("2026-11", 4000)]).points.at(-1);
    expect(november?.average).toBeCloseTo(3000);
    expect(november?.amount).toBeCloseTo(4000);
  });

  it("flags a month more than 25% and at least 500 above the average", () => {
    expect(trendOf([...history, groceries("2026-11", 4000)]).points.at(-1)?.flagged).toBe(true);
  });

  it("doesn't flag a small category that's far above its average in percent only", () => {
    const small = ["2026-07", "2026-08", "2026-09", "2026-10"].map((m) => groceries(m, 100));
    const trend = trendOf([...small, groceries("2026-11", 400)]);
    expect(trend.points.at(-1)?.flagged).toBe(false); // +300%, but only 300 over
  });

  it("doesn't flag a big category that's 500 over but less than 25% above", () => {
    const big = ["2026-07", "2026-08", "2026-09", "2026-10"].map((m) => groceries(m, 10000));
    expect(trendOf([...big, groceries("2026-11", 11000)]).points.at(-1)?.flagged).toBe(false);
  });

  it("counts a month with spending but none in the category as 0", () => {
    const trend = trendOf(
      [...history, restaurant("2026-11", 800), groceries("2026-12", 0)],
      "Restaurant"
    );
    expect(trend.points.find((p) => p.month === "2026-10")?.amount).toBe(0);
  });

  it("has no amount in a month without any spending logged", () => {
    expect(trendOf(history).points.at(-1)?.amount).toBeNull();
  });

  it("needs 3 months before a month to average them", () => {
    const short = [
      groceries("2026-09", 1000),
      groceries("2026-10", 1000),
      groceries("2026-11", 5000),
    ];
    const november = trendOf(short).points.at(-1);
    expect(november?.average).toBeNull();
    expect(november?.flagged).toBe(false);
  });

  it("puts drifting categories first", () => {
    const result = buildInsights(
      input({
        spending: [
          ...history.map((r) => ({ ...r, value: "9000.00" })),
          groceries("2026-11", 9000),
          ...["2026-07", "2026-08", "2026-09", "2026-10"].map((m) => restaurant(m, 800)),
          restaurant("2026-11", 2000),
        ],
      })
    ).categoryTrends;
    if (result.status !== "ready") throw new Error(result.reason);
    expect(result.categories.map((c) => c.category)).toEqual(["Restaurant", "Groceries"]);
    expect(result.categories[0]?.flaggedMonths).toBe(1);
  });

  it("takes the thresholds it's given", () => {
    const result = buildInsights(
      input({
        spending: [...history, groceries("2026-11", 3400)],
        drift: { percent: 0.1, minimum: 300, minMonths: 3 },
      })
    ).categoryTrends;
    if (result.status !== "ready") throw new Error(result.reason);
    expect(result.categories[0]?.points.at(-1)?.flagged).toBe(true);
  });

  it("waits for spending in the range", () => {
    expect(buildInsights(input()).categoryTrends.status).toBe("waiting");
  });
});

describe("buildInsights: FI progress", () => {
  const twelveMonths = Array.from(
    { length: 12 },
    (_, i) => `${i < 1 ? "2025" : "2026"}-${String(i < 1 ? 12 : i).padStart(2, "0")}`
  );

  function fiOf(overrides: Partial<InsightsInput>) {
    const result = buildInsights(input(overrides)).fiProgress;
    if (result.status !== "ready") throw new Error(result.reason);
    return result;
  }

  it("is a year of spending ÷ the withdrawal rate: 25× at 4%", () => {
    const fi = fiOf({
      assets: [held("2026-11", 100000)],
      spending: twelveMonths.map((m) => spent(m, 20000)),
    });
    expect(fi.fiNumber).toBeCloseTo(6000000);
    expect(fi.withdrawalRate).toBe(0.04);
  });

  it("takes the withdrawal rate it's given", () => {
    const fi = fiOf({
      assets: [held("2026-11", 100000)],
      spending: [spent("2026-11", 10000)],
      fi: { withdrawalRate: 0.03, realReturn: 0.05 },
    });
    expect(fi.fiNumber).toBeCloseTo(4000000);
  });

  it("measures progress from net worth, debts subtracted", () => {
    const fi = fiOf({
      assets: [held("2026-11", 400000), owed("2026-11", 100000)],
      spending: [spent("2026-11", 10000)],
    });
    expect(fi.netWorth).toBeCloseTo(300000);
    expect(fi.progress).toBeCloseTo(300000 / 3000000);
  });

  it("counts locked sources in the progress", () => {
    const fi = fiOf({
      assets: [held("2026-11", 100000), held("2026-11", 200000, { locked: true })],
      spending: [spent("2026-11", 10000)],
    });
    expect(fi.netWorth).toBeCloseTo(300000);
    expect(fi.progress).toBeCloseTo(300000 / 3000000);
  });

  it("projects the years to FI from today's net worth and the yearly savings", () => {
    // Hand-checked at a 0% return: 5000 a month spent makes an FI number of 1 500 000;
    // 8500 a month saved is 102 000 a year, so 1 000 000 passes it in year 5 (1 510 000).
    const fi = fiOf({
      assets: [held("2026-11", 1000000)],
      income: twelveMonths.map((m) => earned(m, 13500)),
      spending: twelveMonths.map((m) => spent(m, 5000)),
      fi: { withdrawalRate: 0.04, realReturn: 0 },
    });
    expect(fi.fiNumber).toBeCloseTo(1500000);
    expect(fi.yearlySavings).toBeCloseTo(102000);
    expect(fi.yearsToFi).toBe(5);
    expect(fi.path[4]?.value).toBeCloseTo(1408000);
    expect(fi.path.at(-1)?.year).toBe(5);
  });

  it("grows the path at the real return", () => {
    const fi = fiOf({
      assets: [held("2026-11", 100000)],
      spending: [spent("2026-11", 100000)],
      fi: { withdrawalRate: 0.04, realReturn: 0.1 },
    });
    expect(fi.path[1]?.value).toBeCloseTo(110000);
    expect(fi.path[2]?.value).toBeCloseTo(121000);
  });

  it("is 0 years when the FI number is already reached", () => {
    const fi = fiOf({ assets: [held("2026-11", 5000000)], spending: [spent("2026-11", 10000)] });
    expect(fi.yearsToFi).toBe(0);
    expect(fi.path).toHaveLength(1);
  });

  it("stops at 50 years when the projection doesn't get there", () => {
    const fi = fiOf({
      assets: [held("2026-11", 1000)],
      spending: [spent("2026-11", 30000)],
      income: [earned("2026-11", 30000)],
      fi: { withdrawalRate: 0.04, realReturn: 0 },
    });
    expect(fi.yearsToFi).toBeNull();
    expect(fi.path.at(-1)?.year).toBe(50);
  });

  it("waits for assets and for spending", () => {
    expect(buildInsights(input({ spending: [spent("2026-11", 1)] })).fiProgress.status).toBe(
      "waiting"
    );
    expect(buildInsights(input({ assets: [held("2026-11", 1)] })).fiProgress.status).toBe(
      "waiting"
    );
  });
});

describe("buildInsights: heatmap", () => {
  const restaurant = (month: string, value: number) => ({
    ...spent(month, value),
    category: "Restaurant",
  });

  function heatmapOf(spending: InsightsInput["spending"]) {
    const result = buildInsights(input({ spending })).heatmap;
    if (result.status !== "ready") throw new Error(result.reason);
    return result.rows;
  }

  it("scales each category to its own range over the months shown", () => {
    const rows = heatmapOf([
      spent("2026-09", 3000),
      spent("2026-10", 4000),
      spent("2026-11", 5000),
      restaurant("2026-09", 100),
      restaurant("2026-10", 300),
      restaurant("2026-11", 200),
    ]);
    const intensities = (category: string) =>
      rows
        .find((r) => r.category === category)
        ?.cells.filter((c) => c.month >= "2026-09")
        .map((c) => c.intensity);
    expect(intensities("Groceries")).toEqual([0, 0.5, 1]);
    expect(intensities("Restaurant")).toEqual([0, 1, 0.5]);
  });

  it("orders categories by total spent, biggest first", () => {
    const rows = heatmapOf([restaurant("2026-11", 100), spent("2026-11", 3000)]);
    expect(rows.map((r) => r.category)).toEqual(["Groceries", "Restaurant"]);
  });

  it("counts 0 in a month with spending but none in the category, and nothing without any", () => {
    const rows = heatmapOf([spent("2026-10", 3000), restaurant("2026-11", 100)]);
    const groceries = rows.find((r) => r.category === "Groceries");
    expect(groceries?.cells.find((c) => c.month === "2026-11")).toMatchObject({
      amount: 0,
      intensity: 0,
    });
    expect(groceries?.cells.find((c) => c.month === "2026-09")).toMatchObject({
      amount: null,
      intensity: null,
    });
  });

  it("shows a category spent only once at full intensity", () => {
    const rows = heatmapOf([spent("2026-11", 3000)]);
    expect(rows[0]?.cells.at(-1)?.intensity).toBe(1);
  });

  it("waits for spending in the range", () => {
    expect(buildInsights(input()).heatmap.status).toBe("waiting");
  });
});

describe("buildInsights: year over year", () => {
  function yoyOf(spending: InsightsInput["spending"]) {
    const result = buildInsights(input({ spending })).yearOverYear;
    if (result.status !== "ready") throw new Error(result.reason);
    return result;
  }

  it("puts each month beside the same month a year earlier", () => {
    const yoy = yoyOf([spent("2025-11", 18000), spent("2026-11", 20000)]);
    expect(yoy.points.at(-1)).toEqual({ month: "2026-11", thisYear: 20000, lastYear: 18000 });
  });

  it("totals only the months with spending in both years", () => {
    const yoy = yoyOf([
      spent("2025-10", 10000),
      spent("2025-11", 18000),
      spent("2026-11", 20000),
      spent("2026-09", 5000), // no September 2025
    ]);
    expect(yoy.totals).toEqual({ thisYear: 20000, lastYear: 18000, months: 1 });
    expect(yoy.points.find((p) => p.month === "2026-10")).toMatchObject({
      thisYear: null,
      lastYear: 10000,
    });
  });

  it("says when it'll be ready, a year after the first month of spending", () => {
    const result = buildInsights(input({ spending: [spent("2026-03", 100)] })).yearOverYear;
    expect(result).toEqual({
      status: "waiting",
      reason: "Year over year needs 2 years of data: back from March 2027.",
    });
  });

  it("waits without any spending", () => {
    expect(buildInsights(input()).yearOverYear.status).toBe("waiting");
  });
});

describe("buildInsights: currency exposure", () => {
  function exposureOf(overrides: Partial<InsightsInput>) {
    const result = buildInsights(input(overrides)).currencyExposure;
    if (result.status !== "ready") throw new Error(result.reason);
    return result;
  }

  it("groups assets by their currency, in the home currency", () => {
    const exposure = exposureOf({
      monthRates: { "2026-11": RATES },
      assets: [held("2026-11", 100000), held("2026-11", 1000, { currency: "NZD" })],
    });
    expect(exposure.points.at(-1)?.byCurrency).toEqual({ SEK: 100000, NZD: 5000 });
    expect(exposure.currencies).toEqual(["SEK", "NZD"]);
  });

  it("shows what's owned only: a loan isn't a negative currency", () => {
    const exposure = exposureOf({
      monthRates: { "2026-10": RATES, "2026-11": { USD: 1, SEK: 10, NZD: 2.5 } },
      assets: [
        held("2026-10", 100000),
        owed("2026-10", 1000, { currency: "NZD" }),
        held("2026-11", 100000),
        owed("2026-11", 1000, { currency: "NZD" }),
      ],
    });
    expect(exposure.points.at(-1)?.byCurrency).toEqual({ SEK: 100000 });
    expect(exposure.currencies).toEqual(["SEK"]);
    expect(exposure.points.at(-1)?.fxEffect).toBeCloseTo(0);
  });

  it("waits when only debts are logged", () => {
    expect(buildInsights(input({ assets: [owed("2026-11", 1000)] })).currencyExposure.status).toBe(
      "waiting"
    );
  });

  it("puts a rate change with unchanged values down to exchange rates only", () => {
    // 1000 NZD both months: 5000 SEK in October, 4000 SEK in November.
    const exposure = exposureOf({
      monthRates: { "2026-10": RATES, "2026-11": { USD: 1, SEK: 10, NZD: 2.5 } },
      assets: [
        held("2026-10", 1000, { currency: "NZD" }),
        held("2026-11", 1000, { currency: "NZD" }),
      ],
    });
    expect(exposure.points.at(-1)?.fxEffect).toBeCloseTo(-1000);
  });

  it("leaves what changed in the asset's own currency out of the exchange-rate effect", () => {
    const exposure = exposureOf({
      monthRates: { "2026-10": RATES, "2026-11": RATES },
      assets: [
        held("2026-10", 1000, { currency: "NZD" }),
        held("2026-11", 1500, { currency: "NZD" }),
      ],
    });
    expect(exposure.points.at(-1)?.fxEffect).toBeCloseTo(0);
  });

  it("gives home-currency sources no exchange-rate effect", () => {
    const exposure = exposureOf({
      monthRates: { "2026-10": RATES, "2026-11": { USD: 1, SEK: 12, NZD: 2 } },
      assets: [held("2026-10", 50000), held("2026-11", 50000)],
    });
    expect(exposure.points.at(-1)?.fxEffect).toBeCloseTo(0);
  });

  it("has no effect without last month's assets", () => {
    const exposure = exposureOf({ assets: [held("2026-11", 1000)] });
    expect(exposure.points.at(-1)?.fxEffect).toBeNull();
  });

  it("waits for an asset value", () => {
    expect(buildInsights(input()).currencyExposure.status).toBe("waiting");
  });
});

describe("buildInsights: money flow", () => {
  function flowOf(overrides: Partial<InsightsInput>) {
    const result = buildInsights(input(overrides)).moneyFlow;
    if (result.status !== "ready") throw new Error(result.reason);
    return result;
  }

  it("sums the range's income by source and spending by category, biggest first", () => {
    const flow = flowOf({
      income: [
        earned("2026-10", 40000),
        earned("2026-11", 40000),
        earned("2026-11", 5000, "SEK", "Freelance"),
      ],
      spending: [spent("2026-11", 20000), { ...spent("2026-11", 30000), category: "Housing" }],
    });
    expect(flow.sources).toEqual([
      { name: "Salary", amount: 80000 },
      { name: "Freelance", amount: 5000 },
    ]);
    expect(flow.categories.map((c) => c.name)).toEqual(["Housing", "Groceries"]);
  });

  it("keeps two sources with the same name apart", () => {
    const flow = flowOf({
      income: [earned("2026-11", 40000), { ...earned("2026-11", 5000), sourceId: "second-salary" }],
    });
    expect(flow.sources).toEqual([
      { name: "Salary", amount: 40000 },
      { name: "Salary", amount: 5000 },
    ]);
  });

  it("balances: income = spending + saved", () => {
    const flow = flowOf({
      income: [earned("2026-11", 40000)],
      spending: [spent("2026-11", 30000)],
    });
    expect(flow.saved).toBeCloseTo(10000);
    expect(flow.fromSavings).toBe(0);
    expect(flow.total).toBeCloseTo(40000);
  });

  it("draws the gap from savings when spending beat income", () => {
    const flow = flowOf({
      income: [earned("2026-11", 20000)],
      spending: [spent("2026-11", 26000)],
    });
    expect(flow.fromSavings).toBeCloseTo(6000);
    expect(flow.saved).toBe(0);
    expect(flow.total).toBeCloseTo(26000);
  });

  it("only counts the months in the range", () => {
    const flow = flowOf({
      range: "ytd",
      income: [earned("2025-12", 99999), earned("2026-01", 40000)],
      spending: [spent("2026-01", 10000)],
    });
    expect(flow.sources[0]?.amount).toBeCloseTo(40000);
  });

  it("converts each entry at its own month's rates", () => {
    const flow = flowOf({
      monthRates: { "2026-11": RATES },
      income: [earned("2026-11", 1000, "NZD")],
    });
    expect(flow.sources[0]?.amount).toBeCloseTo(5000);
  });

  it("waits without income or spending in the range", () => {
    expect(buildInsights(input()).moneyFlow.status).toBe("waiting");
  });
});

describe("buildInsights: inflation-adjusted", () => {
  function inflationOf(overrides: Partial<InsightsInput>) {
    const result = buildInsights(input(overrides)).inflation;
    if (result.status !== "ready") throw new Error(result.reason);
    return result;
  }

  it("puts every month in the money of the range's latest month with an index", () => {
    const inflation = inflationOf({
      cpi: { "2026-10": 100, "2026-11": 110 },
      assets: [held("2026-10", 1000), held("2026-11", 1100)],
      spending: [spent("2026-10", 500)],
    });
    expect(inflation.baseMonth).toBe("2026-11");
    const october = inflation.points.find((p) => p.month === "2026-10");
    expect(october?.realNetWorth).toBeCloseTo(1100);
    expect(october?.realSpending).toBeCloseTo(550);
    expect(inflation.points.at(-1)?.realNetWorth).toBeCloseTo(1100); // no real growth
  });

  it("adjusts net worth with debts subtracted", () => {
    const inflation = inflationOf({
      cpi: { "2026-10": 100, "2026-11": 110 },
      assets: [held("2026-10", 1500), owed("2026-10", 500), held("2026-11", 1100)],
    });
    expect(inflation.points.find((p) => p.month === "2026-10")?.realNetWorth).toBeCloseTo(1100);
  });

  it("carries the latest index forward over months not published yet", () => {
    const inflation = inflationOf({
      cpi: { "2026-09": 100, "2026-10": 105 },
      assets: [held("2026-09", 1000), held("2026-11", 2000)],
    });
    expect(inflation.baseMonth).toBe("2026-11");
    expect(inflation.points.at(-1)?.realNetWorth).toBeCloseTo(2000);
    expect(inflation.points.find((p) => p.month === "2026-09")?.realNetWorth).toBeCloseTo(1050);
  });

  it("carries a quarter's value across the months between releases", () => {
    const inflation = inflationOf({
      cpi: { "2026-07": 100, "2026-10": 102 },
      assets: [held("2026-08", 1000)],
    });
    // August uses July's value: 1000 × 102 / 100.
    expect(inflation.points.find((p) => p.month === "2026-08")?.realNetWorth).toBeCloseTo(1020);
  });

  it("has no real value before the index starts", () => {
    const inflation = inflationOf({
      cpi: { "2026-11": 100 },
      assets: [held("2026-10", 1000), held("2026-11", 1000)],
    });
    expect(inflation.points.find((p) => p.month === "2026-10")?.realNetWorth).toBeNull();
  });

  it("measures how much prices rose over the range", () => {
    const inflation = inflationOf({ cpi: { "2025-12": 100, "2026-11": 103 } });
    expect(inflation.priceChange).toBeCloseTo(0.03);
  });

  it("waits for a price index", () => {
    const result = buildInsights(input({ assets: [held("2026-11", 1)] })).inflation;
    expect(result).toEqual({
      status: "waiting",
      reason: "Inflation-adjusted values need a price index for SEK.",
    });
  });
});
