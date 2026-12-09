import {
  db,
  financerAssetEntries,
  financerAssetSources,
  financerEntries,
  financerFlows,
  financerHoldingValues,
  financerHoldings,
  financerIncomeEntries,
  financerIncomeSources,
  financerSpendingCategories,
  financerSplits,
  financerTargets,
  financerUserSettings,
  getMonthCpi,
  getMonthExchangeRates,
  refreshCpiIfStale,
} from "@jf/db";
import { and, eq, inArray, lt, max } from "drizzle-orm";
import { type AssetKind, toAssetKind } from "./asset-kinds";
import { FI_DEFAULTS, HOME_BIAS_DEFAULT } from "./constants";
import { accountValue } from "./holdings";
import type { InsightsInput, InsightsRange } from "./insights";
import { type Rates, monthConverter } from "./month-rates";
import { type HoldingPoint, type PerformanceInput, holdingSeries } from "./performance";
import type { PortfolioSnapshot, SplitRow, Target } from "./portfolio";
import {
  SPLIT_DIMENSIONS,
  type SplitDimension,
  isAssetClass,
  isTargetProfile,
} from "./portfolio-lists";

function getCurrentMonth() {
  return new Date().toISOString().slice(0, 7);
}

export type SpendingRow = {
  category: string;
  currency: string;
  total: number;
};

export type SpendingEntryRow = {
  id: string;
  category: string;
  currency: string;
  value: number;
};

export type AssetRow = {
  sourceId: string;
  name: string;
  currency: string;
  kind: AssetKind;
  /** Signed: a debt's total is negative. */
  total: number;
};

export type AssetEntryRow = {
  id: string;
  sourceId: string;
  /** Signed: a debt's entry is negative. */
  value: number;
};

export type AssetSourceRow = {
  id: string;
  name: string;
  currency: string;
  color: string | null;
  kind: AssetKind;
  /** Locked until retirement (a pension): left out of runway. Never set on a debt. */
  locked: boolean;
  /** Counts in the Portfolio tab's investable picture. Never set on a debt. */
  investable: boolean;
  hasEntries: boolean;
  /** An account with holdings that still holds something: it can't change kind. */
  hasHoldings: boolean;
};

export type PortfolioHolding = {
  id: string;
  name: string;
  currency: string;
  ticker: string | null;
  /** The month's market value in the holding's currency; null when it has none that month. */
  value: number | null;
  /** The month's value converted into the home currency at the month's rates. */
  homeValue: number | null;
  quantity: number | null;
};

export type PortfolioAccount = {
  id: string;
  name: string;
  currency: string;
  color: string | null;
  /** Counts in the investable picture, so it takes a monthly net flow. */
  investable: boolean;
  /** Its net flow for the month in its currency; null when none is recorded. */
  flow: number | null;
  holdings: PortfolioHolding[];
  /** The month's value in the account's currency, from its holdings; null without values. */
  value: number | null;
  /**
   * The latest earlier month with holding values, offered as "Start from <month>" when the
   * viewed month has none for this account; null otherwise.
   */
  startFrom: string | null;
};

export type IncomeRow = {
  sourceId: string;
  name: string;
  currency: string;
  total: number;
};

export type IncomeEntryRow = {
  id: string;
  sourceId: string;
  value: number;
};

export type IncomeSourceRow = {
  id: string;
  name: string;
  currency: string;
  color: string | null;
  hasEntries: boolean;
};

export type SpendingCategoryRow = {
  id: string;
  name: string;
  color: string | null;
  hasEntries: boolean;
};

export type MonthlyTotals = {
  month: string;
  spending: number;
  /** What's owned, by source name. */
  assets: Record<string, number>;
  /** What's owed, by source name: negative, as stored. */
  debts: Record<string, number>;
  income: Record<string, number>;
  spendingByCategory: Record<string, number>;
};

export async function getSpendingForMonth(userId: string, month: string): Promise<SpendingRow[]> {
  const entries = await db
    .select({
      category: financerEntries.category,
      currency: financerEntries.currency,
      value: financerEntries.value,
    })
    .from(financerEntries)
    .where(and(eq(financerEntries.userId, userId), eq(financerEntries.month, month)));

  const totals = new Map<string, SpendingRow>();
  for (const row of entries) {
    const key = `${row.category}::${row.currency}`;
    const existing = totals.get(key);
    if (existing) {
      existing.total += Number(row.value);
    } else {
      totals.set(key, { category: row.category, currency: row.currency, total: Number(row.value) });
    }
  }

  return Array.from(totals.values()).sort(
    (a, b) => a.category.localeCompare(b.category) || a.currency.localeCompare(b.currency)
  );
}

export async function getSpendingEntriesForMonth(
  userId: string,
  month: string
): Promise<SpendingEntryRow[]> {
  const rows = await db
    .select({
      id: financerEntries.id,
      category: financerEntries.category,
      currency: financerEntries.currency,
      value: financerEntries.value,
    })
    .from(financerEntries)
    .where(and(eq(financerEntries.userId, userId), eq(financerEntries.month, month)));

  return rows.map((r) => ({
    id: r.id,
    category: r.category,
    currency: r.currency,
    value: Number(r.value),
  }));
}

export async function getAssetsForMonth(userId: string, month: string): Promise<AssetRow[]> {
  const entryRows = await db
    .select({
      sourceId: financerAssetEntries.sourceId,
      name: financerAssetSources.name,
      currency: financerAssetSources.currency,
      kind: financerAssetSources.kind,
      value: financerAssetEntries.value,
    })
    .from(financerAssetEntries)
    .innerJoin(financerAssetSources, eq(financerAssetEntries.sourceId, financerAssetSources.id))
    .where(and(eq(financerAssetEntries.userId, userId), eq(financerAssetEntries.month, month)));

  const totals = new Map<string, AssetRow>();
  for (const row of entryRows) {
    const existing = totals.get(row.sourceId);
    if (existing) {
      existing.total += Number(row.value);
    } else {
      totals.set(row.sourceId, {
        sourceId: row.sourceId,
        name: row.name,
        currency: row.currency,
        kind: toAssetKind(row.kind),
        total: Number(row.value),
      });
    }
  }

  return Array.from(totals.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export async function getAssetEntriesForMonth(
  userId: string,
  month: string
): Promise<AssetEntryRow[]> {
  const rows = await db
    .select({
      id: financerAssetEntries.id,
      sourceId: financerAssetEntries.sourceId,
      value: financerAssetEntries.value,
    })
    .from(financerAssetEntries)
    .where(and(eq(financerAssetEntries.userId, userId), eq(financerAssetEntries.month, month)));

  return rows.map((r) => ({ id: r.id, sourceId: r.sourceId, value: Number(r.value) }));
}

export async function getAssetsAvailableMonths(userId: string): Promise<string[]> {
  const entryMonths = await db
    .selectDistinct({ month: financerAssetEntries.month })
    .from(financerAssetEntries)
    .where(eq(financerAssetEntries.userId, userId));

  const currentMonth = getCurrentMonth();
  const all = new Set(entryMonths.map((r) => r.month));
  all.delete(currentMonth);

  const past = Array.from(all).sort((a, b) => b.localeCompare(a));
  return [currentMonth, ...past];
}

export async function getAssetSources(userId: string): Promise<AssetSourceRow[]> {
  const [sources, entrySources, holdingAccounts] = await Promise.all([
    db
      .select({
        id: financerAssetSources.id,
        name: financerAssetSources.name,
        currency: financerAssetSources.currency,
        color: financerAssetSources.color,
        kind: financerAssetSources.kind,
        locked: financerAssetSources.locked,
        investable: financerAssetSources.investable,
        createdAt: financerAssetSources.createdAt,
      })
      .from(financerAssetSources)
      .where(eq(financerAssetSources.userId, userId)),
    db
      .selectDistinct({ sourceId: financerAssetEntries.sourceId })
      .from(financerAssetEntries)
      .where(eq(financerAssetEntries.userId, userId)),
    db
      .selectDistinct({ accountId: financerHoldings.accountId })
      .from(financerHoldings)
      .where(eq(financerHoldings.userId, userId)),
  ]);

  const sourceIdsWithEntries = new Set(entrySources.map((r) => r.sourceId));
  const accountIdsWithHoldings = new Set(holdingAccounts.map((r) => r.accountId));
  return sources
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .map(({ createdAt: _, ...s }) => ({
      ...s,
      kind: toAssetKind(s.kind),
      hasEntries: sourceIdsWithEntries.has(s.id),
      hasHoldings: accountIdsWithHoldings.has(s.id),
    }));
}

/**
 * The Portfolio tab's accounts with holdings, oldest first, each with its holdings (oldest
 * first) and their values for the month (also in the home currency), the account's value
 * from them, all at the month's `rates`, and the month it can start from when it has none.
 */
export async function getPortfolioAccounts(
  userId: string,
  month: string,
  rates: Record<string, number>,
  homeCurrency: string
): Promise<PortfolioAccount[]> {
  const [accounts, holdings, values, earlierMonths, flows] = await Promise.all([
    db
      .select({
        id: financerAssetSources.id,
        name: financerAssetSources.name,
        currency: financerAssetSources.currency,
        color: financerAssetSources.color,
        investable: financerAssetSources.investable,
        createdAt: financerAssetSources.createdAt,
      })
      .from(financerAssetSources)
      .where(
        and(eq(financerAssetSources.userId, userId), eq(financerAssetSources.kind, "holdings"))
      ),
    db
      .select({
        id: financerHoldings.id,
        accountId: financerHoldings.accountId,
        name: financerHoldings.name,
        currency: financerHoldings.currency,
        ticker: financerHoldings.ticker,
        createdAt: financerHoldings.createdAt,
      })
      .from(financerHoldings)
      .where(eq(financerHoldings.userId, userId)),
    db
      .select({
        holdingId: financerHoldingValues.holdingId,
        value: financerHoldingValues.value,
        quantity: financerHoldingValues.quantity,
      })
      .from(financerHoldingValues)
      .where(and(eq(financerHoldingValues.userId, userId), eq(financerHoldingValues.month, month))),
    db
      .select({ accountId: financerHoldings.accountId, month: max(financerHoldingValues.month) })
      .from(financerHoldingValues)
      .innerJoin(financerHoldings, eq(financerHoldingValues.holdingId, financerHoldings.id))
      .where(and(eq(financerHoldingValues.userId, userId), lt(financerHoldingValues.month, month)))
      .groupBy(financerHoldings.accountId),
    getFlowsForMonth(userId, month),
  ]);

  const valueByHolding = new Map(values.map((v) => [v.holdingId, v]));
  const latestEarlierMonth = new Map(earlierMonths.map((r) => [r.accountId, r.month]));
  const byCreation = (a: { createdAt: Date }, b: { createdAt: Date }) =>
    a.createdAt.getTime() - b.createdAt.getTime();

  return accounts.sort(byCreation).map(({ createdAt: _, ...account }) => {
    const accountHoldings: PortfolioHolding[] = holdings
      .filter((h) => h.accountId === account.id)
      .sort(byCreation)
      .map((h) => {
        const v = valueByHolding.get(h.id);
        const value = v ? Number(v.value) : null;
        return {
          id: h.id,
          name: h.name,
          currency: h.currency,
          ticker: h.ticker,
          value,
          homeValue:
            value === null
              ? null
              : accountValue([{ value, currency: h.currency }], homeCurrency, rates),
          quantity: v?.quantity != null ? Number(v.quantity) : null,
        };
      });
    const valued = accountHoldings.flatMap((h) =>
      h.value === null ? [] : [{ value: h.value, currency: h.currency }]
    );
    return {
      ...account,
      flow: flows.get(account.id) ?? null,
      holdings: accountHoldings,
      value: accountValue(valued, account.currency, rates),
      startFrom: valued.length === 0 ? (latestEarlierMonth.get(account.id) ?? null) : null,
    };
  });
}

/** Each source's recorded net flow for the month, by source id. */
async function getFlowsForMonth(userId: string, month: string): Promise<Map<string, number>> {
  const rows = await db
    .select({ sourceId: financerFlows.sourceId, amount: financerFlows.amount })
    .from(financerFlows)
    .where(and(eq(financerFlows.userId, userId), eq(financerFlows.month, month)));
  return new Map(rows.map((r) => [r.sourceId, Number(r.amount)]));
}

/**
 * The month snapshot the portfolio module computes from: every asset source with its value
 * for the month (its entries summed) and its splits, every holding with its value, quantity
 * and splits for the month, at the month's `rates`.
 */
export async function getPortfolioSnapshot(
  userId: string,
  month: string,
  rates: Rates,
  homeCurrency: string
): Promise<PortfolioSnapshot> {
  const [sources, entries, holdings, values, splits, homeBiasThreshold, target, flows] =
    await Promise.all([
      db
        .select({
          id: financerAssetSources.id,
          name: financerAssetSources.name,
          kind: financerAssetSources.kind,
          currency: financerAssetSources.currency,
          investable: financerAssetSources.investable,
          createdAt: financerAssetSources.createdAt,
        })
        .from(financerAssetSources)
        .where(eq(financerAssetSources.userId, userId)),
      db
        .select({ sourceId: financerAssetEntries.sourceId, value: financerAssetEntries.value })
        .from(financerAssetEntries)
        .where(and(eq(financerAssetEntries.userId, userId), eq(financerAssetEntries.month, month))),
      db
        .select({
          id: financerHoldings.id,
          accountId: financerHoldings.accountId,
          name: financerHoldings.name,
          currency: financerHoldings.currency,
          createdAt: financerHoldings.createdAt,
        })
        .from(financerHoldings)
        .where(eq(financerHoldings.userId, userId)),
      db
        .select({
          holdingId: financerHoldingValues.holdingId,
          value: financerHoldingValues.value,
          quantity: financerHoldingValues.quantity,
        })
        .from(financerHoldingValues)
        .where(
          and(eq(financerHoldingValues.userId, userId), eq(financerHoldingValues.month, month))
        ),
      db
        .select({
          holdingId: financerSplits.holdingId,
          sourceId: financerSplits.sourceId,
          dimension: financerSplits.dimension,
          bucket: financerSplits.bucket,
          percent: financerSplits.percent,
        })
        .from(financerSplits)
        .where(eq(financerSplits.userId, userId)),
      getHomeBiasThreshold(userId),
      getTarget(userId),
      getFlowsForMonth(userId, month),
    ]);

  const sourceValues = new Map<string, number>();
  for (const entry of entries) {
    sourceValues.set(entry.sourceId, (sourceValues.get(entry.sourceId) ?? 0) + Number(entry.value));
  }
  const valueByHolding = new Map(values.map((v) => [v.holdingId, v]));
  const splitsOf = (owner: "holdingId" | "sourceId", id: string): SplitRow[] =>
    splits.flatMap((row) =>
      row[owner] === id && (SPLIT_DIMENSIONS as readonly string[]).includes(row.dimension)
        ? [
            {
              dimension: row.dimension as SplitDimension,
              bucket: row.bucket,
              percent: Number(row.percent),
            },
          ]
        : []
    );
  const byCreation = (a: { createdAt: Date }, b: { createdAt: Date }) =>
    a.createdAt.getTime() - b.createdAt.getTime();

  return {
    month,
    homeCurrency,
    rates,
    homeBiasThreshold,
    target,
    sources: sources.sort(byCreation).map(({ createdAt: _, ...s }) => ({
      ...s,
      kind: toAssetKind(s.kind),
      value: sourceValues.get(s.id) ?? null,
      flow: flows.get(s.id) ?? null,
      splits: splitsOf("sourceId", s.id),
    })),
    holdings: holdings.sort(byCreation).map(({ createdAt: _, ...h }) => {
      const v = valueByHolding.get(h.id);
      return {
        ...h,
        value: v ? Number(v.value) : null,
        quantity: v?.quantity != null ? Number(v.quantity) : null,
        splits: splitsOf("holdingId", h.id),
      };
    }),
  };
}

export async function getIncomeForMonth(userId: string, month: string): Promise<IncomeRow[]> {
  const entryRows = await db
    .select({
      sourceId: financerIncomeEntries.sourceId,
      name: financerIncomeSources.name,
      currency: financerIncomeSources.currency,
      value: financerIncomeEntries.value,
    })
    .from(financerIncomeEntries)
    .innerJoin(financerIncomeSources, eq(financerIncomeEntries.sourceId, financerIncomeSources.id))
    .where(and(eq(financerIncomeEntries.userId, userId), eq(financerIncomeEntries.month, month)));

  const totals = new Map<string, IncomeRow>();
  for (const row of entryRows) {
    const existing = totals.get(row.sourceId);
    if (existing) {
      existing.total += Number(row.value);
    } else {
      totals.set(row.sourceId, {
        sourceId: row.sourceId,
        name: row.name,
        currency: row.currency,
        total: Number(row.value),
      });
    }
  }

  return Array.from(totals.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export async function getIncomeEntriesForMonth(
  userId: string,
  month: string
): Promise<IncomeEntryRow[]> {
  const rows = await db
    .select({
      id: financerIncomeEntries.id,
      sourceId: financerIncomeEntries.sourceId,
      value: financerIncomeEntries.value,
    })
    .from(financerIncomeEntries)
    .where(and(eq(financerIncomeEntries.userId, userId), eq(financerIncomeEntries.month, month)));

  return rows.map((r) => ({ id: r.id, sourceId: r.sourceId, value: Number(r.value) }));
}

export async function getIncomeAvailableMonths(userId: string): Promise<string[]> {
  const entryMonths = await db
    .selectDistinct({ month: financerIncomeEntries.month })
    .from(financerIncomeEntries)
    .where(eq(financerIncomeEntries.userId, userId));

  const currentMonth = getCurrentMonth();
  const all = new Set(entryMonths.map((r) => r.month));
  all.delete(currentMonth);

  const past = Array.from(all).sort((a, b) => b.localeCompare(a));
  return [currentMonth, ...past];
}

export async function getIncomeSources(userId: string): Promise<IncomeSourceRow[]> {
  const [sources, entrySources] = await Promise.all([
    db
      .select({
        id: financerIncomeSources.id,
        name: financerIncomeSources.name,
        currency: financerIncomeSources.currency,
        color: financerIncomeSources.color,
        createdAt: financerIncomeSources.createdAt,
      })
      .from(financerIncomeSources)
      .where(eq(financerIncomeSources.userId, userId)),
    db
      .selectDistinct({ sourceId: financerIncomeEntries.sourceId })
      .from(financerIncomeEntries)
      .where(eq(financerIncomeEntries.userId, userId)),
  ]);

  const sourceIdsWithEntries = new Set(entrySources.map((r) => r.sourceId));
  return sources
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .map(({ createdAt: _, ...s }) => ({ ...s, hasEntries: sourceIdsWithEntries.has(s.id) }));
}

export async function getSpendingCategories(userId: string): Promise<SpendingCategoryRow[]> {
  const categories = await db
    .select({
      id: financerSpendingCategories.id,
      name: financerSpendingCategories.name,
      color: financerSpendingCategories.color,
      createdAt: financerSpendingCategories.createdAt,
    })
    .from(financerSpendingCategories)
    .where(eq(financerSpendingCategories.userId, userId));

  if (categories.length === 0) return [];

  const names = categories.map((c) => c.name);
  const entriesUsing = await db
    .selectDistinct({ category: financerEntries.category })
    .from(financerEntries)
    .where(and(eq(financerEntries.userId, userId), inArray(financerEntries.category, names)));

  const usedNames = new Set(entriesUsing.map((r) => r.category));

  return categories
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .map(({ createdAt: _, ...c }) => ({ ...c, hasEntries: usedNames.has(c.name) }));
}

export async function getAvailableMonths(userId: string): Promise<string[]> {
  const entryMonths = await db
    .selectDistinct({ month: financerEntries.month })
    .from(financerEntries)
    .where(eq(financerEntries.userId, userId));

  const currentMonth = getCurrentMonth();
  const all = new Set(entryMonths.map((r) => r.month));
  all.delete(currentMonth);

  const past = Array.from(all).sort((a, b) => b.localeCompare(a));
  return [currentMonth, ...past];
}

export async function getHomeCurrency(userId: string): Promise<string> {
  const [row] = await db
    .select({ homeCurrency: financerUserSettings.homeCurrency })
    .from(financerUserSettings)
    .where(eq(financerUserSettings.userId, userId));
  return row?.homeCurrency ?? "USD";
}

/** Insights' FI assumptions, as fractions: the user's own, or the defaults. */
/** The home-bias threshold, as a fraction; the default until the user sets one. */
export async function getHomeBiasThreshold(userId: string): Promise<number> {
  const [row] = await db
    .select({ threshold: financerUserSettings.homeBiasThreshold })
    .from(financerUserSettings)
    .where(eq(financerUserSettings.userId, userId));
  return row ? Number(row.threshold) : HOME_BIAS_DEFAULT;
}

/** The Portfolio target: its percents and the profile it started from; null until one is picked. */
export async function getTarget(userId: string): Promise<Target | null> {
  const [[settings], rows] = await Promise.all([
    db
      .select({ profile: financerUserSettings.targetProfile })
      .from(financerUserSettings)
      .where(eq(financerUserSettings.userId, userId)),
    db
      .select({ assetClass: financerTargets.assetClass, percent: financerTargets.percent })
      .from(financerTargets)
      .where(eq(financerTargets.userId, userId)),
  ]);
  const profile = settings?.profile;
  if (!profile || !isTargetProfile(profile)) return null;
  const percents: Target["percents"] = {};
  for (const row of rows) {
    if (isAssetClass(row.assetClass)) percents[row.assetClass] = Number(row.percent);
  }
  return { profile, percents };
}

export async function getFiAssumptions(
  userId: string
): Promise<{ withdrawalRate: number; realReturn: number }> {
  const [row] = await db
    .select({
      withdrawalRate: financerUserSettings.fiWithdrawalRate,
      realReturn: financerUserSettings.fiRealReturn,
    })
    .from(financerUserSettings)
    .where(eq(financerUserSettings.userId, userId));
  return row
    ? { withdrawalRate: Number(row.withdrawalRate), realReturn: Number(row.realReturn) }
    : { withdrawalRate: FI_DEFAULTS.withdrawalRate, realReturn: FI_DEFAULTS.realReturn };
}

export async function getMonthlyTotals(userId: string, months: string[]): Promise<MonthlyTotals[]> {
  if (months.length === 0) return [];

  const [entries, assetRows, incomeRows, rates, homeCurrency] = await Promise.all([
    db
      .select({
        month: financerEntries.month,
        category: financerEntries.category,
        value: financerEntries.value,
        currency: financerEntries.currency,
      })
      .from(financerEntries)
      .where(and(eq(financerEntries.userId, userId), inArray(financerEntries.month, months))),
    db
      .select({
        month: financerAssetEntries.month,
        value: financerAssetEntries.value,
        name: financerAssetSources.name,
        currency: financerAssetSources.currency,
        kind: financerAssetSources.kind,
      })
      .from(financerAssetEntries)
      .innerJoin(financerAssetSources, eq(financerAssetEntries.sourceId, financerAssetSources.id))
      .where(
        and(eq(financerAssetEntries.userId, userId), inArray(financerAssetEntries.month, months))
      ),
    db
      .select({
        month: financerIncomeEntries.month,
        value: financerIncomeEntries.value,
        name: financerIncomeSources.name,
        currency: financerIncomeSources.currency,
      })
      .from(financerIncomeEntries)
      .innerJoin(
        financerIncomeSources,
        eq(financerIncomeEntries.sourceId, financerIncomeSources.id)
      )
      .where(
        and(eq(financerIncomeEntries.userId, userId), inArray(financerIncomeEntries.month, months))
      ),
    getMonthExchangeRates(months),
    getHomeCurrency(userId),
  ]);

  // Each month converts at its own month rates (the current month at the live rates).
  const convert = monthConverter(rates, homeCurrency);

  const result = new Map<string, MonthlyTotals>(
    months.map((m) => [
      m,
      { month: m, spending: 0, assets: {}, debts: {}, income: {}, spendingByCategory: {} },
    ])
  );

  for (const row of entries) {
    const entry = result.get(row.month);
    if (entry) {
      const converted = convert(row.value, row.currency, row.month);
      entry.spending += converted;
      entry.spendingByCategory[row.category] =
        (entry.spendingByCategory[row.category] ?? 0) + converted;
    }
  }

  for (const row of assetRows) {
    const entry = result.get(row.month);
    if (entry) {
      const bucket = toAssetKind(row.kind) === "debt" ? entry.debts : entry.assets;
      bucket[row.name] = (bucket[row.name] ?? 0) + convert(row.value, row.currency, row.month);
    }
  }

  for (const row of incomeRows) {
    const entry = result.get(row.month);
    if (entry) {
      entry.income[row.name] =
        (entry.income[row.name] ?? 0) + convert(row.value, row.currency, row.month);
    }
  }

  return months.map((m) => result.get(m)!);
}

/**
 * Everything the Insights tab reads: the whole history, each row in its own currency, with
 * the month rates for every month in it and the home currency. `buildInsights` does the rest.
 */
/**
 * What the performance module computes from: every asset source, every asset entry and net
 * flow, the month rates for every month they touch plus the current and viewed months.
 */
/** Each holding's value over time in the home currency, for the lines on Portfolio › Allocation. */
export async function getHoldingHistory(
  userId: string,
  homeCurrency: string
): Promise<Record<string, HoldingPoint[]>> {
  const [holdings, holdingValues] = await Promise.all([
    db
      .select({ id: financerHoldings.id, currency: financerHoldings.currency })
      .from(financerHoldings)
      .where(eq(financerHoldings.userId, userId)),
    db
      .select({
        holdingId: financerHoldingValues.holdingId,
        month: financerHoldingValues.month,
        value: financerHoldingValues.value,
      })
      .from(financerHoldingValues)
      .where(eq(financerHoldingValues.userId, userId)),
  ]);
  const monthRates = await getMonthExchangeRates([...new Set(holdingValues.map((v) => v.month))]);
  return holdingSeries({ holdings, holdingValues, monthRates, homeCurrency });
}

export async function getPerformanceInput(
  userId: string,
  range: InsightsRange,
  currentMonth: string,
  month: string
): Promise<PerformanceInput> {
  const [sources, values, flows, homeCurrency, holdings, holdingValues, splits] = await Promise.all(
    [
      db
        .select({
          id: financerAssetSources.id,
          name: financerAssetSources.name,
          kind: financerAssetSources.kind,
          investable: financerAssetSources.investable,
          currency: financerAssetSources.currency,
          color: financerAssetSources.color,
          createdAt: financerAssetSources.createdAt,
        })
        .from(financerAssetSources)
        .where(eq(financerAssetSources.userId, userId)),
      db
        .select({
          sourceId: financerAssetEntries.sourceId,
          month: financerAssetEntries.month,
          value: financerAssetEntries.value,
        })
        .from(financerAssetEntries)
        .where(eq(financerAssetEntries.userId, userId)),
      db
        .select({
          sourceId: financerFlows.sourceId,
          month: financerFlows.month,
          amount: financerFlows.amount,
        })
        .from(financerFlows)
        .where(eq(financerFlows.userId, userId)),
      getHomeCurrency(userId),
      db
        .select({
          id: financerHoldings.id,
          accountId: financerHoldings.accountId,
          currency: financerHoldings.currency,
        })
        .from(financerHoldings)
        .where(eq(financerHoldings.userId, userId)),
      db
        .select({
          holdingId: financerHoldingValues.holdingId,
          month: financerHoldingValues.month,
          value: financerHoldingValues.value,
        })
        .from(financerHoldingValues)
        .where(eq(financerHoldingValues.userId, userId)),
      db
        .select({
          holdingId: financerSplits.holdingId,
          sourceId: financerSplits.sourceId,
          dimension: financerSplits.dimension,
          bucket: financerSplits.bucket,
          percent: financerSplits.percent,
        })
        .from(financerSplits)
        .where(eq(financerSplits.userId, userId)),
    ]
  );
  const splitsOf = (owner: "holdingId" | "sourceId", id: string): SplitRow[] =>
    splits.flatMap((row) =>
      row[owner] === id && (SPLIT_DIMENSIONS as readonly string[]).includes(row.dimension)
        ? [
            {
              dimension: row.dimension as SplitDimension,
              bucket: row.bucket,
              percent: Number(row.percent),
            },
          ]
        : []
    );
  const months = [
    ...new Set([...values, ...flows].map((row) => row.month).concat(currentMonth, month)),
  ];
  const monthRates = await getMonthExchangeRates(months);

  return {
    sources: sources
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map(({ createdAt: _, ...s }) => ({
        ...s,
        kind: toAssetKind(s.kind),
        splits: splitsOf("sourceId", s.id),
      })),
    holdings: holdings.map((h) => ({ ...h, splits: splitsOf("holdingId", h.id) })),
    holdingValues,
    values,
    flows,
    monthRates,
    homeCurrency,
    range,
    currentMonth,
    month,
  };
}

export async function getInsightsInput(
  userId: string,
  range: InsightsRange,
  currentMonth: string
): Promise<InsightsInput> {
  const [spending, income, assets, homeCurrency] = await Promise.all([
    db
      .select({
        month: financerEntries.month,
        category: financerEntries.category,
        value: financerEntries.value,
        currency: financerEntries.currency,
      })
      .from(financerEntries)
      .where(eq(financerEntries.userId, userId)),
    db
      .select({
        month: financerIncomeEntries.month,
        sourceId: financerIncomeEntries.sourceId,
        name: financerIncomeSources.name,
        value: financerIncomeEntries.value,
        currency: financerIncomeSources.currency,
      })
      .from(financerIncomeEntries)
      .innerJoin(
        financerIncomeSources,
        eq(financerIncomeEntries.sourceId, financerIncomeSources.id)
      )
      .where(eq(financerIncomeEntries.userId, userId)),
    db
      .select({
        month: financerAssetEntries.month,
        sourceId: financerAssetEntries.sourceId,
        value: financerAssetEntries.value,
        currency: financerAssetSources.currency,
        kind: financerAssetSources.kind,
        locked: financerAssetSources.locked,
      })
      .from(financerAssetEntries)
      .innerJoin(financerAssetSources, eq(financerAssetEntries.sourceId, financerAssetSources.id))
      .where(eq(financerAssetEntries.userId, userId)),
    getHomeCurrency(userId),
    refreshCpiIfStale(),
  ]);
  const [fi, cpi] = await Promise.all([getFiAssumptions(userId), getMonthCpi(homeCurrency)]);

  const months = [
    ...new Set([...spending, ...income, ...assets].map((row) => row.month).concat(currentMonth)),
  ];
  const monthRates = await getMonthExchangeRates(months);

  return {
    spending,
    income,
    assets: assets.map((row) => ({ ...row, kind: toAssetKind(row.kind) })),
    monthRates,
    homeCurrency,
    range,
    currentMonth,
    fi,
    cpi,
  };
}
