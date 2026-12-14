import {
  db,
  financerAssetEntries,
  financerAssetSources,
  getMonthExchangeRates,
  userSettings,
} from "@jf/db";
import { and, eq } from "drizzle-orm";

/** What a source is in Financer: owned, or owed. */
export type AssetKind = "asset" | "debt";

export interface AssetRow {
  name: string;
  currency: string;
  kind: AssetKind;
  /** Signed, as Financer stores it: a debt's value is negative. */
  value: number;
}

export interface CurrentAssetsData {
  // Per-source asset values for the month, in each source's own currency.
  rows: AssetRow[];
  homeCurrency: string;
  // USD-based exchange-rate map (currency -> units per 1 USD) for the month: its month
  // rates, or the live rates for the current month, as Financer converts it.
  rates: Record<string, number>;
}

/**
 * Assemble the user's asset values for a given `month` (YYYY-MM), mirroring the
 * Financer app's `getAssetsForMonth`: `financerAssetEntries` joined to sources for
 * name/currency/kind, summed per (name, currency, kind) in their own currency. Debts
 * are negative, as stored, so a plain sum of every row is net worth. Also returns
 * the user's home currency and the month's exchange rates (through the same shared
 * reader as Financer, so both convert a month alike) so the caller can convert.
 */
export async function getCurrentAssets(userId: string, month: string): Promise<CurrentAssetsData> {
  const entryRows = await db
    .select({
      sourceId: financerAssetEntries.sourceId,
      name: financerAssetSources.name,
      currency: financerAssetSources.currency,
      kind: financerAssetSources.kind,
      value: financerAssetEntries.value,
    })
    .from(financerAssetEntries)
    .innerJoin(financerAssetSources, eq(financerAssetSources.id, financerAssetEntries.sourceId))
    .where(and(eq(financerAssetEntries.userId, userId), eq(financerAssetEntries.month, month)));

  const grouped = new Map<string, AssetRow>();
  for (const row of entryRows) {
    const kind: AssetKind = row.kind === "debt" ? "debt" : "asset";
    // By source, so two sources with the same name stay two rows.
    const key = row.sourceId;
    const value = Number(row.value);
    const existing = grouped.get(key);
    if (existing) existing.value += value;
    else grouped.set(key, { name: row.name, currency: row.currency, kind, value });
  }
  const rows = [...grouped.values()].sort((a, b) => a.name.localeCompare(b.name));

  const [settings] = await db
    .select({ homeCurrency: userSettings.homeCurrency })
    .from(userSettings)
    .where(eq(userSettings.userId, userId))
    .limit(1);
  // The fleet-wide setting Financer uses, with the same default.
  const homeCurrency = settings?.homeCurrency ?? "SEK";

  const rates = (await getMonthExchangeRates([month]))[month] ?? {};

  return { rows, homeCurrency, rates };
}
