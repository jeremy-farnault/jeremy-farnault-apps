import { CombineButton } from "@/components/combine-button";
import { SpendingCategoriesList } from "@/components/spending-categories-list";
import { SpendingChart } from "@/components/spending-chart";
import { SpendingCta } from "@/components/spending-cta";
import { SpendingList } from "@/components/spending-list";
import {
  getHomeCurrency,
  getRatesForMonth,
  getSpendingCategories,
  getSpendingEntriesForMonth,
  getSpendingForMonth,
} from "@/lib/queries";
import { colorsForCategories, convertSpendingRows, spendingCombinePreview } from "@/lib/view-data";
import { requireUserId } from "@jf/auth";

/** Month › Spending: the month's spending by category, its entries and the Log button. */
export async function SpendingTab({ month }: { month: string }) {
  const userId = await requireUserId("financer");
  const [data, homeCurrency, rates, entries, categories] = await Promise.all([
    getSpendingForMonth(userId, month),
    getHomeCurrency(userId),
    getRatesForMonth(month),
    getSpendingEntriesForMonth(userId, month),
    getSpendingCategories(userId),
  ]);
  const categoryColors = colorsForCategories(categories);

  return (
    <>
      <SpendingChart
        data={convertSpendingRows(data, rates, homeCurrency)}
        categoryColors={categoryColors}
      />
      <SpendingCategoriesList categories={categories} />
      <SpendingList
        homeCurrency={homeCurrency}
        rates={rates}
        entries={entries}
        categoryColors={categoryColors}
        customCategories={categories}
      />
      <CombineButton kind="spending" month={month} groups={spendingCombinePreview(entries)} />
      <SpendingCta viewedMonth={month} homeCurrency={homeCurrency} customCategories={categories} />
    </>
  );
}
