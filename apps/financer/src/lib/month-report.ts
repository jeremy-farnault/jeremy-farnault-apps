import { monthConverter } from "@jf/financer-portfolio";
import { addMonths } from "@jf/ui/dates";
import { type InsightsInput, buildInsights } from "./insights";

/**
 * The report at the end of a Month Wizard sitting: how the month went, in the home currency.
 * Numbers only, from the same maths as Insights, so the two never disagree.
 */

export type MonthReport = {
  month: string;
  homeCurrency: string;
  /** Net worth at the month's end and its change from the month before; null without both. */
  netWorth: { value: number; change: number | null; saved: number | null } | null;
  /** (income − spending) ÷ income; null when the month lacks either. */
  savingsRate: number | null;
  /** The month's spending per category against its average over the 12 months before. */
  categories: { category: string; amount: number; average: number | null; flagged: boolean }[];
  /** The biggest changes from the month before, assets and spending together. */
  movers: { kind: "asset" | "spending"; name: string; change: number }[];
};

/** How many movers the report lists. */
export const MONTH_REPORT_MOVERS = 5;

export function buildMonthReport(
  input: Omit<InsightsInput, "range" | "currentMonth">,
  month: string,
  /** Asset source id → name, for the movers. */
  assetNames: Record<string, string>
): MonthReport {
  const insights = buildInsights({ ...input, range: "12m", currentMonth: month });
  const before = addMonths(month, -1);

  const netPoint =
    insights.netWorth.status === "ready"
      ? insights.netWorth.points.find((p) => p.month === month)
      : undefined;
  const netWorth =
    netPoint?.netWorth != null
      ? {
          value: netPoint.netWorth,
          change:
            netPoint.saved !== null && netPoint.other !== null
              ? netPoint.saved + netPoint.other
              : null,
          saved: netPoint.saved,
        }
      : null;

  const savingsRate =
    insights.savingsRate.status === "ready"
      ? (insights.savingsRate.points.find((p) => p.month === month)?.rate ?? null)
      : null;

  const categories =
    insights.categoryTrends.status === "ready"
      ? insights.categoryTrends.categories
          .flatMap((trend) => {
            const point = trend.points.find((p) => p.month === month);
            if (!point || point.amount === null) return [];
            if (point.amount === 0 && !point.average) return [];
            return [
              {
                category: trend.category,
                amount: point.amount,
                average: point.average,
                flagged: point.flagged,
              },
            ];
          })
          .sort((a, b) => b.amount - a.amount)
      : [];

  // Movers: each asset source's value and each category's spending, this month against last.
  const toHome = monthConverter(input.monthRates, input.homeCurrency);
  const sum = (
    rows: { month: string; key: string; value: string | number; currency: string }[],
    at: string
  ) => {
    const totals = new Map<string, number>();
    for (const row of rows) {
      if (row.month !== at) continue;
      totals.set(row.key, (totals.get(row.key) ?? 0) + toHome(row.value, row.currency, at));
    }
    return totals;
  };
  const assetRows = input.assets.map((a) => ({ ...a, key: a.sourceId }));
  const spendRows = input.spending.map((s) => ({ ...s, key: s.category }));
  const changes = (now: Map<string, number>, then: Map<string, number>) =>
    [...new Set([...now.keys(), ...then.keys()])].map((key) => ({
      key,
      change: (now.get(key) ?? 0) - (then.get(key) ?? 0),
    }));
  const assetsNow = sum(assetRows, month);
  const assetsThen = sum(assetRows, before);
  // Only sources valued both months: one added or left unfilled isn't a move.
  const assetMoves = changes(assetsNow, assetsThen)
    .filter(({ key }) => assetsNow.has(key) && assetsThen.has(key))
    .map(({ key, change }) => ({
      kind: "asset" as const,
      name: assetNames[key] ?? "Unknown",
      change,
    }));
  const spendNow = sum(spendRows, month);
  const spendThen = sum(spendRows, before);
  const spendMoves =
    spendNow.size > 0 && spendThen.size > 0
      ? changes(spendNow, spendThen).map(({ key, change }) => ({
          kind: "spending" as const,
          name: key,
          change,
        }))
      : [];
  const movers = [...assetMoves, ...spendMoves]
    .filter((m) => Math.abs(m.change) >= 0.005)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
    .slice(0, MONTH_REPORT_MOVERS);

  return { month, homeCurrency: input.homeCurrency, netWorth, savingsRate, categories, movers };
}
