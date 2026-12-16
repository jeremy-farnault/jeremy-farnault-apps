"use server";

import { requireAppAccess } from "@jf/auth";
import { ActionError, action } from "@jf/auth/action";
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
  getMonthExchangeRates,
  userSettings,
  withTransaction,
} from "@jf/db";
import {
  ASSET_CLASSES,
  MAX_LABELS,
  MAX_LABEL_LENGTH,
  SPLIT_DIMENSIONS,
  type Splits,
  type TargetProfile,
  isAssetClass,
  isBucket,
  isTargetProfile,
  normalizeLabels,
} from "@jf/financer-portfolio";
import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import {
  type AssetKind,
  isAssetKind,
  kindChangeFlipsSign,
  kindChangeRefusal,
  storedAssetValue,
  toAssetKind,
} from "./asset-kinds";
import {
  planSourceCombine,
  planSpendingCombine,
  sameTotals,
  sourceTotals,
  spendingTotals,
} from "./combine";
import { CURRENCIES } from "./constants";
import { accountValue } from "./holdings";
import { withUniqueName } from "./unique-name";

export type SpendingEntryInput = { category: string; value: string; currency: string };

/**
 * Saves the rows of one Log spending session as spending entries of `month`, all or none:
 * every row is checked first, and they go in as a single insert, which Postgres applies as a
 * whole or not at all. So a failed save stores nothing, and retrying it can't duplicate rows.
 */
export const createSpendingEntries = action(async function createSpendingEntries(
  month: string,
  rows: SpendingEntryInput[]
): Promise<void> {
  if (!/^\d{4}-\d{2}$/.test(month)) throw new ActionError("Invalid month");
  if (rows.length === 0) return;
  rows.forEach((row, i) => {
    const line = rows.length > 1 ? ` (row ${i + 1})` : "";
    if (!row.category.trim()) throw new ActionError(`Category is required${line}`);
    const value = Number(row.value);
    if (!value || value <= 0) throw new ActionError(`Value must be a positive number${line}`);
    if (!(CURRENCIES as readonly string[]).includes(row.currency)) {
      throw new ActionError(`Unsupported currency ${row.currency}${line}`);
    }
  });

  const userId = await requireAppAccess("financer");
  await db.insert(financerEntries).values(
    rows.map((row) => ({
      userId,
      category: row.category,
      value: row.value,
      currency: row.currency,
      month,
    }))
  );
  revalidatePath("/", "layout");
});

export const updateSpendingEntry = action(async function updateSpendingEntry(
  id: string,
  data: { category: string; currency: string; value: string }
): Promise<void> {
  if (!data.category.trim()) throw new ActionError("Category is required");
  const numericValue = Number(data.value);
  if (!numericValue || numericValue <= 0) throw new ActionError("Value must be a positive number");
  const userId = await requireAppAccess("financer");
  await db
    .update(financerEntries)
    .set({
      category: data.category,
      currency: data.currency,
      value: data.value,
      updatedAt: new Date(),
    })
    .where(and(eq(financerEntries.id, id), eq(financerEntries.userId, userId)));
  revalidatePath("/", "layout");
});

export const deleteSpendingEntry = action(async function deleteSpendingEntry(
  id: string
): Promise<void> {
  const userId = await requireAppAccess("financer");
  await db
    .delete(financerEntries)
    .where(and(eq(financerEntries.id, id), eq(financerEntries.userId, userId)));
  revalidatePath("/", "layout");
});

// ─── Spending category actions ────────────────────────────────────────────────

export const createSpendingCategory = action(async function createSpendingCategory(data: {
  name: string;
}): Promise<void> {
  if (!data.name.trim()) throw new ActionError("Name is required");
  const userId = await requireAppAccess("financer");
  const name = data.name.trim();
  await withUniqueName(name, () => db.insert(financerSpendingCategories).values({ userId, name }));
  revalidatePath("/", "layout");
});

export const updateSpendingCategory = action(async function updateSpendingCategory(
  id: string,
  data: { name: string }
): Promise<void> {
  if (!data.name.trim()) throw new ActionError("Name is required");
  const userId = await requireAppAccess("financer");
  const [existing] = await db
    .select({ name: financerSpendingCategories.name })
    .from(financerSpendingCategories)
    .where(
      and(eq(financerSpendingCategories.id, id), eq(financerSpendingCategories.userId, userId))
    );
  if (!existing) throw new ActionError("Category not found");
  const newName = data.name.trim();
  await withUniqueName(newName, () =>
    withTransaction(async (tx) => {
      await tx
        .update(financerSpendingCategories)
        .set({ name: newName, updatedAt: new Date() })
        .where(
          and(eq(financerSpendingCategories.id, id), eq(financerSpendingCategories.userId, userId))
        );
      if (existing.name !== newName) {
        await tx
          .update(financerEntries)
          .set({ category: newName, updatedAt: new Date() })
          .where(
            and(eq(financerEntries.userId, userId), eq(financerEntries.category, existing.name))
          );
      }
    })
  );
  revalidatePath("/", "layout");
});

export const deleteSpendingCategory = action(async function deleteSpendingCategory(
  id: string
): Promise<void> {
  const userId = await requireAppAccess("financer");
  const [category] = await db
    .select({ name: financerSpendingCategories.name })
    .from(financerSpendingCategories)
    .where(
      and(eq(financerSpendingCategories.id, id), eq(financerSpendingCategories.userId, userId))
    );
  if (!category) throw new ActionError("Category not found");
  const [entryUsing] = await db
    .select({ id: financerEntries.id })
    .from(financerEntries)
    .where(and(eq(financerEntries.userId, userId), eq(financerEntries.category, category.name)))
    .limit(1);
  if (entryUsing) throw new ActionError("This category has transactions assigned to it");
  await db
    .delete(financerSpendingCategories)
    .where(
      and(eq(financerSpendingCategories.id, id), eq(financerSpendingCategories.userId, userId))
    );
  revalidatePath("/", "layout");
});

// ─── Asset actions ────────────────────────────────────────────────────────────

export const createAssetSource = action(async function createAssetSource(data: {
  name: string;
  currency: string;
  kind: AssetKind;
  investable: boolean;
}): Promise<void> {
  if (!data.name.trim()) throw new ActionError("Name is required");
  if (!isSupportedCurrency(data.currency.trim().toUpperCase())) {
    throw new ActionError("Choose a supported currency");
  }
  if (!isAssetKind(data.kind)) throw new ActionError("Unknown kind");
  const userId = await requireAppAccess("financer");
  const name = data.name.trim();
  await withUniqueName(name, () =>
    db.insert(financerAssetSources).values({
      userId,
      name,
      currency: data.currency.trim().toUpperCase(),
      kind: data.kind,
      // A debt is never investable: what's owed stays out of the allocation.
      investable: data.kind !== "debt" && data.investable,
    })
  );
  revalidatePath("/", "layout");
});

export const updateAssetSource = action(async function updateAssetSource(
  id: string,
  data: { name: string; currency: string; kind: AssetKind; locked: boolean; investable: boolean }
): Promise<void> {
  if (!data.name.trim()) throw new ActionError("Name is required");
  if (!isSupportedCurrency(data.currency.trim().toUpperCase())) {
    throw new ActionError("Choose a supported currency");
  }
  if (!isAssetKind(data.kind)) throw new ActionError("Unknown kind");
  const userId = await requireAppAccess("financer");
  await withUniqueName(data.name.trim(), () =>
    withTransaction(async (tx) => {
      const [source] = await tx
        .select({ kind: financerAssetSources.kind })
        .from(financerAssetSources)
        .where(and(eq(financerAssetSources.id, id), eq(financerAssetSources.userId, userId)))
        .for("update");
      if (!source) throw new ActionError("Source not found");
      const fromKind = toAssetKind(source.kind);

      const [holding] = await tx
        .select({ id: financerHoldings.id })
        .from(financerHoldings)
        .where(and(eq(financerHoldings.accountId, id), eq(financerHoldings.userId, userId)))
        .limit(1);
      const refusal = kindChangeRefusal(fromKind, data.kind, !!holding);
      if (refusal) throw new ActionError(refusal);

      await tx
        .update(financerAssetSources)
        .set({
          name: data.name.trim(),
          currency: data.currency.trim().toUpperCase(),
          kind: data.kind,
          // A debt is never locked: the flag means "a pension I can't touch".
          locked: data.kind === "debt" ? false : data.locked,
          investable: data.kind !== "debt" && data.investable,
          updatedAt: new Date(),
        })
        .where(and(eq(financerAssetSources.id, id), eq(financerAssetSources.userId, userId)));

      // Switching between owned and owed flips the whole history with it, so a source is
      // never half asset, half debt. Switching to an account with holdings keeps its entries.
      if (kindChangeFlipsSign(fromKind, data.kind)) {
        await tx
          .update(financerAssetEntries)
          .set({ value: sql`-${financerAssetEntries.value}`, updatedAt: new Date() })
          .where(
            and(eq(financerAssetEntries.sourceId, id), eq(financerAssetEntries.userId, userId))
          );
      }

      // Only single-value assets carry tags: a debt has none, an account's holdings carry them.
      if (data.kind !== "asset") {
        await tx
          .delete(financerSplits)
          .where(and(eq(financerSplits.sourceId, id), eq(financerSplits.userId, userId)));
      }
    })
  );
  revalidatePath("/", "layout");
});

export const updateAssetSourceColor = action(async function updateAssetSourceColor(
  id: string,
  color: string
): Promise<void> {
  const userId = await requireAppAccess("financer");
  await db
    .update(financerAssetSources)
    .set({ color, updatedAt: new Date() })
    .where(and(eq(financerAssetSources.id, id), eq(financerAssetSources.userId, userId)));
  revalidatePath("/", "layout");
});

export const deleteAssetSource = action(async function deleteAssetSource(
  id: string
): Promise<void> {
  const userId = await requireAppAccess("financer");
  await db
    .delete(financerAssetSources)
    .where(and(eq(financerAssetSources.id, id), eq(financerAssetSources.userId, userId)));
  revalidatePath("/", "layout");
});

const VALUE_FROM_HOLDINGS = "This account's value comes from its holdings, on the Portfolio tab";

/**
 * Saves asset entries for `month`, all or none, like `insertIncomeEntries`. Each source must
 * be the user's and take typed amounts: an account with holdings is valued from them. The
 * user types positive amounts; the sign comes from the source's kind, here only.
 */
async function insertAssetEntries(userId: string, month: string, rows: LogRow[]): Promise<void> {
  if (!MONTH_PATTERN.test(month)) throw new ActionError("Invalid month");
  if (rows.length === 0) return;
  const ids = [...new Set(rows.map((r) => r.sourceId))];
  const sources = await db
    .select({ id: financerAssetSources.id, kind: financerAssetSources.kind })
    .from(financerAssetSources)
    .where(and(eq(financerAssetSources.userId, userId), inArray(financerAssetSources.id, ids)));
  const kinds = new Map(sources.map((s) => [s.id, toAssetKind(s.kind)]));
  const values = rows.map((row, i) => {
    const kind = kinds.get(row.sourceId);
    if (!kind) throw new ActionError("Source not found");
    if (kind === "holdings") throw new ActionError(VALUE_FROM_HOLDINGS);
    try {
      return { userId, sourceId: row.sourceId, value: storedAssetValue(kind, row.value), month };
    } catch (err) {
      if (err instanceof ActionError) throw new ActionError(`${err.message}${rowLabel(rows, i)}`);
      throw err;
    }
  });
  await db.insert(financerAssetEntries).values(values);
}

export const addAssetEntry = action(async function addAssetEntry(
  sourceId: string,
  month: string,
  value: string
): Promise<void> {
  const userId = await requireAppAccess("financer");
  await insertAssetEntries(userId, month, [{ sourceId, value }]);
  revalidatePath("/", "layout");
});

/** The Log assets modal's save: one month, several sources, all or none. */
export const addAssetEntries = action(async function addAssetEntries(
  month: string,
  rows: LogRow[]
): Promise<void> {
  const userId = await requireAppAccess("financer");
  await insertAssetEntries(userId, month, rows);
  revalidatePath("/", "layout");
});

export const updateAssetEntry = action(async function updateAssetEntry(
  id: string,
  value: string
): Promise<void> {
  const userId = await requireAppAccess("financer");
  const [entry] = await db
    .select({ kind: financerAssetSources.kind })
    .from(financerAssetEntries)
    .innerJoin(financerAssetSources, eq(financerAssetEntries.sourceId, financerAssetSources.id))
    .where(and(eq(financerAssetEntries.id, id), eq(financerAssetEntries.userId, userId)));
  if (!entry) throw new ActionError("Entry not found");
  const kind = toAssetKind(entry.kind);
  if (kind === "holdings") throw new ActionError(VALUE_FROM_HOLDINGS);
  const stored = storedAssetValue(kind, value);
  await db
    .update(financerAssetEntries)
    .set({ value: stored, updatedAt: new Date() })
    .where(and(eq(financerAssetEntries.id, id), eq(financerAssetEntries.userId, userId)));
  revalidatePath("/", "layout");
});

export const deleteAssetEntry = action(async function deleteAssetEntry(id: string): Promise<void> {
  const userId = await requireAppAccess("financer");
  const [entry] = await db
    .select({ kind: financerAssetSources.kind })
    .from(financerAssetEntries)
    .innerJoin(financerAssetSources, eq(financerAssetEntries.sourceId, financerAssetSources.id))
    .where(and(eq(financerAssetEntries.id, id), eq(financerAssetEntries.userId, userId)));
  if (!entry) throw new ActionError("Entry not found");
  if (toAssetKind(entry.kind) === "holdings") throw new ActionError(VALUE_FROM_HOLDINGS);
  await db
    .delete(financerAssetEntries)
    .where(and(eq(financerAssetEntries.id, id), eq(financerAssetEntries.userId, userId)));
  revalidatePath("/", "layout");
});

// ─── Holdings actions ─────────────────────────────────────────────────────────
// An account with holdings is valued from them. Every change to its holding values writes
// the account's value through for each month it touches, in the same transaction, as its
// single asset entry for that month, so Savings, Overview, Insights and Aider read it as before.

type Tx = Parameters<Parameters<typeof withTransaction>[0]>[0];
type HoldingsAccount = { id: string; currency: string };

const MONTH_PATTERN = /^\d{4}-\d{2}$/;

function isSupportedCurrency(currency: string): boolean {
  return (CURRENCIES as readonly string[]).includes(currency);
}

/** One of the user's accounts with holdings. Throws when it isn't theirs or isn't one. */
async function getHoldingsAccount(userId: string, accountId: string): Promise<HoldingsAccount> {
  const [account] = await db
    .select({
      id: financerAssetSources.id,
      currency: financerAssetSources.currency,
      kind: financerAssetSources.kind,
    })
    .from(financerAssetSources)
    .where(and(eq(financerAssetSources.id, accountId), eq(financerAssetSources.userId, userId)));
  if (!account) throw new ActionError("Account not found");
  if (toAssetKind(account.kind) !== "holdings") {
    throw new ActionError("This source isn't an account with holdings");
  }
  return { id: account.id, currency: account.currency };
}

/** One of the user's holdings, with its account. Throws when it isn't theirs. */
async function getHolding(
  userId: string,
  holdingId: string
): Promise<{ id: string; name: string; currency: string; account: HoldingsAccount }> {
  const [holding] = await db
    .select({
      id: financerHoldings.id,
      name: financerHoldings.name,
      currency: financerHoldings.currency,
      accountId: financerHoldings.accountId,
    })
    .from(financerHoldings)
    .where(and(eq(financerHoldings.id, holdingId), eq(financerHoldings.userId, userId)));
  if (!holding) throw new ActionError("Holding not found");
  const { accountId, ...rest } = holding;
  return { ...rest, account: await getHoldingsAccount(userId, accountId) };
}

/** The months in which a holding has a value. */
async function getHoldingMonths(userId: string, holdingId: string): Promise<string[]> {
  const rows = await db
    .select({ month: financerHoldingValues.month })
    .from(financerHoldingValues)
    .where(
      and(eq(financerHoldingValues.holdingId, holdingId), eq(financerHoldingValues.userId, userId))
    );
  return rows.map((r) => r.month);
}

/** Refuses a second holding with the same name and currency in one account. */
async function assertUniqueHolding(
  accountId: string,
  name: string,
  currency: string,
  exceptId?: string
): Promise<void> {
  const [existing] = await db
    .select({ id: financerHoldings.id })
    .from(financerHoldings)
    .where(
      and(
        eq(financerHoldings.accountId, accountId),
        eq(financerHoldings.name, name),
        eq(financerHoldings.currency, currency)
      )
    );
  if (existing && existing.id !== exceptId) {
    throw new ActionError(`This account already holds ${name} in ${currency}`);
  }
}

/**
 * Recomputes an account's value for each month from its holding values and stores it as the
 * account's single entry for that month. A month left with no values loses its entry.
 * `monthRates` are the months' rates, read before the transaction.
 */
async function writeAccountValues(
  tx: Tx,
  userId: string,
  account: HoldingsAccount,
  months: string[],
  monthRates: Record<string, Record<string, number>>
): Promise<void> {
  const touched = [...new Set(months)];
  if (touched.length === 0) return;
  // Three queries whatever the number of months: read every month's holding values, clear the
  // account's entries for those months, write back one total per month that has values.
  const values = await tx
    .select({
      month: financerHoldingValues.month,
      value: financerHoldingValues.value,
      currency: financerHoldings.currency,
    })
    .from(financerHoldingValues)
    .innerJoin(financerHoldings, eq(financerHoldingValues.holdingId, financerHoldings.id))
    .where(
      and(
        eq(financerHoldings.accountId, account.id),
        eq(financerHoldingValues.userId, userId),
        inArray(financerHoldingValues.month, touched)
      )
    );
  await tx
    .delete(financerAssetEntries)
    .where(
      and(
        eq(financerAssetEntries.sourceId, account.id),
        eq(financerAssetEntries.userId, userId),
        inArray(financerAssetEntries.month, touched)
      )
    );
  const entries = touched.flatMap((month) => {
    const total = accountValue(
      values.filter((v) => v.month === month),
      account.currency,
      monthRates[month] ?? {}
    );
    return total === null ? [] : [{ userId, sourceId: account.id, month, value: total.toFixed(2) }];
  });
  if (entries.length > 0) await tx.insert(financerAssetEntries).values(entries);
}

/** Adds a holding to an account with holdings: a name and a currency, optionally a ticker. */
export const createHolding = action(async function createHolding(
  accountId: string,
  data: { name: string; currency: string; ticker?: string }
): Promise<void> {
  const name = data.name.trim();
  if (!name) throw new ActionError("Name is required");
  if (!isSupportedCurrency(data.currency))
    throw new ActionError(`Unsupported currency ${data.currency}`);
  const userId = await requireAppAccess("financer");
  const account = await getHoldingsAccount(userId, accountId);
  await assertUniqueHolding(account.id, name, data.currency);
  await db.insert(financerHoldings).values({
    userId,
    accountId: account.id,
    name,
    currency: data.currency,
    ticker: data.ticker?.trim() || null,
  });
  revalidatePath("/", "layout");
});

/**
 * Renames a holding, or changes its currency or ticker. Its values are in its currency, so a
 * new currency rewrites the account's value in every month the holding has one.
 */
export const updateHolding = action(async function updateHolding(
  holdingId: string,
  data: { name: string; currency: string; ticker?: string }
): Promise<void> {
  const name = data.name.trim();
  if (!name) throw new ActionError("Name is required");
  if (!isSupportedCurrency(data.currency))
    throw new ActionError(`Unsupported currency ${data.currency}`);
  const userId = await requireAppAccess("financer");
  const holding = await getHolding(userId, holdingId);
  await assertUniqueHolding(holding.account.id, name, data.currency, holding.id);
  const months =
    holding.currency === data.currency ? [] : await getHoldingMonths(userId, holding.id);
  const monthRates = await getMonthExchangeRates(months);

  await withTransaction(async (tx) => {
    await tx
      .update(financerHoldings)
      .set({ name, currency: data.currency, ticker: data.ticker?.trim() || null })
      .where(and(eq(financerHoldings.id, holding.id), eq(financerHoldings.userId, userId)));
    await writeAccountValues(tx, userId, holding.account, months, monthRates);
  });
  revalidatePath("/", "layout");
});

/**
 * Sets a holding's market value for a month, in the holding's currency, with an optional
 * quantity, and writes its account's value for that month through.
 */
export const setHoldingValue = action(async function setHoldingValue(
  holdingId: string,
  month: string,
  data: { value: string; quantity?: string }
): Promise<void> {
  if (!MONTH_PATTERN.test(month)) throw new ActionError("Invalid month");
  const value = data.value.trim();
  if (!value || Number.isNaN(Number(value)) || Number(value) < 0) {
    throw new ActionError("Value must be a valid number");
  }
  const quantity = data.quantity?.trim() || null;
  if (quantity !== null && (Number.isNaN(Number(quantity)) || Number(quantity) < 0)) {
    throw new ActionError("Quantity must be a valid number");
  }
  const userId = await requireAppAccess("financer");
  const holding = await getHolding(userId, holdingId);
  const monthRates = await getMonthExchangeRates([month]);

  await withTransaction(async (tx) => {
    await tx
      .insert(financerHoldingValues)
      .values({ userId, holdingId: holding.id, month, value, quantity })
      .onConflictDoUpdate({
        target: [financerHoldingValues.holdingId, financerHoldingValues.month],
        set: { value, quantity, updatedAt: new Date() },
      });
    await writeAccountValues(tx, userId, holding.account, [month], monthRates);
  });
  revalidatePath("/", "layout");
});

/**
 * One of the user's sources that takes a net flow: owned (not a debt) and investable. Throws
 * otherwise, so a flow can't land where no return is computed.
 */
async function getFlowSource(userId: string, sourceId: string): Promise<void> {
  const [source] = await db
    .select({ kind: financerAssetSources.kind, investable: financerAssetSources.investable })
    .from(financerAssetSources)
    .where(and(eq(financerAssetSources.id, sourceId), eq(financerAssetSources.userId, userId)));
  if (!source) throw new ActionError("Source not found");
  if (toAssetKind(source.kind) === "debt") throw new ActionError("A debt has no net flow");
  if (!source.investable) throw new ActionError("Only an investable source has a net flow");
}

/**
 * Records a source's net flow for a month, in its currency: positive for money in, negative
 * for money out, 0 for a month where nothing moved. Replaces the month's flow if there is one.
 */
export const setFlow = action(async function setFlow(
  sourceId: string,
  month: string,
  amount: string
): Promise<void> {
  if (!MONTH_PATTERN.test(month)) throw new ActionError("Invalid month");
  const value = amount.trim();
  if (!value || !Number.isFinite(Number(value)))
    throw new ActionError("Flow must be a valid number");
  const userId = await requireAppAccess("financer");
  await getFlowSource(userId, sourceId);
  const stored = Number(value).toFixed(2);
  await db
    .insert(financerFlows)
    .values({ userId, sourceId, month, amount: stored })
    .onConflictDoUpdate({
      target: [financerFlows.sourceId, financerFlows.month],
      set: { amount: stored, updatedAt: new Date() },
    });
  revalidatePath("/", "layout");
});

/** One cell of the past-flows table: an amount to record, or "" to clear the flow. */
export type FlowChange = { sourceId: string; month: string; amount: string };

/**
 * Saves the past-flows table's changed cells, all or none: every cell is checked first, then
 * they're written in one transaction. A blank amount clears the flow (missing, not 0).
 */
export const setFlows = action(async function setFlows(changes: FlowChange[]): Promise<void> {
  if (changes.length === 0) return;
  for (const change of changes) {
    if (!MONTH_PATTERN.test(change.month)) throw new ActionError("Invalid month");
    const amount = change.amount.trim();
    if (amount && !Number.isFinite(Number(amount))) {
      throw new ActionError("Each flow must be a valid number");
    }
  }
  const userId = await requireAppAccess("financer");
  const ids = [...new Set(changes.map((c) => c.sourceId))];
  const sources = await db
    .select({
      id: financerAssetSources.id,
      kind: financerAssetSources.kind,
      investable: financerAssetSources.investable,
    })
    .from(financerAssetSources)
    .where(and(eq(financerAssetSources.userId, userId), inArray(financerAssetSources.id, ids)));
  for (const id of ids) {
    const source = sources.find((s) => s.id === id);
    if (!source) throw new ActionError("Source not found");
    if (toAssetKind(source.kind) === "debt" || !source.investable) {
      throw new ActionError("Only an investable source has a net flow");
    }
  }

  await withTransaction(async (tx) => {
    for (const { sourceId, month, amount } of changes) {
      const value = amount.trim();
      if (!value) {
        await tx
          .delete(financerFlows)
          .where(
            and(
              eq(financerFlows.userId, userId),
              eq(financerFlows.sourceId, sourceId),
              eq(financerFlows.month, month)
            )
          );
        continue;
      }
      const stored = Number(value).toFixed(2);
      await tx
        .insert(financerFlows)
        .values({ userId, sourceId, month, amount: stored })
        .onConflictDoUpdate({
          target: [financerFlows.sourceId, financerFlows.month],
          set: { amount: stored, updatedAt: new Date() },
        });
    }
  });
  revalidatePath("/", "layout");
});

/** Clears a source's net flow for a month: it's missing again, not 0. */
export const clearFlow = action(async function clearFlow(
  sourceId: string,
  month: string
): Promise<void> {
  if (!MONTH_PATTERN.test(month)) throw new ActionError("Invalid month");
  const userId = await requireAppAccess("financer");
  await db
    .delete(financerFlows)
    .where(
      and(
        eq(financerFlows.userId, userId),
        eq(financerFlows.sourceId, sourceId),
        eq(financerFlows.month, month)
      )
    );
  revalidatePath("/", "layout");
});

/**
 * Starts an account's month from its latest earlier month with holding values: copies every
 * value and quantity into `month` and writes the account's value through. Refused when the
 * month already has values for the account, so it can't run twice. Returns the copied month.
 */
export const startHoldingsMonth = action(async function startHoldingsMonth(
  accountId: string,
  month: string
): Promise<string> {
  if (!MONTH_PATTERN.test(month)) throw new ActionError("Invalid month");
  const userId = await requireAppAccess("financer");
  const account = await getHoldingsAccount(userId, accountId);
  const monthRates = await getMonthExchangeRates([month]);

  const accountValues = (tx: Tx) =>
    tx
      .select({
        holdingId: financerHoldingValues.holdingId,
        month: financerHoldingValues.month,
        value: financerHoldingValues.value,
        quantity: financerHoldingValues.quantity,
      })
      .from(financerHoldingValues)
      .innerJoin(financerHoldings, eq(financerHoldingValues.holdingId, financerHoldings.id))
      .$dynamic();

  const from = await withTransaction(async (tx) => {
    // Lock the account so two starts can't interleave.
    await tx
      .select({ id: financerAssetSources.id })
      .from(financerAssetSources)
      .where(eq(financerAssetSources.id, account.id))
      .for("update");

    const [existing] = await accountValues(tx)
      .where(
        and(eq(financerHoldings.accountId, account.id), eq(financerHoldingValues.month, month))
      )
      .limit(1);
    if (existing) throw new ActionError("This month already has values for this account");

    const [latest] = await accountValues(tx)
      .where(
        and(eq(financerHoldings.accountId, account.id), lt(financerHoldingValues.month, month))
      )
      .orderBy(desc(financerHoldingValues.month))
      .limit(1);
    if (!latest) throw new ActionError("No earlier month has values for this account");

    const source = await accountValues(tx).where(
      and(eq(financerHoldings.accountId, account.id), eq(financerHoldingValues.month, latest.month))
    );
    await tx
      .insert(financerHoldingValues)
      .values(
        source.map((v) => ({
          userId,
          holdingId: v.holdingId,
          month,
          value: v.value,
          quantity: v.quantity,
        }))
      )
      .onConflictDoNothing();
    await writeAccountValues(tx, userId, account, [month], monthRates);
    return latest.month;
  });
  revalidatePath("/", "layout");
  return from;
});

/** Removes a holding from one month (sold): its other months keep their values. */
export const removeHoldingValue = action(async function removeHoldingValue(
  holdingId: string,
  month: string
): Promise<void> {
  if (!MONTH_PATTERN.test(month)) throw new ActionError("Invalid month");
  const userId = await requireAppAccess("financer");
  const holding = await getHolding(userId, holdingId);
  const monthRates = await getMonthExchangeRates([month]);

  await withTransaction(async (tx) => {
    await tx
      .delete(financerHoldingValues)
      .where(
        and(
          eq(financerHoldingValues.holdingId, holding.id),
          eq(financerHoldingValues.userId, userId),
          eq(financerHoldingValues.month, month)
        )
      );
    await writeAccountValues(tx, userId, holding.account, [month], monthRates);
  });
  revalidatePath("/", "layout");
});

/** Deletes a holding and its values in every month, rewriting the account's value in each. */
export const deleteHolding = action(async function deleteHolding(holdingId: string): Promise<void> {
  const userId = await requireAppAccess("financer");
  const holding = await getHolding(userId, holdingId);
  const months = await getHoldingMonths(userId, holding.id);
  const monthRates = await getMonthExchangeRates(months);

  await withTransaction(async (tx) => {
    // Its values go with it (the foreign key cascades).
    await tx
      .delete(financerHoldings)
      .where(and(eq(financerHoldings.id, holding.id), eq(financerHoldings.userId, userId)));
    await writeAccountValues(tx, userId, holding.account, months, monthRates);
  });
  revalidatePath("/", "layout");
});

// ─── Tag actions ──────────────────────────────────────────────────────────────

/** What a tag belongs to: a holding, or a single-value asset source. */
export type TagOwner = { holdingId: string } | { sourceId: string };

/**
 * Sets a holding's or a single-value asset's splits: per dimension, buckets with a percent
 * each (one at 100 is a plain tag, none leaves it untagged). Each dimension's rows are
 * replaced. A split that doesn't sum to 100 is saved; the Portfolio tab flags it. Debts and
 * accounts with holdings can't be tagged.
 */
export const setSplits = action(async function setSplits(
  owner: TagOwner,
  splits: Splits
): Promise<void> {
  for (const dimension of SPLIT_DIMENSIONS) {
    const seen = new Set<string>();
    for (const { bucket, percent } of splits[dimension]) {
      if (!isBucket(dimension, bucket)) throw new ActionError(`Unknown tag ${bucket}`);
      if (seen.has(bucket)) throw new ActionError("Each tag can appear once in a split");
      seen.add(bucket);
      if (!Number.isFinite(percent) || percent <= 0 || percent > 100) {
        throw new ActionError("Each percentage must be above 0 and at most 100");
      }
    }
  }
  const userId = await requireAppAccess("financer");
  if ("holdingId" in owner) await getHolding(userId, owner.holdingId);
  const ownerFilter =
    "holdingId" in owner
      ? eq(financerSplits.holdingId, owner.holdingId)
      : eq(financerSplits.sourceId, owner.sourceId);

  await withTransaction(async (tx) => {
    if ("sourceId" in owner) {
      // Locked, so the source can't change kind while it's being tagged.
      const [source] = await tx
        .select({ kind: financerAssetSources.kind })
        .from(financerAssetSources)
        .where(
          and(eq(financerAssetSources.id, owner.sourceId), eq(financerAssetSources.userId, userId))
        )
        .for("update");
      if (!source) throw new ActionError("Source not found");
      if (toAssetKind(source.kind) !== "asset") {
        throw new ActionError("Only single-value assets and holdings can be tagged");
      }
    }
    for (const dimension of SPLIT_DIMENSIONS) {
      await tx
        .delete(financerSplits)
        .where(
          and(
            ownerFilter,
            eq(financerSplits.userId, userId),
            eq(financerSplits.dimension, dimension)
          )
        );
      const parts = splits[dimension];
      if (parts.length > 0) {
        await tx.insert(financerSplits).values(
          parts.map(({ bucket, percent }) => ({
            userId,
            holdingId: "holdingId" in owner ? owner.holdingId : null,
            sourceId: "sourceId" in owner ? owner.sourceId : null,
            dimension,
            bucket,
            percent: percent.toFixed(3),
          }))
        );
      }
    }
  });
  revalidatePath("/", "layout");
});

/**
 * Sets a holding's or a single-value asset's free labels, replacing the ones it had. They're
 * stored normalised (lower case, no repeats) and never enter the allocation maths. Debts and
 * accounts with holdings carry none.
 */
export const setLabels = action(async function setLabels(
  owner: TagOwner,
  labels: string[]
): Promise<void> {
  const clean = normalizeLabels(labels);
  if (clean.length > MAX_LABELS) throw new ActionError(`At most ${MAX_LABELS} labels`);
  if (clean.some((l) => l.length > MAX_LABEL_LENGTH)) {
    throw new ActionError(`A label can be at most ${MAX_LABEL_LENGTH} characters`);
  }
  const userId = await requireAppAccess("financer");
  if ("holdingId" in owner) {
    await getHolding(userId, owner.holdingId);
    await db
      .update(financerHoldings)
      .set({ labels: clean })
      .where(and(eq(financerHoldings.id, owner.holdingId), eq(financerHoldings.userId, userId)));
  } else {
    const ownerFilter = and(
      eq(financerAssetSources.id, owner.sourceId),
      eq(financerAssetSources.userId, userId)
    );
    const [source] = await db
      .select({ kind: financerAssetSources.kind })
      .from(financerAssetSources)
      .where(ownerFilter);
    if (!source) throw new ActionError("Source not found");
    if (toAssetKind(source.kind) !== "asset") {
      throw new ActionError("Only single-value assets and holdings can be labelled");
    }
    await db
      .update(financerAssetSources)
      .set({ labels: clean, updatedAt: new Date() })
      .where(ownerFilter);
  }
  revalidatePath("/", "layout");
});

// ─── Income actions ───────────────────────────────────────────────────────────

export const createIncomeSource = action(async function createIncomeSource(data: {
  name: string;
  currency: string;
}): Promise<void> {
  if (!data.name.trim()) throw new ActionError("Name is required");
  if (!isSupportedCurrency(data.currency.trim().toUpperCase())) {
    throw new ActionError("Choose a supported currency");
  }
  const userId = await requireAppAccess("financer");
  const name = data.name.trim();
  await withUniqueName(name, () =>
    db.insert(financerIncomeSources).values({
      userId,
      name,
      currency: data.currency.trim().toUpperCase(),
    })
  );
  revalidatePath("/", "layout");
});

export const updateIncomeSource = action(async function updateIncomeSource(
  id: string,
  data: { name: string; currency: string }
): Promise<void> {
  if (!data.name.trim()) throw new ActionError("Name is required");
  if (!isSupportedCurrency(data.currency.trim().toUpperCase())) {
    throw new ActionError("Choose a supported currency");
  }
  const userId = await requireAppAccess("financer");
  const name = data.name.trim();
  await withUniqueName(name, () =>
    db
      .update(financerIncomeSources)
      .set({ name, currency: data.currency.trim().toUpperCase(), updatedAt: new Date() })
      .where(and(eq(financerIncomeSources.id, id), eq(financerIncomeSources.userId, userId)))
  );
  revalidatePath("/", "layout");
});

export const updateIncomeSourceColor = action(async function updateIncomeSourceColor(
  id: string,
  color: string
): Promise<void> {
  const userId = await requireAppAccess("financer");
  await db
    .update(financerIncomeSources)
    .set({ color, updatedAt: new Date() })
    .where(and(eq(financerIncomeSources.id, id), eq(financerIncomeSources.userId, userId)));
  revalidatePath("/", "layout");
});

export const deleteIncomeSource = action(async function deleteIncomeSource(
  id: string
): Promise<void> {
  const userId = await requireAppAccess("financer");
  await db
    .delete(financerIncomeSources)
    .where(and(eq(financerIncomeSources.id, id), eq(financerIncomeSources.userId, userId)));
  revalidatePath("/", "layout");
});

/** One row of a Log modal: an amount for a source, in the source's own currency. */
export type LogRow = { sourceId: string; value: string };

/** " (row 3)" when a save has several rows, so an error says which one. */
function rowLabel(rows: readonly unknown[], i: number): string {
  return rows.length > 1 ? ` (row ${i + 1})` : "";
}

/**
 * Saves income entries for `month`, all or none: every row is checked first, then they go in
 * as one insert. So a failed save stores nothing, and retrying it can't duplicate rows.
 */
async function insertIncomeEntries(userId: string, month: string, rows: LogRow[]): Promise<void> {
  if (!MONTH_PATTERN.test(month)) throw new ActionError("Invalid month");
  if (rows.length === 0) return;
  rows.forEach((row, i) => {
    const value = row.value.trim();
    if (!value || Number.isNaN(Number(value))) {
      throw new ActionError(`Value must be a valid number${rowLabel(rows, i)}`);
    }
  });
  // The source ids come from the browser: every entry must go to one of the user's sources.
  const ids = [...new Set(rows.map((r) => r.sourceId))];
  const sources = await db
    .select({ id: financerIncomeSources.id })
    .from(financerIncomeSources)
    .where(and(eq(financerIncomeSources.userId, userId), inArray(financerIncomeSources.id, ids)));
  if (sources.length !== ids.length) throw new ActionError("Income source not found");
  await db
    .insert(financerIncomeEntries)
    .values(
      rows.map((row) => ({ userId, sourceId: row.sourceId, value: row.value.trim(), month }))
    );
}

export const addIncomeEntry = action(async function addIncomeEntry(
  sourceId: string,
  month: string,
  value: string
): Promise<void> {
  const userId = await requireAppAccess("financer");
  await insertIncomeEntries(userId, month, [{ sourceId, value }]);
  revalidatePath("/", "layout");
});

/** The Log income modal's save: one month, several sources, all or none. */
export const addIncomeEntries = action(async function addIncomeEntries(
  month: string,
  rows: LogRow[]
): Promise<void> {
  const userId = await requireAppAccess("financer");
  await insertIncomeEntries(userId, month, rows);
  revalidatePath("/", "layout");
});

export const updateIncomeEntry = action(async function updateIncomeEntry(
  id: string,
  value: string
): Promise<void> {
  const numericValue = Number(value);
  if (!value.trim() || Number.isNaN(numericValue))
    throw new ActionError("Value must be a valid number");
  const userId = await requireAppAccess("financer");
  await db
    .update(financerIncomeEntries)
    .set({ value, updatedAt: new Date() })
    .where(and(eq(financerIncomeEntries.id, id), eq(financerIncomeEntries.userId, userId)));
  revalidatePath("/", "layout");
});

export const deleteIncomeEntry = action(async function deleteIncomeEntry(
  id: string
): Promise<void> {
  const userId = await requireAppAccess("financer");
  await db
    .delete(financerIncomeEntries)
    .where(and(eq(financerIncomeEntries.id, id), eq(financerIncomeEntries.userId, userId)));
  revalidatePath("/", "layout");
});

/**
 * Saves the home currency: the fleet-wide setting, the same one the user menu changes, so
 * every app converts to it. Refreshes the page, whose totals depend on it.
 */
export const setHomeCurrency = action(async function setHomeCurrency(
  currency: string
): Promise<void> {
  if (!isSupportedCurrency(currency)) throw new ActionError("Choose a supported currency");
  const userId = await requireAppAccess("financer");
  await db
    .insert(userSettings)
    .values({ userId, homeCurrency: currency })
    .onConflictDoUpdate({
      target: userSettings.userId,
      set: { homeCurrency: currency, updatedAt: new Date() },
    });
  revalidatePath("/", "layout");
});

/**
 * Saves Insights' FI assumptions, given as fractions: a withdrawal rate above 0 and up to 20%,
 * and a real return between −10% and 20%.
 */
export const setFiAssumptions = action(async function setFiAssumptions(data: {
  withdrawalRate: number;
  realReturn: number;
}): Promise<void> {
  const { withdrawalRate, realReturn } = data;
  if (!Number.isFinite(withdrawalRate) || withdrawalRate <= 0 || withdrawalRate > 0.2) {
    throw new ActionError("The withdrawal rate must be above 0% and at most 20%");
  }
  if (!Number.isFinite(realReturn) || realReturn < -0.1 || realReturn > 0.2) {
    throw new ActionError("The return must be between −10% and 20%");
  }
  const userId = await requireAppAccess("financer");
  const values = {
    fiWithdrawalRate: withdrawalRate.toFixed(4),
    fiRealReturn: realReturn.toFixed(4),
    updatedAt: new Date(),
  };
  await db
    .insert(financerUserSettings)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: financerUserSettings.userId, set: values });
  revalidatePath("/", "layout");
});

/** Saves the home-bias threshold, a fraction from 0 to 1 (0–100% in the form). */
export const setHomeBiasThreshold = action(async function setHomeBiasThreshold(
  threshold: number
): Promise<void> {
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) {
    throw new ActionError("The threshold must be between 0% and 100%");
  }
  const userId = await requireAppAccess("financer");
  const values = { homeBiasThreshold: threshold.toFixed(4), updatedAt: new Date() };
  await db
    .insert(financerUserSettings)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: financerUserSettings.userId, set: values });
  revalidatePath("/", "layout");
});

/**
 * Saves the Portfolio target: a percent per asset class adding up to exactly 100, and the
 * profile it started from. Replaces the user's rows in one transaction; a class at 0 gets none.
 */
export const setTarget = action(async function setTarget(data: {
  profile: TargetProfile;
  percents: Partial<Record<string, number>>;
}): Promise<void> {
  if (!isTargetProfile(data.profile)) throw new ActionError("Unknown profile");
  const entries = Object.entries(data.percents);
  for (const [assetClass, percent] of entries) {
    if (!isAssetClass(assetClass)) throw new ActionError(`Unknown asset class: ${assetClass}`);
    if (percent === undefined || !Number.isFinite(percent) || percent < 0 || percent > 100) {
      throw new ActionError("Each class must be between 0% and 100%");
    }
  }
  const sum = entries.reduce((total, [, percent]) => total + (percent ?? 0), 0);
  if (Math.abs(sum - 100) > 0.001) throw new ActionError("The target must add up to 100%");

  const userId = await requireAppAccess("financer");
  const rows = ASSET_CLASSES.flatMap((assetClass) => {
    const percent = data.percents[assetClass] ?? 0;
    return percent > 0 ? [{ userId, assetClass, percent: percent.toFixed(3) }] : [];
  });
  const settings = { targetProfile: data.profile, updatedAt: new Date() };
  await withTransaction(async (tx) => {
    await tx.delete(financerTargets).where(eq(financerTargets.userId, userId));
    await tx.insert(financerTargets).values(rows);
    await tx
      .insert(financerUserSettings)
      .values({ userId, ...settings })
      .onConflictDoUpdate({ target: financerUserSettings.userId, set: settings });
  });
  revalidatePath("/", "layout");
});

// ─── Combine ──────────────────────────────────────────────────────────────────
// Merge the viewed month's entries that belong together into one entry each, in one
// transaction: insert the merged entries, delete the originals, then check that every
// total is unchanged, or roll back. Nothing is locked: the month stays editable.

const NOTHING_TO_COMBINE = "Nothing to combine this month";
const TOTALS_CHANGED = "Combining would change a total, so nothing was saved";

export const combineSpendingMonth = action(async function combineSpendingMonth(
  month: string
): Promise<void> {
  const userId = await requireAppAccess("financer");
  await withTransaction(async (tx) => {
    const readMonth = () =>
      tx
        .select({
          id: financerEntries.id,
          category: financerEntries.category,
          currency: financerEntries.currency,
          value: financerEntries.value,
        })
        .from(financerEntries)
        .where(and(eq(financerEntries.userId, userId), eq(financerEntries.month, month)))
        .for("update");

    const before = await readMonth();
    const groups = planSpendingCombine(before);
    if (groups.length === 0) throw new ActionError(NOTHING_TO_COMBINE);

    await tx.insert(financerEntries).values(
      groups.map((g) => ({
        userId,
        category: g.category,
        currency: g.currency,
        value: g.total,
        month,
      }))
    );
    await tx.delete(financerEntries).where(
      and(
        eq(financerEntries.userId, userId),
        inArray(
          financerEntries.id,
          groups.flatMap((g) => g.ids)
        )
      )
    );

    const after = await readMonth();
    if (!sameTotals(spendingTotals(before), spendingTotals(after)))
      throw new ActionError(TOTALS_CHANGED);
  });
  revalidatePath("/", "layout");
});

export const combineIncomeMonth = action(async function combineIncomeMonth(
  month: string
): Promise<void> {
  const userId = await requireAppAccess("financer");
  await withTransaction(async (tx) => {
    const readMonth = () =>
      tx
        .select({
          id: financerIncomeEntries.id,
          sourceId: financerIncomeEntries.sourceId,
          value: financerIncomeEntries.value,
        })
        .from(financerIncomeEntries)
        .where(
          and(eq(financerIncomeEntries.userId, userId), eq(financerIncomeEntries.month, month))
        )
        .for("update");

    const before = await readMonth();
    const groups = planSourceCombine(before);
    if (groups.length === 0) throw new ActionError(NOTHING_TO_COMBINE);

    await tx
      .insert(financerIncomeEntries)
      .values(groups.map((g) => ({ userId, sourceId: g.sourceId, value: g.total, month })));
    await tx.delete(financerIncomeEntries).where(
      and(
        eq(financerIncomeEntries.userId, userId),
        inArray(
          financerIncomeEntries.id,
          groups.flatMap((g) => g.ids)
        )
      )
    );

    const after = await readMonth();
    if (!sameTotals(sourceTotals(before), sourceTotals(after)))
      throw new ActionError(TOTALS_CHANGED);
  });
  revalidatePath("/", "layout");
});

export const combineAssetMonth = action(async function combineAssetMonth(
  month: string
): Promise<void> {
  const userId = await requireAppAccess("financer");
  await withTransaction(async (tx) => {
    const readMonth = () =>
      tx
        .select({
          id: financerAssetEntries.id,
          sourceId: financerAssetEntries.sourceId,
          value: financerAssetEntries.value,
        })
        .from(financerAssetEntries)
        .where(and(eq(financerAssetEntries.userId, userId), eq(financerAssetEntries.month, month)))
        .for("update");

    const before = await readMonth();
    const groups = planSourceCombine(before);
    if (groups.length === 0) throw new ActionError(NOTHING_TO_COMBINE);

    await tx
      .insert(financerAssetEntries)
      .values(groups.map((g) => ({ userId, sourceId: g.sourceId, value: g.total, month })));
    await tx.delete(financerAssetEntries).where(
      and(
        eq(financerAssetEntries.userId, userId),
        inArray(
          financerAssetEntries.id,
          groups.flatMap((g) => g.ids)
        )
      )
    );

    const after = await readMonth();
    if (!sameTotals(sourceTotals(before), sourceTotals(after)))
      throw new ActionError(TOTALS_CHANGED);
  });
  revalidatePath("/", "layout");
});
