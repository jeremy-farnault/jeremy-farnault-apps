import { CombineButton } from "@/components/combine-button";
import { SpendingBreakdown } from "@/components/spending-breakdown";
import { SpendingCta } from "@/components/spending-cta";
import {
  getHomeCurrency,
  getRatesForMonth,
  getSpendingCategories,
  getSpendingEntriesForMonth,
} from "@/lib/queries";
import { colorsForCategories, spendingBreakdown, spendingCombinePreview } from "@/lib/view-data";
import { requireUserId } from "@jf/auth";

/** Month › Spending: the month's spending by category, ranked, each with its entries; the Log button. */
export async function SpendingTab({ month }: { month: string }) {
  const userId = await requireUserId("financer");
  const [homeCurrency, rates, entries, categories] = await Promise.all([
    getHomeCurrency(userId),
    getRatesForMonth(month),
    getSpendingEntriesForMonth(userId, month),
    getSpendingCategories(userId),
  ]);
  const categoryColors = colorsForCategories(categories);

  return (
    <>
      <SpendingBreakdown
        breakdown={spendingBreakdown(entries, categories, categoryColors, rates, homeCurrency)}
        homeCurrency={homeCurrency}
        customCategories={categories}
      />
      <CombineButton kind="spending" month={month} groups={spendingCombinePreview(entries)} />
      <SpendingCta viewedMonth={month} homeCurrency={homeCurrency} customCategories={categories} />
    </>
  );
}
