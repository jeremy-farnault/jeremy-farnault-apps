import { buildPortfolio } from "@jf/financer-portfolio";
import { addMonths } from "@jf/ui/dates";
import { type MonthClose, buildMonthClose, defaultMonth, monthsToCheck } from "./month-close";
import {
  getAssetEntriesForMonth,
  getAssetSources,
  getHomeCurrency,
  getIncomeEntriesForMonth,
  getIncomeSources,
  getPortfolioSnapshot,
  getRatesForMonth,
  getSpendingEntriesForMonth,
} from "./queries";

/** Reads one month's data and works out where the Month Wizard stands on it. */
export async function getMonthClose(userId: string, month: string): Promise<MonthClose> {
  const [
    spending,
    spendingBefore,
    incomeSources,
    incomeNow,
    incomeBefore,
    assetSources,
    assetsNow,
    assetsBefore,
    rates,
    home,
  ] = await Promise.all([
    getSpendingEntriesForMonth(userId, month),
    getSpendingEntriesForMonth(userId, addMonths(month, -1)),
    getIncomeSources(userId),
    getIncomeEntriesForMonth(userId, month),
    getIncomeEntriesForMonth(userId, addMonths(month, -1)),
    getAssetSources(userId),
    getAssetEntriesForMonth(userId, month),
    getAssetEntriesForMonth(userId, addMonths(month, -1)),
    getRatesForMonth(month),
    getHomeCurrency(userId),
  ]);
  const snapshot = await getPortfolioSnapshot(userId, month, rates, home);

  return buildMonthClose({
    month,
    spending,
    spendingLastMonth: spendingBefore,
    income: { sources: incomeSources, thisMonth: incomeNow, lastMonth: incomeBefore },
    assetSources,
    assetEntries: { thisMonth: assetsNow, lastMonth: assetsBefore },
    checklist: buildPortfolio(snapshot).checklist,
  });
}

/** Whether each of the few months before the current one is complete. */
async function completeByMonth(userId: string, currentMonth: string) {
  const closes = await Promise.all(
    monthsToCheck(currentMonth).map((m) => getMonthClose(userId, m))
  );
  return Object.fromEntries(closes.map((c) => [c.month, c.complete]));
}

/** The month the wizard opens on, from the few months before the current one. */
export async function getDefaultCloseMonth(userId: string, currentMonth: string) {
  return defaultMonth(await completeByMonth(userId, currentMonth), currentMonth);
}

/**
 * The month the header's "Close <month>" button points at: the oldest incomplete one among
 * those checked, or null when they're all complete (the button hides).
 */
export async function getMonthToClose(
  userId: string,
  currentMonth: string
): Promise<string | null> {
  const complete = await completeByMonth(userId, currentMonth);
  const month = defaultMonth(complete, currentMonth);
  return complete[month] === false ? month : null;
}
