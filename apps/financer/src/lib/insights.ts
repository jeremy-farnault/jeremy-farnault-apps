import type { AssetKind } from "./asset-kinds";
import { DRIFT_THRESHOLDS, FI_DEFAULTS } from "./constants";
import { type Rates, monthConverter } from "./month-rates";

/**
 * The Insights tab's maths: pure, no database, React or Next. The page's query reads the raw
 * history and hands it over; `buildInsights` returns everything the tab draws, one result per
 * chart, each either its data or what it's waiting for.
 */

export type InsightsRange = "12m" | "ytd" | "all";

export const INSIGHTS_RANGES: readonly InsightsRange[] = ["12m", "ytd", "all"];

export interface InsightsInput {
  /** Spending entries, each in its own currency. */
  spending: { month: string; category: string; value: string | number; currency: string }[];
  /** Income entries, in their source's currency. */
  income: {
    month: string;
    sourceId: string;
    /** The source's name, for the money flow. */
    name: string;
    value: string | number;
    currency: string;
  }[];
  /** Asset values, in their source's currency, with the source's kind and locked flag. A debt's
   * value is negative (as stored), so summing every row gives net worth. */
  assets: {
    month: string;
    sourceId: string;
    value: string | number;
    currency: string;
    kind: AssetKind;
    locked: boolean;
  }[];
  /** Month rates, as `getMonthExchangeRates` returns them (the current month at live rates). */
  monthRates: Record<string, Rates>;
  homeCurrency: string;
  range: InsightsRange;
  /** `YYYY-MM`: the month the ranges end on. Passed in, so the module never reads the clock. */
  currentMonth: string;
  /** When a category counts as drifting. Defaults to `DRIFT_THRESHOLDS`. */
  drift?: { percent: number; minimum: number; minMonths: number };
  /** The home currency's price index by month (any base); missing months carry the latest
   * value before them. Without it, the inflation chart waits. */
  cpi?: Record<string, number>;
  /** The FI assumptions, as fractions. Default to `FI_DEFAULTS`. */
  fi?: { withdrawalRate: number; realReturn: number };
}

/** A chart that lacks data says what it's waiting for instead of drawing. */
export interface Waiting {
  status: "waiting";
  reason: string;
}

export interface SavingsRatePoint {
  month: string;
  /** (income − spending) ÷ income, or null when the month lacks income or spending. */
  rate: number | null;
  /** The average of the rates over this month and the 11 before, skipped months left out. */
  average: number | null;
}

export type SavingsRate = { status: "ready"; points: SavingsRatePoint[] } | Waiting;

export type Runway =
  | {
      status: "ready";
      /** How many months the assets you can use would last. */
      months: number;
      /** Assets not locked until retirement, in the month below. */
      usableAssets: number;
      /** The month those asset values were logged: the latest one up to the range's end. */
      assetsMonth: string;
      /** The average monthly spending over the 12 months up to the last one logged. */
      monthlySpending: number;
    }
  | Waiting;

export interface NetWorthPoint {
  month: string;
  /** Every asset logged that month, locked ones included; null when none was logged. */
  netWorth: number | null;
  /**
   * The change from the month before, split in two: what was saved (income − spending, each
   * 0 when not logged) and everything else (markets, currency and anything unlogged). Null
   * when this month or the one before has no net worth.
   */
  saved: number | null;
  other: number | null;
}

export type NetWorth = { status: "ready"; points: NetWorthPoint[] } | Waiting;

export interface CategoryTrendPoint {
  month: string;
  /** The category's spending that month: 0 when the month has spending but none in it, null
   * when the month has no spending logged at all. */
  amount: number | null;
  /** Its average over the 12 months before, counting months with spending logged; null with
   * fewer than the minimum months. */
  average: number | null;
  /** More than the threshold above its average, by both measures. */
  flagged: boolean;
}

export interface CategoryTrend {
  category: string;
  points: CategoryTrendPoint[];
  /** How many months of the range are flagged. */
  flaggedMonths: number;
}

/** Categories that drifted in the range come first (most flags first), then by total spent. */
export type CategoryTrends = { status: "ready"; categories: CategoryTrend[] } | Waiting;

export type FiProgress =
  | {
      status: "ready";
      /** A year of spending (the 12-month monthly average × 12) ÷ the withdrawal rate. */
      fiNumber: number;
      /** Every asset, locked ones included, in the latest month logged up to the range's end. */
      netWorth: number;
      /** netWorth ÷ fiNumber. */
      progress: number;
      /** Whole years until the projection reaches the FI number: 0 when it already has, null
       * when it doesn't within the cap. */
      yearsToFi: number | null;
      /** The projection, a point a year from today's net worth, up to FI or the cap. */
      path: { year: number; value: number }[];
      monthlySpending: number;
      /** The average of income − spending over the same 12 months, × 12. */
      yearlySavings: number;
      withdrawalRate: number;
      realReturn: number;
      maxYears: number;
    }
  | Waiting;

export interface HeatmapRow {
  category: string;
  cells: {
    month: string;
    /** As in category trends: 0 when the month has spending but none here, null without any. */
    amount: number | null;
    /** 0–1 within this category's own range over the months shown, so small categories show
     * their patterns too; null without an amount. */
    intensity: number | null;
  }[];
}

/** Categories by total spent over the range, biggest first. */
export type Heatmap = { status: "ready"; rows: HeatmapRow[] } | Waiting;

export interface YearOverYearPoint {
  month: string;
  /** Spending this month, and the same month a year earlier; null without spending logged. */
  thisYear: number | null;
  lastYear: number | null;
}

export type YearOverYear =
  | {
      status: "ready";
      points: YearOverYearPoint[];
      /** Totals over the months that have spending in both years, so they compare like for
       * like; `months` is how many there are. */
      totals: { thisYear: number; lastYear: number; months: number };
    }
  | Waiting;

export interface CurrencyExposurePoint {
  month: string;
  /** Assets by their source's currency, in the home currency; null without assets logged. */
  byCurrency: Record<string, number> | null;
  /**
   * How much exchange rates moved net worth this month: last month's values in their own
   * currencies, at this month's rates minus at last month's. Null without last month's assets.
   */
  fxEffect: number | null;
}

export type CurrencyExposure =
  | {
      status: "ready";
      points: CurrencyExposurePoint[];
      /** The currencies held in the range, biggest in its latest month first. */
      currencies: string[];
    }
  | Waiting;

/**
 * Where the range's money went, as a three-column flow: income sources (and, when spending
 * beat income, "From savings") into one pool, and the pool out to spending categories (and
 * "Saved" when income beat spending). In and out always balance.
 */
export type MoneyFlow =
  | {
      status: "ready";
      sources: { name: string; amount: number }[];
      /** What spending took beyond income, drawn from savings; 0 when income covered it. */
      fromSavings: number;
      categories: { name: string; amount: number }[];
      /** Income left after spending; 0 when spending beat income. */
      saved: number;
      /** Total in = total out. */
      total: number;
    }
  | Waiting;

export interface InflationPoint {
  month: string;
  netWorth: number | null;
  /** In the money of the range's latest month with a price index; null before the index
   * starts. */
  realNetWorth: number | null;
  spending: number | null;
  realSpending: number | null;
}

export type Inflation =
  | {
      status: "ready";
      points: InflationPoint[];
      /** The month whose money the real values are in. */
      baseMonth: string;
      /** How much prices rose from the range's first month with an index to its base month. */
      priceChange: number;
    }
  | Waiting;

export interface Insights {
  /** The months the range covers, oldest first. */
  months: string[];
  savingsRate: SavingsRate;
  runway: Runway;
  netWorth: NetWorth;
  categoryTrends: CategoryTrends;
  fiProgress: FiProgress;
  heatmap: Heatmap;
  yearOverYear: YearOverYear;
  currencyExposure: CurrencyExposure;
  moneyFlow: MoneyFlow;
  inflation: Inflation;
}

/** `YYYY-MM` shifted by `delta` months. */
export function addMonths(month: string, delta: number): string {
  const [year, monthNumber] = month.split("-").map(Number) as [number, number];
  const index = year * 12 + (monthNumber - 1) + delta;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

function monthsBetween(first: string, last: string): string[] {
  const months: string[] = [];
  for (let month = first; month <= last; month = addMonths(month, 1)) months.push(month);
  return months;
}

/** The months a range covers, ending on the current month. */
export function rangeMonths(range: InsightsRange, currentMonth: string, earliest?: string) {
  if (range === "12m") return monthsBetween(addMonths(currentMonth, -11), currentMonth);
  if (range === "ytd") return monthsBetween(`${currentMonth.slice(0, 4)}-01`, currentMonth);
  const first = earliest && earliest < currentMonth ? earliest : currentMonth;
  return monthsBetween(first, currentMonth);
}

function average(values: number[]): number | null {
  return values.length === 0 ? null : values.reduce((sum, v) => sum + v, 0) / values.length;
}

export function buildInsights(input: InsightsInput): Insights {
  const convert = monthConverter(input.monthRates, input.homeCurrency);

  // Monthly totals over the whole history, in the home currency.
  const spending = new Map<string, number>();
  const byCategory = new Map<string, Map<string, number>>();
  for (const row of input.spending) {
    const value = convert(row.value, row.currency, row.month);
    spending.set(row.month, (spending.get(row.month) ?? 0) + value);
    const category = byCategory.get(row.category) ?? new Map<string, number>();
    category.set(row.month, (category.get(row.month) ?? 0) + value);
    byCategory.set(row.category, category);
  }
  const income = new Map<string, number>();
  for (const row of input.income) {
    income.set(
      row.month,
      (income.get(row.month) ?? 0) + convert(row.value, row.currency, row.month)
    );
  }
  const usableAssets = new Map<string, number>();
  const allAssets = new Map<string, number>();
  const assetMonths = new Set<string>();
  const assetRows = new Map<string, InsightsInput["assets"]>();
  for (const row of input.assets) {
    // A month with only a debt logged still counts as logged.
    assetMonths.add(row.month);
    const value = convert(row.value, row.currency, row.month);
    // Net worth (and FI, inflation) sums everything, debts included.
    allAssets.set(row.month, (allAssets.get(row.month) ?? 0) + value);
    // Currency exposure and runway are about what's owned.
    if (row.kind === "debt") continue;
    assetRows.set(row.month, [...(assetRows.get(row.month) ?? []), row]);
    if (row.locked) continue;
    usableAssets.set(row.month, (usableAssets.get(row.month) ?? 0) + value);
  }

  const allMonths = [...spending.keys(), ...income.keys(), ...assetMonths].sort();
  const months = rangeMonths(input.range, input.currentMonth, allMonths[0]);

  return {
    months,
    savingsRate: buildSavingsRate(months, spending, income),
    runway: buildRunway(months, spending, usableAssets, assetMonths),
    netWorth: buildNetWorth(months, spending, income, allAssets),
    fiProgress: buildFiProgress(months, spending, income, allAssets, input.fi ?? FI_DEFAULTS),
    heatmap: buildHeatmap(months, spending, byCategory),
    yearOverYear: buildYearOverYear(months, spending),
    currencyExposure: buildCurrencyExposure(months, assetRows, convert),
    moneyFlow: buildMoneyFlow(months, input, convert),
    inflation: buildInflation(months, spending, allAssets, input.cpi ?? {}, input.homeCurrency),
    categoryTrends: buildCategoryTrends(
      months,
      spending,
      byCategory,
      input.drift ?? DRIFT_THRESHOLDS
    ),
  };
}

function formatLongMonth(month: string): string {
  const names = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  return `${names[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;
}

function buildInflation(
  months: string[],
  spending: Map<string, number>,
  allAssets: Map<string, number>,
  cpi: Record<string, number>,
  homeCurrency: string
): Inflation {
  // A month without a value (a quarter's gap, or one not published yet) carries the latest
  // value before it.
  const indexMonths = Object.keys(cpi).sort();
  const cpiAt = (month: string) => {
    const latest = indexMonths.filter((m) => m <= month).pop();
    return latest === undefined ? undefined : cpi[latest];
  };

  const baseMonth = [...months].reverse().find((m) => cpiAt(m) !== undefined);
  if (!baseMonth) {
    return {
      status: "waiting",
      reason: `Inflation-adjusted values need a price index for ${homeCurrency}.`,
    };
  }
  const base = cpiAt(baseMonth) as number;
  const real = (value: number | undefined, month: string) => {
    const index = cpiAt(month);
    return value === undefined || index === undefined ? null : value * (base / index);
  };

  const points = months.map((month) => ({
    month,
    netWorth: allAssets.get(month) ?? null,
    realNetWorth: real(allAssets.get(month), month),
    spending: spending.get(month) ?? null,
    realSpending: real(spending.get(month), month),
  }));
  const firstIndexed = months.find((m) => cpiAt(m) !== undefined) as string;
  return {
    status: "ready",
    points,
    baseMonth,
    priceChange: base / (cpiAt(firstIndexed) as number) - 1,
  };
}

function buildMoneyFlow(
  months: string[],
  input: InsightsInput,
  convert: (value: string | number, currency: string, month: string) => number
): MoneyFlow {
  const inRange = new Set(months);
  const sum = (
    rows: { key: string; month: string; value: string | number; currency: string }[]
  ) => {
    const totals = new Map<string, number>();
    for (const row of rows) {
      if (!inRange.has(row.month)) continue;
      totals.set(row.key, (totals.get(row.key) ?? 0) + convert(row.value, row.currency, row.month));
    }
    return [...totals.entries()]
      .map(([name, amount]) => ({ name, amount }))
      .filter((entry) => entry.amount > 0)
      .sort((a, b) => b.amount - a.amount);
  };
  const sources = sum(input.income.map((row) => ({ ...row, key: row.name })));
  const categories = sum(input.spending.map((row) => ({ ...row, key: row.category })));
  if (sources.length === 0 && categories.length === 0) {
    return { status: "waiting", reason: "The money flow needs income or spending logged." };
  }
  const earned = sources.reduce((total, s) => total + s.amount, 0);
  const spent = categories.reduce((total, c) => total + c.amount, 0);
  return {
    status: "ready",
    sources,
    fromSavings: Math.max(spent - earned, 0),
    categories,
    saved: Math.max(earned - spent, 0),
    total: Math.max(earned, spent),
  };
}

function buildCurrencyExposure(
  months: string[],
  assetRows: Map<string, InsightsInput["assets"]>,
  convert: (value: string | number, currency: string, month: string) => number
): CurrencyExposure {
  const points = months.map((month) => {
    const rows = assetRows.get(month);
    const byCurrency = rows
      ? rows.reduce<Record<string, number>>((acc, row) => {
          acc[row.currency] = (acc[row.currency] ?? 0) + convert(row.value, row.currency, month);
          return acc;
        }, {})
      : null;
    const before = assetRows.get(addMonths(month, -1));
    const fxEffect = before
      ? before.reduce(
          (sum, row) =>
            sum +
            convert(row.value, row.currency, month) -
            convert(row.value, row.currency, row.month),
          0
        )
      : null;
    return { month, byCurrency, fxEffect };
  });

  const latest = [...points].reverse().find((p) => p.byCurrency !== null)?.byCurrency;
  if (!latest) {
    return { status: "waiting", reason: "Currency exposure needs an asset value logged." };
  }
  const held = new Set(points.flatMap((p) => Object.keys(p.byCurrency ?? {})));
  const currencies = [...held].sort((a, b) => (latest[b] ?? 0) - (latest[a] ?? 0));
  return { status: "ready", points, currencies };
}

function buildYearOverYear(months: string[], spending: Map<string, number>): YearOverYear {
  const points = months.map((month) => ({
    month,
    thisYear: spending.get(month) ?? null,
    lastYear: spending.get(addMonths(month, -12)) ?? null,
  }));
  const compared = points.filter((p) => p.thisYear !== null && p.lastYear !== null);
  if (compared.length === 0) {
    const first = [...spending.keys()].sort()[0];
    return {
      status: "waiting",
      reason: first
        ? `Year over year needs 2 years of data: back from ${formatLongMonth(addMonths(first, 12))}.`
        : "Year over year needs 2 years of data.",
    };
  }
  return {
    status: "ready",
    points,
    totals: {
      thisYear: compared.reduce((sum, p) => sum + (p.thisYear as number), 0),
      lastYear: compared.reduce((sum, p) => sum + (p.lastYear as number), 0),
      months: compared.length,
    },
  };
}

function buildHeatmap(
  months: string[],
  spending: Map<string, number>,
  byCategory: Map<string, Map<string, number>>
): Heatmap {
  if (!months.some((month) => spending.has(month))) {
    return { status: "waiting", reason: "The heatmap needs spending logged." };
  }
  const rows = [...byCategory.entries()]
    .map(([name, category]) => {
      const amounts = months.map((month) =>
        spending.has(month) ? (category.get(month) ?? 0) : null
      );
      const present = amounts.filter((v): v is number => v !== null);
      const min = Math.min(...present);
      const max = Math.max(...present);
      const cells = months.map((month, i) => {
        const amount = amounts[i] ?? null;
        const intensity =
          amount === null ? null : max === min ? (max > 0 ? 1 : 0) : (amount - min) / (max - min);
        return { month, amount, intensity };
      });
      return { category: name, cells, total: present.reduce((sum, v) => sum + v, 0) };
    })
    .filter((row) => row.total > 0)
    .sort((a, b) => b.total - a.total)
    .map(({ total: _, ...row }) => row);
  return { status: "ready", rows };
}

function buildCategoryTrends(
  months: string[],
  spending: Map<string, number>,
  byCategory: Map<string, Map<string, number>>,
  drift: { percent: number; minimum: number; minMonths: number }
): CategoryTrends {
  if (!months.some((month) => spending.has(month))) {
    return { status: "waiting", reason: "Category trends need spending logged." };
  }

  // A month with spending logged but nothing in a category spent 0 in it.
  const amountIn = (category: Map<string, number>, month: string) =>
    spending.has(month) ? (category.get(month) ?? 0) : null;

  const trends = [...byCategory.entries()].map(([name, category]) => {
    const points = months.map((month) => {
      const amount = amountIn(category, month);
      const before = Array.from({ length: 12 }, (_, i) =>
        amountIn(category, addMonths(month, -1 - i))
      ).filter((v): v is number => v !== null);
      const averageBefore = before.length >= drift.minMonths ? average(before) : null;
      const flagged =
        amount !== null &&
        averageBefore !== null &&
        amount > averageBefore * (1 + drift.percent) &&
        amount - averageBefore >= drift.minimum;
      return { month, amount, average: averageBefore, flagged };
    });
    const total = points.reduce((sum, p) => sum + (p.amount ?? 0), 0);
    return { category: name, points, flaggedMonths: points.filter((p) => p.flagged).length, total };
  });

  const categories = trends
    .filter((trend) => trend.total > 0)
    .sort((a, b) => b.flaggedMonths - a.flaggedMonths || b.total - a.total)
    .map(({ total: _, ...trend }) => trend);
  return { status: "ready", categories };
}

function buildNetWorth(
  months: string[],
  spending: Map<string, number>,
  income: Map<string, number>,
  allAssets: Map<string, number>
): NetWorth {
  const points = months.map((month) => {
    const netWorth = allAssets.get(month) ?? null;
    const before = allAssets.get(addMonths(month, -1));
    if (netWorth === null || before === undefined) {
      return { month, netWorth, saved: null, other: null };
    }
    const saved = (income.get(month) ?? 0) - (spending.get(month) ?? 0);
    return { month, netWorth, saved, other: netWorth - before - saved };
  });
  if (points.every((point) => point.netWorth === null)) {
    return { status: "waiting", reason: "Net worth needs an asset value logged." };
  }
  return { status: "ready", points };
}

function savingsRateOf(
  month: string,
  spending: Map<string, number>,
  income: Map<string, number>
): number | null {
  const earned = income.get(month);
  const spent = spending.get(month);
  if (earned === undefined || earned <= 0 || spent === undefined) return null;
  return (earned - spent) / earned;
}

function buildSavingsRate(
  months: string[],
  spending: Map<string, number>,
  income: Map<string, number>
): SavingsRate {
  const points = months.map((month) => {
    const window = Array.from({ length: 12 }, (_, i) => addMonths(month, -i));
    const rates = window
      .map((m) => savingsRateOf(m, spending, income))
      .filter((rate): rate is number => rate !== null);
    return { month, rate: savingsRateOf(month, spending, income), average: average(rates) };
  });
  if (points.every((point) => point.rate === null)) {
    return {
      status: "waiting",
      reason: "The savings rate needs a month with both income and spending logged.",
    };
  }
  return { status: "ready", points };
}

/** The latest month in `months` up to `end`. */
function latestUpTo(months: Iterable<string>, end: string): string | undefined {
  return [...months]
    .filter((m) => m <= end)
    .sort()
    .pop();
}

/** The 12 months up to the last one with spending logged by `end`, oldest first. */
function spendingWindow(spending: Map<string, number>, end: string): string[] | null {
  const lastSpent = latestUpTo(spending.keys(), end);
  if (!lastSpent) return null;
  return Array.from({ length: 12 }, (_, i) => addMonths(lastSpent, -11 + i)).filter((m) =>
    spending.has(m)
  );
}

/** The average monthly spending over `spendingWindow`; null without spending. */
function averageMonthlySpending(spending: Map<string, number>, end: string): number | null {
  const window = spendingWindow(spending, end);
  const value = window ? average(window.map((m) => spending.get(m) as number)) : null;
  return value !== null && value > 0 ? value : null;
}

function buildRunway(
  months: string[],
  spending: Map<string, number>,
  usableAssets: Map<string, number>,
  assetMonths: Set<string>
): Runway {
  const end = months[months.length - 1] as string;

  const assetsMonth = latestUpTo(assetMonths, end);
  if (!assetsMonth) {
    return { status: "waiting", reason: "Runway needs an asset value logged." };
  }

  const monthlySpending = averageMonthlySpending(spending, end);
  if (monthlySpending === null) {
    return { status: "waiting", reason: "Runway needs a month of spending logged." };
  }

  const usable = usableAssets.get(assetsMonth) ?? 0;
  return {
    status: "ready",
    months: usable / monthlySpending,
    usableAssets: usable,
    assetsMonth,
    monthlySpending,
  };
}

function buildFiProgress(
  months: string[],
  spending: Map<string, number>,
  income: Map<string, number>,
  allAssets: Map<string, number>,
  fi: { withdrawalRate: number; realReturn: number }
): FiProgress {
  const end = months[months.length - 1] as string;
  const assetsMonth = latestUpTo(allAssets.keys(), end);
  if (!assetsMonth) {
    return { status: "waiting", reason: "FI progress needs an asset value logged." };
  }
  const monthlySpending = averageMonthlySpending(spending, end);
  const window = spendingWindow(spending, end);
  if (monthlySpending === null || !window) {
    return { status: "waiting", reason: "FI progress needs a month of spending logged." };
  }

  const fiNumber = (monthlySpending * 12) / fi.withdrawalRate;
  const netWorth = allAssets.get(assetsMonth) as number;
  // Saved in the window's months that also have income logged, as the savings rate counts.
  const saved = window
    .filter((m) => income.has(m))
    .map((m) => (income.get(m) as number) - (spending.get(m) as number));
  const yearlySavings = (average(saved) ?? 0) * 12;

  const maxYears = FI_DEFAULTS.maxYears;
  const path = [{ year: 0, value: netWorth }];
  let yearsToFi: number | null = netWorth >= fiNumber ? 0 : null;
  for (let year = 1; yearsToFi === null && year <= maxYears; year++) {
    const value = (path[year - 1] as { value: number }).value * (1 + fi.realReturn) + yearlySavings;
    path.push({ year, value });
    if (value >= fiNumber) yearsToFi = year;
  }

  return {
    status: "ready",
    fiNumber,
    netWorth,
    progress: netWorth / fiNumber,
    yearsToFi,
    path,
    monthlySpending,
    yearlySavings,
    withdrawalRate: fi.withdrawalRate,
    realReturn: fi.realReturn,
    maxYears,
  };
}
