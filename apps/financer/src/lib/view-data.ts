// Pure shaping between the queries and the views: currency conversion of a month's rows,
// combine previews, colours, the Portfolio tab's splits and the Trends detail series.
import type { CombinePreview } from "@/components/combine-button";
import type { DetailSeries } from "@/components/detail-chart";
import type { PortfolioAsset } from "@/components/portfolio-assets";
import { monthConverter } from "@jf/financer-portfolio";
import type { PortfolioSnapshot } from "@jf/financer-portfolio";
import { type Splits, splitsOf } from "@jf/financer-portfolio";
import { addMonths } from "@jf/ui/dates";
import { planSourceCombine, planSpendingCombine } from "./combine";
import { CATEGORY_COLORS, FALLBACK_COLOR, SPENDING_CATEGORY_COLORS } from "./constants";
import type {
  AssetEntryRow,
  AssetRow,
  AssetSourceRow,
  IncomeEntryRow,
  IncomeRow,
  IncomeSourceRow,
  MonthlyTotals,
  SpendingCategoryRow,
  SpendingEntryRow,
} from "./queries";

const byLabel = (a: string, b: string) =>
  a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });

/** A row's total in the home currency at the month's rates (unchanged when a rate is missing). */
function toHome(
  total: number,
  currency: string,
  rates: Record<string, number>,
  homeCurrency: string
) {
  const rateFrom = rates[currency];
  const rateTo = rates[homeCurrency];
  return rateFrom && rateTo ? total * (rateTo / rateFrom) : total;
}

/** One category on the Spending tab: its month total in the home currency and its entries. */
export interface SpendingGroup {
  name: string;
  color: string;
  /** In the home currency; entries without an exchange rate are left out. */
  total: number;
  /** Of the month's total, 0–1. */
  share: number;
  entries: SpendingEntryRow[];
  /** The user's category of that name, when it is one (to rename or delete it). */
  category: SpendingCategoryRow | null;
}

export interface SpendingBreakdown {
  total: number;
  /** Some entries are in a currency with no rate this month, so they're left out of totals. */
  hasMissingRate: boolean;
  /** Largest first; the user's categories with nothing this month last, A→Z. */
  groups: SpendingGroup[];
}

/** The Spending tab's one list: the month's entries grouped by category and ranked by amount. */
export function spendingBreakdown(
  entries: SpendingEntryRow[],
  categories: SpendingCategoryRow[],
  colors: Record<string, string>,
  rates: Record<string, number>,
  homeCurrency: string
): SpendingBreakdown {
  const byName = new Map<string, { total: number; entries: SpendingEntryRow[] }>();
  let hasMissingRate = false;
  for (const entry of entries) {
    const group = byName.get(entry.category) ?? { total: 0, entries: [] };
    group.entries.push(entry);
    const rateFrom = rates[entry.currency];
    const rateTo = rates[homeCurrency];
    if (entry.currency === homeCurrency) group.total += entry.value;
    else if (rateFrom && rateTo) group.total += entry.value * (rateTo / rateFrom);
    else hasMissingRate = true;
    byName.set(entry.category, group);
  }
  const total = [...byName.values()].reduce((sum, g) => sum + g.total, 0);
  const categoryByName = new Map(categories.map((c) => [c.name, c]));
  const group = (name: string, g: { total: number; entries: SpendingEntryRow[] }) => ({
    name,
    color: colors[name] ?? FALLBACK_COLOR,
    total: g.total,
    share: total > 0 ? g.total / total : 0,
    entries: g.entries,
    category: categoryByName.get(name) ?? null,
  });
  const spent = [...byName]
    .map(([name, g]) => group(name, g))
    .sort((a, b) => b.total - a.total || byLabel(a.name, b.name));
  const unused = categories
    .filter((c) => !byName.has(c.name))
    .map((c) => group(c.name, { total: 0, entries: [] }))
    .sort((a, b) => byLabel(a.name, b.name));
  return { total, hasMissingRate, groups: [...spent, ...unused] };
}

/** The month's totals per source in the home currency, A→Z. Keyed by source, never by name. */
function convertSourceRows<
  T extends { sourceId: string; name: string; currency: string; total: number },
>(data: T[], rates: Record<string, number>, homeCurrency: string): T[] {
  const merged = new Map<string, T>();
  for (const row of data) {
    const converted = toHome(row.total, row.currency, rates, homeCurrency);
    const existing = merged.get(row.sourceId);
    if (existing) existing.total += converted;
    else merged.set(row.sourceId, { ...row, currency: homeCurrency, total: converted });
  }
  return Array.from(merged.values()).sort((a, b) => byLabel(a.name, b.name));
}

export const convertAssetRows: (
  data: AssetRow[],
  rates: Record<string, number>,
  homeCurrency: string
) => AssetRow[] = convertSourceRows;

export const convertIncomeRows: (
  data: IncomeRow[],
  rates: Record<string, number>,
  homeCurrency: string
) => IncomeRow[] = convertSourceRows;

// Combine previews: the groups the button would merge, from the grouping the actions use.
// Entry values come from numeric(12, 2) columns, so toFixed(2) gives back their exact text.
export function spendingCombinePreview(entries: SpendingEntryRow[]): CombinePreview[] {
  return planSpendingCombine(entries.map((e) => ({ ...e, value: e.value.toFixed(2) }))).map(
    (g) => ({
      key: `${g.category}::${g.currency}`,
      label: g.category,
      currency: g.currency,
      count: g.ids.length,
      total: Number(g.total),
    })
  );
}

export function sourceCombinePreview(
  entries: (AssetEntryRow | IncomeEntryRow)[],
  sources: (AssetSourceRow | IncomeSourceRow)[]
): CombinePreview[] {
  return planSourceCombine(entries.map((e) => ({ ...e, value: e.value.toFixed(2) }))).map((g) => {
    const source = sources.find((s) => s.id === g.sourceId);
    // A debt is stored negative; the preview shows what's owed, never a minus.
    const owed = source && "kind" in source && source.kind === "debt";
    return {
      key: g.sourceId,
      label: owed ? `${source.name} (owed)` : (source?.name ?? "Unknown source"),
      currency: source?.currency ?? "",
      count: g.ids.length,
      total: owed ? Math.abs(Number(g.total)) : Number(g.total),
    };
  });
}

/** Each category's colour: its own, else the built-in one for its name, else one by position. */
export function colorsForCategories(categories: SpendingCategoryRow[]): Record<string, string> {
  return {
    ...CATEGORY_COLORS,
    ...Object.fromEntries(
      categories.map((c, i) => [
        c.name,
        c.color ?? SPENDING_CATEGORY_COLORS[i % SPENDING_CATEGORY_COLORS.length] ?? FALLBACK_COLOR,
      ])
    ),
  };
}

/** Each source's colour by id: its own, else one from the palette by position. */
export function colorsForSources(
  sources: { id: string; color: string | null }[],
  palette: readonly string[]
): Record<string, string> {
  return Object.fromEntries(
    sources.map((s, i) => [s.id, s.color ?? palette[i % palette.length] ?? FALLBACK_COLOR])
  );
}

/** The Portfolio tab's splits per holding, from the month snapshot. */
export function holdingSplits(snapshot: PortfolioSnapshot): Record<string, Splits> {
  return Object.fromEntries(snapshot.holdings.map((h) => [h.id, splitsOf(h.splits)]));
}

/** Each holding's free labels, by holding id. */
export function holdingLabels(snapshot: PortfolioSnapshot): Record<string, string[]> {
  return Object.fromEntries(snapshot.holdings.map((h) => [h.id, h.labels]));
}

/** The Portfolio tab's single-value assets, from the month snapshot. */
export function portfolioAssets(snapshot: PortfolioSnapshot): PortfolioAsset[] {
  const convert = monthConverter({ [snapshot.month]: snapshot.rates }, snapshot.homeCurrency);
  return snapshot.sources
    .filter((s) => s.kind === "asset")
    .map((s) => ({
      id: s.id,
      name: s.name,
      currency: s.currency,
      value: s.value,
      homeValue: s.value === null ? null : convert(s.value, s.currency, snapshot.month),
      investable: s.investable,
      flow: s.flow,
      splits: splitsOf(s.splits),
      labels: s.labels,
    }));
}

/** The 12 months up to and including `month`, oldest first. */
export function last12Months(month: string): string[] {
  return Array.from({ length: 12 }, (_, i) => addMonths(month, i - 11));
}

/**
 * One series per item over the months of `totals`, A→Z by name. `pick` gives a month's totals
 * by key (a source id, or a category name); `nameFor` turns a key into the series' name, and
 * `colorFor` gives its colour (by key, or by position).
 */
export function buildDetailSeries(
  totals: MonthlyTotals[],
  pick: (m: MonthlyTotals) => Record<string, number>,
  colorFor: (key: string, index: number) => string,
  nameFor: (key: string) => string = (key) => key
): DetailSeries[] {
  const keys = Array.from(new Set(totals.flatMap((m) => Object.keys(pick(m))))).sort((a, b) =>
    byLabel(nameFor(a), nameFor(b))
  );
  return keys.map((key, i) => ({
    name: nameFor(key),
    color: colorFor(key, i),
    values: totals.map((m) => pick(m)[key] ?? null),
  }));
}

/**
 * Trends › Assets: one series per owned source, then one per debt. A debt is drawn as the
 * amount owed, positive (the totals keep it negative), and named "(owed)", so its line falls
 * as it's paid down and the tooltip never shows a minus.
 */
export function buildAssetSeries(
  totals: MonthlyTotals[],
  colorFor: (sourceId: string, index: number) => string,
  nameFor: (sourceId: string) => string
): DetailSeries[] {
  const owned = buildDetailSeries(totals, (m) => m.assets, colorFor, nameFor);
  const owed = buildDetailSeries(
    totals,
    (m) => Object.fromEntries(Object.entries(m.debts).map(([id, v]) => [id, Math.abs(v)])),
    colorFor,
    (id) => `${nameFor(id)} (owed)`
  );
  return [...owned, ...owed];
}
