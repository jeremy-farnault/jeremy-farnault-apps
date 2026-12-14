import { DetailChart } from "@/components/detail-chart";
import { OverviewChart } from "@/components/overview-chart";
import { ASSET_SOURCE_COLORS, FALLBACK_COLOR, INCOME_SOURCE_COLORS } from "@/lib/constants";
import type { Sub } from "@/lib/nav";
import {
  getAssetSources,
  getIncomeSources,
  getMonthlyTotals,
  getSpendingCategories,
} from "@/lib/queries";
import {
  buildDetailSeries,
  colorsForCategories,
  colorsForSources,
  last12Months,
} from "@/lib/view-data";
import { requireUserId } from "@jf/auth";

/** Trends › All, Spending, Assets or Income: the last 12 months, all together or per item. */
export async function TrendsTab({
  sub,
  thisMonth,
}: {
  sub: Exclude<Sub<"trends">, "insights">;
  thisMonth: string;
}) {
  const userId = await requireUserId("financer");
  const totals = getMonthlyTotals(userId, last12Months(thisMonth));

  if (sub === "all") {
    const [data, assetSources, incomeSources] = await Promise.all([
      totals,
      getAssetSources(userId),
      getIncomeSources(userId),
    ]);
    return <OverviewChart data={data} assetSources={assetSources} incomeSources={incomeSources} />;
  }

  if (sub === "spending") {
    const [data, categories] = await Promise.all([totals, getSpendingCategories(userId)]);
    const colors = colorsForCategories(categories);
    return (
      <DetailChart
        title="Spending by category"
        months={data.map((m) => m.month)}
        series={buildDetailSeries(
          data,
          (m) => m.spendingByCategory,
          (name) => colors[name] ?? FALLBACK_COLOR
        )}
      />
    );
  }

  // Assets and income: one series per source, keyed by id and labelled by name.
  const [data, sources] = await Promise.all([
    totals,
    sub === "assets" ? getAssetSources(userId) : getIncomeSources(userId),
  ]);
  const colors = colorsForSources(
    sources,
    sub === "assets" ? ASSET_SOURCE_COLORS : INCOME_SOURCE_COLORS
  );
  const names = new Map(sources.map((s) => [s.id, s.name]));
  return (
    <DetailChart
      title={sub === "assets" ? "Assets by source" : "Income by source"}
      months={data.map((m) => m.month)}
      series={buildDetailSeries(
        data,
        (m) => (sub === "assets" ? m.assets : m.income),
        (id) => colors[id] ?? FALLBACK_COLOR,
        (id) => names.get(id) ?? id
      )}
    />
  );
}
