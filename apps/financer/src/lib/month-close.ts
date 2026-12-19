import type { ChecklistItem, ChecklistKind } from "@jf/financer-portfolio";
import { addMonths } from "@jf/ui/dates";
import type { AssetKind } from "./asset-kinds";
import { categoryTotals } from "./quick-entry";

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
export type MonthCloseItem = { id: string; name: string; detail?: string };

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
  spending: {
    /** Spending rows logged this month. */
    rows: number;
    /** What's already logged, per category and currency: shown beside the form. */
    totals: { category: string; currency: string; total: number }[];
  };
};

export type MonthCloseInput = {
  month: string;
  /** The month's spending entries. */
  spending: { category: string; currency: string; value: number }[];
  income: {
    sources: { id: string; name: string; hasEntries: boolean }[];
    /** Sources with an entry this month. */
    thisMonth: string[];
    /** Sources with an entry the month before. */
    lastMonth: string[];
  };
  assetSources: { id: string; name: string; kind: AssetKind }[];
  /** The Portfolio checklist for the month. */
  checklist: ChecklistItem[];
};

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
  const paid = new Set(input.income.thisMonth);
  const paidBefore = new Set(input.income.lastMonth);
  const expected = input.income.sources.filter((s) => paidBefore.has(s.id) || !s.hasEntries);
  const income = step(
    "income",
    expected.filter((s) => !paid.has(s.id)).map((s) => ({ id: s.id, name: s.name })),
    input.income.sources.filter((s) => paid.has(s.id)).map((s) => ({ id: s.id, name: s.name }))
  );

  const byKind = (kinds: ChecklistKind[]) =>
    input.checklist.filter((item) => kinds.includes(item.kind));
  const asItem = (item: ChecklistItem): MonthCloseItem => ({
    id: item.about.id,
    name: item.about.name,
    detail: VALUE_DETAIL[item.kind] ?? tagDetail(item),
  });

  // Assets: single-value assets and debts without a value.
  const missingValue = byKind(["sourceWithoutValue"]);
  const valueIds = new Set(missingValue.map((i) => i.about.id));
  const assets = step(
    "assets",
    missingValue.map(asItem),
    input.assetSources
      .filter((s) => s.kind !== "holdings" && !valueIds.has(s.id))
      .map((s) => ({ id: s.id, name: s.name }))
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
    spending: {
      rows: input.spending.length,
      totals: categoryTotals(
        input.spending.map((e) => ({
          category: e.category,
          currency: e.currency,
          value: String(e.value),
        }))
      ),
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
