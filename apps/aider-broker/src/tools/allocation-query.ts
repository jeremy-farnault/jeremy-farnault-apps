import {
  db,
  financerAssetEntries,
  financerAssetSources,
  financerHoldingValues,
  financerHoldings,
  financerSplits,
  financerTargets,
  financerUserSettings,
  getMonthExchangeRates,
  userSettings,
} from "@jf/db";
import {
  HOME_BIAS_DEFAULT,
  type PortfolioSnapshot,
  SPLIT_DIMENSIONS,
  type SplitDimension,
  type SplitRow,
  type Target,
  isAssetClass,
  isTargetProfile,
  toAssetKind,
} from "@jf/financer-portfolio";
import { and, eq, max } from "drizzle-orm";

/**
 * The latest month the user logged an asset or a holding value in, as YYYY-MM; null when
 * they never have.
 */
export async function latestPortfolioMonth(userId: string): Promise<string | null> {
  const [[entries], [holdings]] = await Promise.all([
    db
      .select({ month: max(financerAssetEntries.month) })
      .from(financerAssetEntries)
      .where(eq(financerAssetEntries.userId, userId)),
    db
      .select({ month: max(financerHoldingValues.month) })
      .from(financerHoldingValues)
      .where(eq(financerHoldingValues.userId, userId)),
  ]);
  const months = [entries?.month, holdings?.month].filter((m): m is string => !!m);
  return months.length ? (months.sort().at(-1) ?? null) : null;
}

type SplitRecord = {
  holdingId: string | null;
  sourceId: string | null;
  dimension: string;
  bucket: string;
  percent: string;
};

function splitsFor(rows: SplitRecord[], owner: "holdingId" | "sourceId", id: string): SplitRow[] {
  return rows.flatMap((row) =>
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
}

/**
 * The month snapshot Financer's Portfolio tab computes from, read the way Financer reads it
 * (`getPortfolioSnapshot` in the app): every asset source with its month value and splits,
 * every holding with its month value and splits, the home currency, the month's rates (live
 * for the current month), the home-bias threshold and the target.
 */
export async function getPortfolioSnapshot(
  userId: string,
  month: string
): Promise<PortfolioSnapshot> {
  const [sources, entries, holdings, values, splits, settings, targetRows, home, monthRates] =
    await Promise.all([
      db
        .select({
          id: financerAssetSources.id,
          name: financerAssetSources.name,
          kind: financerAssetSources.kind,
          currency: financerAssetSources.currency,
          investable: financerAssetSources.investable,
          labels: financerAssetSources.labels,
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
          labels: financerHoldings.labels,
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
      db
        .select({
          homeBiasThreshold: financerUserSettings.homeBiasThreshold,
          targetProfile: financerUserSettings.targetProfile,
        })
        .from(financerUserSettings)
        .where(eq(financerUserSettings.userId, userId)),
      db
        .select({ assetClass: financerTargets.assetClass, percent: financerTargets.percent })
        .from(financerTargets)
        .where(eq(financerTargets.userId, userId)),
      db
        .select({ homeCurrency: userSettings.homeCurrency })
        .from(userSettings)
        .where(eq(userSettings.userId, userId))
        .limit(1),
      getMonthExchangeRates([month]),
    ]);

  const sourceValues = new Map<string, number>();
  for (const entry of entries) {
    sourceValues.set(entry.sourceId, (sourceValues.get(entry.sourceId) ?? 0) + Number(entry.value));
  }
  const valueByHolding = new Map(values.map((v) => [v.holdingId, v]));
  const [setting] = settings;

  let target: Target | null = null;
  const profile = setting?.targetProfile;
  if (profile && isTargetProfile(profile)) {
    const percents: Target["percents"] = {};
    for (const row of targetRows) {
      if (isAssetClass(row.assetClass)) percents[row.assetClass] = Number(row.percent);
    }
    target = { profile, percents };
  }

  return {
    month,
    // The fleet-wide setting Financer uses, with the same default.
    homeCurrency: home[0]?.homeCurrency ?? "SEK",
    rates: monthRates[month] ?? {},
    homeBiasThreshold: setting ? Number(setting.homeBiasThreshold) : HOME_BIAS_DEFAULT,
    target,
    sources: sources.map((s) => ({
      id: s.id,
      name: s.name,
      kind: toAssetKind(s.kind),
      currency: s.currency,
      investable: s.investable,
      value: sourceValues.get(s.id) ?? null,
      // Flows only feed the checklist, which this tool doesn't report.
      flow: null,
      splits: splitsFor(splits, "sourceId", s.id),
      labels: s.labels,
    })),
    holdings: holdings.map((h) => {
      const v = valueByHolding.get(h.id);
      return {
        id: h.id,
        accountId: h.accountId,
        name: h.name,
        currency: h.currency,
        value: v ? Number(v.value) : null,
        quantity: v?.quantity != null ? Number(v.quantity) : null,
        splits: splitsFor(splits, "holdingId", h.id),
        labels: h.labels,
      };
    }),
  };
}
