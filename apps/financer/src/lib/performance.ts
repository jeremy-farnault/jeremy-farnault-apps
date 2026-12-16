import { type Rates, monthConverter } from "@jf/financer-portfolio";
import {
  type AllocationBucket,
  type PortfolioSnapshot,
  type SnapshotHolding,
  type SnapshotSource,
  type SplitRow,
  buildPortfolio,
} from "@jf/financer-portfolio";
import type { AssetKind } from "./asset-kinds";
import { type InsightsRange, type Waiting, addMonths, rangeMonths } from "./insights";

/**
 * Returns and performance: pure, with no database or framework access. Given every source's
 * monthly values and net flows, the month rates and a range, it computes each investable
 * source's return and the whole investable portfolio's, by month and chained over the range.
 */

export interface PerformanceInput {
  /** Every asset source. Only owned, investable ones count, by today's kind and flag. */
  sources: {
    id: string;
    name: string;
    kind: AssetKind;
    investable: boolean;
    currency: string;
    color: string | null;
    /** A single-value source's splits (none for an account with holdings, or a debt). */
    splits?: SplitRow[];
  }[];
  /** Holdings with their splits, for allocation over time. */
  holdings?: { id: string; accountId: string; currency: string; splits: SplitRow[] }[];
  /** Holding values in the holding's currency, by month. */
  holdingValues?: { holdingId: string; month: string; value: string | number }[];
  /** Asset entries in their source's currency; a source's entries in a month add up. */
  values: { sourceId: string; month: string; value: string | number }[];
  /** Recorded net flows in their source's currency. No row is a missing flow, not 0. */
  flows: { sourceId: string; month: string; amount: string | number }[];
  /** Month rates, as `getMonthExchangeRates` returns them (the current month at live rates). */
  monthRates: Record<string, Rates>;
  homeCurrency: string;
  range: InsightsRange;
  /** `YYYY-MM`: the month the ranges end on. Passed in, so the module never reads the clock. */
  currentMonth: string;
  /** `YYYY-MM`: the month the Portfolio area is on, whose return is shown on its own. */
  month: string;
}

/** A month's return as a fraction (0.05 = +5%), or null when it can't be computed. */
export interface MonthReturn {
  month: string;
  /** In the source's currency; always null for the portfolio, which mixes currencies. */
  local: number | null;
  /** In the home currency, each amount at its own month's rate. */
  home: number | null;
}

/** Monthly returns chained over the range: (1 + r1) × (1 + r2) × … − 1. */
export interface PeriodReturn {
  local: number | null;
  home: number | null;
  /** Months with a return. */
  months: number;
  /** Months with a value but no return (a missing flow, a missing start value): the period is
   * incomplete when this is above 0. */
  missing: number;
}

export interface SourcePerformance {
  id: string;
  name: string;
  currency: string;
  color: string | null;
  /** The viewed month's return. */
  month: MonthReturn;
  /** One return per month of the range. */
  months: MonthReturn[];
  period: PeriodReturn;
}

/** A month of contributions vs growth, in the home currency; growth = value − contributions. */
export interface ContributionPoint {
  month: string;
  /** The value that month; null when there's none. */
  value: number | null;
  /** The money put in so far: the first value in the range, then each month's flow added. Null
   * from the first month with a value but no flow: the line breaks rather than guess. */
  contributions: number | null;
}

export interface ContributionSeries {
  /** A source's id, or "total". */
  id: string;
  name: string;
  points: ContributionPoint[];
}

export type Contributions =
  | { status: "ready"; total: ContributionSeries; sources: ContributionSeries[] }
  | Waiting;

/** A month's home-currency return split in two: market + currency = home. */
export interface CurrencyPoint {
  month: string;
  /** The return in the source's own currency. */
  market: number | null;
  /** What the exchange rate added: the home-currency return minus the market one. */
  currency: number | null;
}

export interface CurrencySplit {
  id: string;
  name: string;
  currency: string;
  points: CurrencyPoint[];
  /** The same split on the chained period returns. */
  period: { market: number | null; currency: number | null };
}

/** Only sources in another currency than the home one: the others have no currency part. */
export type CurrencyVsMarket = { status: "ready"; sources: CurrencySplit[] } | Waiting;

/** One month's asset-class allocation, both pictures, from the portfolio module. */
export interface AllocationMonth {
  month: string;
  total: AllocationBucket[];
  investable: AllocationBucket[];
}

export type AllocationOverTime = { status: "ready"; months: AllocationMonth[] } | Waiting;

/** The portfolio's growth of 1 unit and how far it sits below its running peak. */
export interface DrawdownPoint {
  month: string;
  /** The chained return index; a month without a return carries it flat. */
  index: number;
  /** index ÷ peak − 1: 0 at a new peak, negative below it. */
  drawdown: number;
}

export type Drawdown =
  | {
      status: "ready";
      points: DrawdownPoint[] /** The lowest drawdown in the range. */;
      worst: number;
    }
  | Waiting;

/** The months of returns a source needs before its volatility means anything. */
export const RISK_MIN_MONTHS = 12;

export interface RiskPoint {
  id: string;
  name: string;
  color: string | null;
  /** Standard deviation of its monthly home-currency returns, annualised (× √12). */
  volatility: number;
  /** Its chained home-currency return over the range. */
  return: number;
  months: number;
}

export type RiskVsReturn =
  | {
      status: "ready";
      points: RiskPoint[];
      /** Sources not plotted yet, with how many monthly returns they have. */
      short: { id: string; name: string; months: number }[];
    }
  | Waiting;

export type Performance =
  | {
      status: "ready";
      /** The range's months, oldest first. */
      months: string[];
      sources: SourcePerformance[];
      portfolio: { month: MonthReturn; months: MonthReturn[]; period: PeriodReturn };
      contributions: Contributions;
      currencyVsMarket: CurrencyVsMarket;
      drawdown: Drawdown;
      riskVsReturn: RiskVsReturn;
      allocation: AllocationOverTime;
    }
  | Waiting;

/** The three amounts a month's return comes from, in one currency. */
interface Leg {
  start: number;
  end: number;
  flow: number;
}

/**
 * Simple Dietz, flows assumed mid-month: (end − start − flow) ÷ (start + flow / 2). None when
 * the denominator isn't positive (nothing invested, or more taken out than there was).
 */
export function dietz({ start, end, flow }: Leg): number | null {
  const base = start + flow / 2;
  return base > 0 ? (end - start - flow) / base : null;
}

/** Sample standard deviation of monthly returns, annualised: × √12. */
export function volatility(returns: number[]): number {
  if (returns.length < 2) return 0;
  const mean = returns.reduce((sum, r) => sum + r, 0) / returns.length;
  const variance = returns.reduce((sum, r) => sum + (r - mean) ** 2, 0) / (returns.length - 1);
  return Math.sqrt(variance) * Math.sqrt(12);
}

function chain(returns: (number | null)[]): number | null {
  const known = returns.filter((r): r is number => r !== null);
  return known.length === 0 ? null : known.reduce((acc, r) => acc * (1 + r), 1) - 1;
}

export function buildPerformance(input: PerformanceInput): Performance {
  const sources = input.sources.filter((s) => s.kind !== "debt" && s.investable);
  if (sources.length === 0) {
    return { status: "waiting", reason: "Mark an asset or an account as investable first." };
  }

  const convert = monthConverter(input.monthRates, input.homeCurrency);
  const counted = new Set(sources.map((s) => s.id));
  const values = new Map<string, number>();
  for (const row of input.values) {
    if (!counted.has(row.sourceId)) continue;
    const key = `${row.sourceId}:${row.month}`;
    values.set(key, (values.get(key) ?? 0) + Number(row.value));
  }
  const flows = new Map<string, number>();
  for (const row of input.flows) {
    if (counted.has(row.sourceId)) flows.set(`${row.sourceId}:${row.month}`, Number(row.amount));
  }

  const earliest = [...values.keys()].map((key) => key.slice(-7)).sort()[0];
  const months = rangeMonths(input.range, input.currentMonth, earliest);

  /** A source's month: its value, and its legs in its currency and the home currency. */
  function legs(source: PerformanceInput["sources"][number], month: string) {
    const end = values.get(`${source.id}:${month}`);
    if (end === undefined) return { hasValue: false, local: null, home: null };
    const previous = addMonths(month, -1);
    const start = values.get(`${source.id}:${previous}`);
    const flow = flows.get(`${source.id}:${month}`);
    if (start === undefined || flow === undefined)
      return { hasValue: true, local: null, home: null };
    const local: Leg = { start, end, flow };
    const home: Leg = {
      start: convert(start, source.currency, previous),
      end: convert(end, source.currency, month),
      flow: convert(flow, source.currency, month),
    };
    return { hasValue: true, local, home };
  }

  function sourceMonth(source: PerformanceInput["sources"][number], month: string) {
    const leg = legs(source, month);
    return {
      hasValue: leg.hasValue,
      home: leg.home,
      result: {
        month,
        local: leg.local ? dietz(leg.local) : null,
        home: leg.home ? dietz(leg.home) : null,
      } satisfies MonthReturn,
    };
  }

  function period(rows: { hasValue: boolean; result: MonthReturn }[]): PeriodReturn {
    const results = rows.map((r) => r.result);
    return {
      local: chain(results.map((r) => r.local)),
      home: chain(results.map((r) => r.home)),
      months: results.filter((r) => r.home !== null).length,
      missing: rows.filter((r) => r.hasValue && r.result.home === null).length,
    };
  }

  /**
   * The portfolio's month: the same formula on the sums of the counted sources in the home
   * currency, only when every source with a value that month has a return.
   */
  function portfolioMonth(month: string) {
    const rows = sources.map((s) => sourceMonth(s, month)).filter((r) => r.hasValue);
    const complete = rows.length > 0 && rows.every((r) => r.result.home !== null && r.home);
    let home: number | null = null;
    if (complete) {
      const total = rows.reduce(
        (sum, r) => ({
          start: sum.start + (r.home?.start ?? 0),
          end: sum.end + (r.home?.end ?? 0),
          flow: sum.flow + (r.home?.flow ?? 0),
        }),
        { start: 0, end: 0, flow: 0 }
      );
      home = dietz(total);
    }
    return { hasValue: rows.length > 0, result: { month, local: null, home } };
  }

  const bySource: SourcePerformance[] = sources.map((source) => {
    const rows = months.map((m) => sourceMonth(source, m));
    return {
      id: source.id,
      name: source.name,
      currency: source.currency,
      color: source.color,
      month: sourceMonth(source, input.month).result,
      months: rows.map((r) => r.result),
      period: period(rows),
    };
  });

  if (bySource.every((s) => s.period.months === 0 && s.month.home === null)) {
    return {
      status: "waiting",
      reason:
        "A return needs a source's value for a month and the month before, and that month's net flow.",
    };
  }

  /** A source's contributions vs value over the range, in the home currency. */
  function contributionSeries(source: PerformanceInput["sources"][number]): ContributionSeries {
    let contributions: number | null | undefined;
    const points = months.map((month): ContributionPoint => {
      const end = values.get(`${source.id}:${month}`);
      if (end === undefined) {
        return { month, value: null, contributions: contributions ?? null };
      }
      const value = convert(end, source.currency, month);
      if (contributions === undefined) {
        contributions = value;
      } else if (contributions !== null) {
        const flow = flows.get(`${source.id}:${month}`);
        contributions =
          flow === undefined ? null : contributions + convert(flow, source.currency, month);
      }
      return { month, value, contributions };
    });
    return { id: source.id, name: source.name, points };
  }

  const contributionSources = sources.map(contributionSeries);
  const total: ContributionSeries = {
    id: "total",
    name: "Total",
    points: months.map((month, i) => {
      const rows = contributionSources
        .map((series) => series.points[i])
        .filter((p): p is ContributionPoint => p !== undefined && p.value !== null);
      const complete = rows.length > 0 && rows.every((p) => p.contributions !== null);
      return {
        month,
        value: rows.length > 0 ? rows.reduce((sum, p) => sum + (p.value ?? 0), 0) : null,
        contributions: complete ? rows.reduce((sum, p) => sum + (p.contributions ?? 0), 0) : null,
      };
    }),
  };
  // A first month alone says nothing: a line needs a second month with its flow, in the total
  // or in one source (the total breaks as soon as one source misses a flow).
  const hasLine = (series: ContributionSeries) =>
    series.points.some(
      (p, i) => i > 0 && p.contributions !== null && series.points[i - 1]?.contributions != null
    );
  const contributions: Contributions = [total, ...contributionSources].some(hasLine)
    ? {
        status: "ready",
        total,
        sources: contributionSources.filter((series) =>
          series.points.some((p) => p.value !== null)
        ),
      }
    : {
        status: "waiting",
        reason: "Contributions need two months in a row with a value and the second's net flow.",
      };

  const foreign = bySource.filter((s) => s.currency !== input.homeCurrency);
  const split = (local: number | null, home: number | null) => ({
    market: local,
    currency: local !== null && home !== null ? home - local : null,
  });
  const currencyVsMarket: CurrencyVsMarket =
    foreign.length === 0
      ? {
          status: "waiting",
          reason: `Every investable source is in ${input.homeCurrency}: there's no currency effect.`,
        }
      : {
          status: "ready",
          sources: foreign.map((s) => ({
            id: s.id,
            name: s.name,
            currency: s.currency,
            points: s.months.map((m) => ({ month: m.month, ...split(m.local, m.home) })),
            period: split(s.period.local, s.period.home),
          })),
        };

  const portfolioRows = months.map(portfolioMonth);

  let index = 1;
  let peak = 1;
  const drawdownPoints = portfolioRows.map(({ result }): DrawdownPoint => {
    if (result.home !== null) index *= 1 + result.home;
    peak = Math.max(peak, index);
    return { month: result.month, index, drawdown: index / peak - 1 };
  });
  const drawdown: Drawdown = portfolioRows.some((r) => r.result.home !== null)
    ? {
        status: "ready",
        points: drawdownPoints,
        worst: Math.min(...drawdownPoints.map((p) => p.drawdown)),
      }
    : { status: "waiting", reason: "Drawdown needs a month with the portfolio's return." };

  const riskRows = bySource.map((s) => {
    const returns = s.months.map((m) => m.home).filter((r): r is number => r !== null);
    return { source: s, returns };
  });
  const plotted = riskRows.filter((r) => r.returns.length >= RISK_MIN_MONTHS);
  const riskVsReturn: RiskVsReturn =
    plotted.length === 0
      ? {
          status: "waiting",
          reason: `A source shows once it has ${RISK_MIN_MONTHS} monthly returns in the range; the most any has is ${Math.max(0, ...riskRows.map((r) => r.returns.length))}.`,
        }
      : {
          status: "ready",
          points: plotted.map(({ source, returns }) => ({
            id: source.id,
            name: source.name,
            color: source.color,
            volatility: volatility(returns),
            return: source.period.home ?? 0,
            months: returns.length,
          })),
          short: riskRows
            .filter((r) => r.returns.length < RISK_MIN_MONTHS)
            .map(({ source, returns }) => ({
              id: source.id,
              name: source.name,
              months: returns.length,
            })),
        };
  return {
    status: "ready",
    months,
    sources: bySource,
    portfolio: {
      month: portfolioMonth(input.month).result,
      months: portfolioRows.map((r) => r.result),
      period: period(portfolioRows),
    },
    contributions,
    currencyVsMarket,
    drawdown,
    riskVsReturn,
    allocation: allocationOverTime(input, months),
  };
}

/**
 * Asset-class allocation per month of the range, through the portfolio module, with today's
 * tags. A broker account's month with a typed value but no holding values (before its holdings
 * were entered) counts as untagged: its value is known, not what it's made of.
 */
function allocationOverTime(input: PerformanceInput, months: string[]): AllocationOverTime {
  const sourceValues = new Map<string, number>();
  for (const row of input.values) {
    const key = `${row.sourceId}:${row.month}`;
    sourceValues.set(key, (sourceValues.get(key) ?? 0) + Number(row.value));
  }
  const holdingValues = new Map(
    (input.holdingValues ?? []).map((v) => [`${v.holdingId}:${v.month}`, Number(v.value)] as const)
  );
  const holdings = input.holdings ?? [];

  const result = months.map((month): AllocationMonth => {
    const monthHoldings: SnapshotHolding[] = holdings.map((h) => ({
      id: h.id,
      accountId: h.accountId,
      name: h.id,
      currency: h.currency,
      value: holdingValues.get(`${h.id}:${month}`) ?? null,
      quantity: null,
      splits: h.splits,
      // Allocation over time doesn't read labels.
      labels: [],
    }));
    const sources: SnapshotSource[] = input.sources.map((s) => {
      const value = sourceValues.get(`${s.id}:${month}`) ?? null;
      const typedOnly =
        s.kind === "holdings" &&
        value !== null &&
        !monthHoldings.some((h) => h.accountId === s.id && h.value !== null);
      return {
        id: s.id,
        name: s.name,
        kind: typedOnly ? "asset" : s.kind,
        currency: s.currency,
        investable: s.investable,
        value,
        flow: null,
        splits: typedOnly ? [] : (s.splits ?? []),
        labels: [],
      };
    });
    const snapshot: PortfolioSnapshot = {
      month,
      homeCurrency: input.homeCurrency,
      rates: input.monthRates[month] ?? {},
      sources,
      holdings: monthHoldings,
      homeBiasThreshold: 1,
      target: null,
    };
    const portfolio = buildPortfolio(snapshot);
    return {
      month,
      total: portfolio.total.assetClass,
      investable: portfolio.investable.assetClass,
    };
  });

  return result.some((m) => m.total.length > 0)
    ? { status: "ready", months: result }
    : { status: "waiting", reason: "Allocation over time needs a month with values." };
}

/** One source's row in the past-flows table: a cell per month. */
export interface PastFlowsRow {
  id: string;
  name: string;
  currency: string;
  color: string | null;
  cells: {
    month: string;
    /** The source has a value that month; a month without one takes no flow. */
    hasValue: boolean;
    /** The recorded flow; null when none is. */
    flow: number | null;
  }[];
}

export interface PastFlowsTable {
  /** From the first month with a value to the month before the current one, oldest first. */
  months: string[];
  /** The investable owned sources with a value in one of those months. */
  rows: PastFlowsRow[];
}

/**
 * The past-flows table: every investable owned source against every past month, so a year of
 * flows can be filled from statements in one sitting. The current month is left to Allocation.
 */
export function pastFlowsTable(
  input: Pick<PerformanceInput, "sources" | "values" | "flows" | "currentMonth">
): PastFlowsTable {
  const sources = input.sources.filter((s) => s.kind !== "debt" && s.investable);
  const counted = new Set(sources.map((s) => s.id));
  const valued = new Set(
    input.values
      .filter((v) => counted.has(v.sourceId) && v.month < input.currentMonth)
      .map((v) => `${v.sourceId}:${v.month}`)
  );
  const first = [...valued].map((key) => key.slice(-7)).sort()[0];
  if (first === undefined) return { months: [], rows: [] };

  const months: string[] = [];
  for (let m = first; m < input.currentMonth; m = addMonths(m, 1)) months.push(m);
  const flows = new Map(
    input.flows.map((f) => [`${f.sourceId}:${f.month}`, Number(f.amount)] as const)
  );

  return {
    months,
    rows: sources
      .filter((s) => months.some((m) => valued.has(`${s.id}:${m}`)))
      .map((s) => ({
        id: s.id,
        name: s.name,
        currency: s.currency,
        color: s.color,
        cells: months.map((month) => ({
          month,
          hasValue: valued.has(`${s.id}:${month}`),
          flow: flows.get(`${s.id}:${month}`) ?? null,
        })),
      })),
  };
}

/** One month of a holding's value: in the home currency, and in its own for the tooltip. */
export interface HoldingPoint {
  month: string;
  /** Null for a month between two values where it had none. */
  home: number | null;
  local: number | null;
}

/**
 * Each holding's value over time, from its first month with a value to its last, every month
 * at its own rate. Keyed by holding id; a holding without values has no series.
 */
export function holdingSeries(input: {
  holdings: { id: string; currency: string }[];
  holdingValues: { holdingId: string; month: string; value: string | number }[];
  monthRates: Record<string, Rates>;
  homeCurrency: string;
}): Record<string, HoldingPoint[]> {
  const convert = monthConverter(input.monthRates, input.homeCurrency);
  const series: Record<string, HoldingPoint[]> = {};
  for (const holding of input.holdings) {
    const values = new Map(
      input.holdingValues
        .filter((v) => v.holdingId === holding.id)
        .map((v) => [v.month, Number(v.value)] as const)
    );
    const months = [...values.keys()].sort();
    const first = months[0];
    const last = months.at(-1);
    if (first === undefined || last === undefined) continue;
    const points: HoldingPoint[] = [];
    for (let month = first; month <= last; month = addMonths(month, 1)) {
      const local = values.get(month) ?? null;
      points.push({
        month,
        local,
        home: local === null ? null : convert(local, holding.currency, month),
      });
    }
    series[holding.id] = points;
  }
  return series;
}
