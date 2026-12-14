import { InsightsView } from "@/components/insights-view";
import { FALLBACK_COLOR, INCOME_SOURCE_COLORS } from "@/lib/constants";
import { type InsightsRange, buildInsights } from "@/lib/insights";
import { getIncomeSources, getInsightsInput, getSpendingCategories } from "@/lib/queries";
import { colorsForCategories } from "@/lib/view-data";
import { requireUserId } from "@jf/auth";

/** Trends › Insights: the range's cards, from the whole history. */
export async function InsightsTab({
  range,
  thisMonth,
}: {
  range: InsightsRange;
  thisMonth: string;
}) {
  const userId = await requireUserId("financer");
  const [input, categories, incomeSources] = await Promise.all([
    getInsightsInput(userId, range, thisMonth),
    getSpendingCategories(userId),
    getIncomeSources(userId),
  ]);

  return (
    <InsightsView
      insights={buildInsights(input)}
      homeCurrency={input.homeCurrency}
      categoryColors={colorsForCategories(categories)}
      // The money flow names its sources, and names are unique, so colours go by name.
      incomeColors={Object.fromEntries(
        incomeSources.map((source, i) => [
          source.name,
          source.color ?? INCOME_SOURCE_COLORS[i % INCOME_SOURCE_COLORS.length] ?? FALLBACK_COLOR,
        ])
      )}
    />
  );
}
