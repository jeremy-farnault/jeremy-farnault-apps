import { DRIFT_THRESHOLDS } from "./constants";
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
  income: { month: string; sourceId: string; value: string | number; currency: string }[];
  /** Asset values, in their source's currency, with the source's locked flag. */
  assets: {
    month: string;
    sourceId: string;
    value: string | number;
    currency: string;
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

export interface Insights {
  /** The months the range covers, oldest first. */
  months: string[];
  savingsRate: SavingsRate;
  runway: Runway;
  netWorth: NetWorth;
  categoryTrends: CategoryTrends;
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
  for (const row of input.assets) {
    assetMonths.add(row.month);
    const value = convert(row.value, row.currency, row.month);
    allAssets.set(row.month, (allAssets.get(row.month) ?? 0) + value);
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
    categoryTrends: buildCategoryTrends(
      months,
      spending,
      byCategory,
      input.drift ?? DRIFT_THRESHOLDS
    ),
  };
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

function buildRunway(
  months: string[],
  spending: Map<string, number>,
  usableAssets: Map<string, number>,
  assetMonths: Set<string>
): Runway {
  const end = months[months.length - 1] as string;

  const assetsMonth = [...assetMonths]
    .filter((m) => m <= end)
    .sort()
    .pop();
  if (!assetsMonth) {
    return { status: "waiting", reason: "Runway needs an asset value logged." };
  }

  const lastSpent = [...spending.keys()]
    .filter((m) => m <= end)
    .sort()
    .pop();
  if (!lastSpent) {
    return { status: "waiting", reason: "Runway needs a month of spending logged." };
  }
  const window = Array.from({ length: 12 }, (_, i) => addMonths(lastSpent, -i));
  const monthlySpending = average(
    window.map((m) => spending.get(m)).filter((v): v is number => v !== undefined)
  ) as number;
  if (monthlySpending <= 0) {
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
