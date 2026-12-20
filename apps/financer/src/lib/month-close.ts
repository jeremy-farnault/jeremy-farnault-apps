import type { ChecklistItem, ChecklistKind } from "@jf/financer-portfolio";
import { addMonths } from "@jf/ui/dates";
import type { AssetKind } from "./asset-kinds";
import { type CategoryTotal, categoryTotals } from "./quick-entry";

export type { CategoryTotal };

/**
 * The Month Wizard's view of a month: each step's status and what's still missing.
 *
 * Nothing about the wizard is stored. Its progress is read from the data every time,
 * which is what makes a second sitting work: whatever is still empty after Jérémy's
 * pass is his wife's part. Pure, so every rule is tested without a database.
 */

export const MONTH_CLOSE_STEPS = ["spending", "income", "assets", "holdings", "tags"] as const;

export type MonthCloseStepId = (typeof MONTH_CLOSE_STEPS)[number];

export const STEP_TITLES: Record<MonthCloseStepId, string> = {
  spending: "Spending",
  income: "Income",
  assets: "Assets and debts",
  holdings: "Holdings",
  tags: "Tags",
};

/** Something a step lists: a source, an account or a holding, with what's missing about it. */
export type MonthCloseItem = {
  id: string;
  name: string;
  detail?: string;
  currency?: string;
  /** This month's entries for it, on items already filled in: to correct them. */
  entries?: { id: string; value: number }[];
};

export type MonthCloseStep = {
  id: MonthCloseStepId;
  status: "done" | "missing";
  missing: MonthCloseItem[];
  /** Filled in already: folded away on later sittings. */
  done: MonthCloseItem[];
};

export type MonthClose = {
  month: string;
  steps: MonthCloseStep[];
  /** Every step done: the month needs nothing more. */
  complete: boolean;
  /** Everything still missing, with its step: the report lists them, each linking back. */
  gaps: (MonthCloseItem & { step: MonthCloseStepId })[];
  spending: {
    /** Spending rows logged this month. */
    rows: number;
    /** What's already logged, per category and currency: shown beside the form. */
    totals: CategoryTotal[];
  };
  /** Last month's values, shown as placeholders and copied by "Same as last month". */
  lastMonth: {
    /** Income source id → last month's total. */
    income: Record<string, number>;
    /** Asset or debt source id → last month's value, as typed (a debt's is positive). */
    assets: Record<string, number>;
    /** Last month's spending per category and currency. */
    spending: CategoryTotal[];
  };
};

export type MonthCloseInput = {
  month: string;
  /** The month's spending entries. */
  spending: SpendingValue[];
  /** The month before's spending entries. */
  spendingLastMonth: SpendingValue[];
  income: {
    sources: { id: string; name: string; currency: string; hasEntries: boolean }[];
    /** This month's entries. */
    thisMonth: { id: string; sourceId: string; value: number }[];
    /** The month before's entries. */
    lastMonth: { sourceId: string; value: number }[];
  };
  assetSources: { id: string; name: string; currency: string; kind: AssetKind }[];
  /** Single-value asset and debt entries, signed as stored (a debt's is negative). */
  assetEntries: {
    thisMonth: { id: string; sourceId: string; value: number }[];
    lastMonth: { sourceId: string; value: number }[];
  };
  /** The Portfolio checklist for the month. */
  checklist: ChecklistItem[];
};

type SpendingValue = { category: string; currency: string; value: number };

function spendingTotals(entries: SpendingValue[]): CategoryTotal[] {
  return categoryTotals(
    entries.map((e) => ({ category: e.category, currency: e.currency, value: String(e.value) }))
  );
}

const VALUE_DETAIL: Partial<Record<ChecklistKind, string>> = {
  accountWithoutValues: "No holding values",
  sourceWithoutValue: "No value",
  flowMissing: "No net flow",
};

const DIMENSION_NAMES = { assetClass: "asset class", region: "region" } as const;

function tagDetail(item: ChecklistItem): string {
  const dimension = item.dimension ? DIMENSION_NAMES[item.dimension] : "";
  if (item.kind === "untagged") return `No ${dimension}`;
  if (item.kind === "splitNotComplete") return `${dimension} split not at 100%`;
  return "Region left global";
}

function step(
  id: MonthCloseStepId,
  missing: MonthCloseItem[],
  done: MonthCloseItem[] = []
): MonthCloseStep {
  return { id, status: missing.length === 0 ? "done" : "missing", missing, done };
}

export function buildMonthClose(input: MonthCloseInput): MonthClose {
  // Spending: done as soon as anything is logged. Financer can't tell when it's all in.
  const spending = step(
    "spending",
    input.spending.length === 0 ? [{ id: "spending", name: "No spending logged" }] : []
  );

  // Income: a source paid last month, or never paid yet (just added), is expected this month.
  const lastIncome: Record<string, number> = {};
  for (const e of input.income.lastMonth) {
    lastIncome[e.sourceId] = (lastIncome[e.sourceId] ?? 0) + e.value;
  }
  const entriesBySource = new Map<string, { id: string; value: number }[]>();
  for (const e of input.income.thisMonth) {
    entriesBySource.set(e.sourceId, [
      ...(entriesBySource.get(e.sourceId) ?? []),
      { id: e.id, value: e.value },
    ]);
  }
  const expected = input.income.sources.filter((s) => s.id in lastIncome || !s.hasEntries);
  const income = step(
    "income",
    expected
      .filter((s) => !entriesBySource.has(s.id))
      .map((s) => ({ id: s.id, name: s.name, currency: s.currency })),
    input.income.sources.flatMap((s) => {
      const entries = entriesBySource.get(s.id);
      return entries ? [{ id: s.id, name: s.name, currency: s.currency, entries }] : [];
    })
  );

  const byKind = (kinds: ChecklistKind[]) =>
    input.checklist.filter((item) => kinds.includes(item.kind));
  const asItem = (item: ChecklistItem): MonthCloseItem => ({
    id: item.about.id,
    name: item.about.name,
    detail: VALUE_DETAIL[item.kind] ?? tagDetail(item),
  });

  // Assets: single-value assets and debts without a value. Values are shown as typed: a
  // debt's stored negative value reads positive, its kind giving the sign.
  const sourcesById = new Map(input.assetSources.map((s) => [s.id, s]));
  const assetLabel = (id: string, name: string) =>
    sourcesById.get(id)?.kind === "debt" ? `${name} (owed)` : name;
  const lastAssets: Record<string, number> = {};
  for (const e of input.assetEntries.lastMonth) {
    lastAssets[e.sourceId] = (lastAssets[e.sourceId] ?? 0) + e.value;
  }
  for (const id of Object.keys(lastAssets)) lastAssets[id] = Math.abs(lastAssets[id] ?? 0);
  const assetEntries = new Map<string, { id: string; value: number }[]>();
  for (const e of input.assetEntries.thisMonth) {
    assetEntries.set(e.sourceId, [
      ...(assetEntries.get(e.sourceId) ?? []),
      { id: e.id, value: Math.abs(e.value) },
    ]);
  }
  const missingValue = byKind(["sourceWithoutValue"]);
  const valueIds = new Set(missingValue.map((i) => i.about.id));
  const assets = step(
    "assets",
    missingValue.map((item) => ({
      ...asItem(item),
      name: assetLabel(item.about.id, item.about.name),
      currency: sourcesById.get(item.about.id)?.currency ?? "",
    })),
    input.assetSources
      .filter((s) => s.kind !== "holdings" && !valueIds.has(s.id))
      .map((s) => ({
        id: s.id,
        name: assetLabel(s.id, s.name),
        currency: s.currency,
        entries: assetEntries.get(s.id) ?? [],
      }))
  );

  // Holdings: accounts without holding values, and any investable source without its flow.
  const missingHoldings = byKind(["accountWithoutValues", "flowMissing"]);
  const holdingIds = new Set(missingHoldings.map((i) => i.about.id));
  const holdings = step(
    "holdings",
    missingHoldings.map(asItem),
    input.assetSources
      .filter((s) => s.kind === "holdings" && !holdingIds.has(s.id))
      .map((s) => ({ id: s.id, name: s.name }))
  );

  const tags = step("tags", byKind(["untagged", "splitNotComplete", "regionUnsplit"]).map(asItem));

  const steps = [spending, income, assets, holdings, tags];
  return {
    month: input.month,
    steps,
    complete: steps.every((s) => s.status === "done"),
    gaps: steps.flatMap((s) => s.missing.map((item) => ({ ...item, step: s.id }))),
    spending: { rows: input.spending.length, totals: spendingTotals(input.spending) },
    lastMonth: {
      income: lastIncome,
      assets: lastAssets,
      spending: spendingTotals(input.spendingLastMonth),
    },
  };
}

/** How many months back the wizard looks for one left incomplete. */
export const MONTH_CLOSE_LOOKBACK = 3;

/** The months the wizard checks, oldest first: the few before the current one. */
export function monthsToCheck(currentMonth: string): string[] {
  return Array.from({ length: MONTH_CLOSE_LOOKBACK }, (_, i) =>
    addMonths(currentMonth, i - MONTH_CLOSE_LOOKBACK)
  );
}

/**
 * The month the wizard opens on: the oldest incomplete one among those checked, else last
 * month. The current month is never picked by default: it's still running.
 */
export function defaultMonth(completeByMonth: Record<string, boolean>, currentMonth: string) {
  const incomplete = Object.keys(completeByMonth)
    .filter((m) => m < currentMonth && !completeByMonth[m])
    .sort();
  return incomplete[0] ?? addMonths(currentMonth, -1);
}

/** The first step still missing something, or null when the month is complete. */
export function firstIncompleteStep(close: MonthClose): MonthCloseStepId | null {
  return close.steps.find((s) => s.status === "missing")?.id ?? null;
}

export function isStepId(value: string | undefined): value is MonthCloseStepId {
  return MONTH_CLOSE_STEPS.includes(value as MonthCloseStepId);
}
