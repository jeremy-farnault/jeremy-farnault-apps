import { AssetSourcesList } from "@/components/asset-sources-list";
import { AssetsChart } from "@/components/assets-chart";
import { AssetsCta } from "@/components/assets-cta";
import { AssetsList } from "@/components/assets-list";
import { CombineButton, type CombinePreview } from "@/components/combine-button";
import { DetailChart, type DetailSeries } from "@/components/detail-chart";
import { IncomeChart } from "@/components/income-chart";
import { IncomeCta } from "@/components/income-cta";
import { IncomeList } from "@/components/income-list";
import { IncomeSourcesList } from "@/components/income-sources-list";
import { InsightsView } from "@/components/insights-view";
import { MonthNav } from "@/components/month-nav";
import { OverviewChart } from "@/components/overview-chart";
import { PastFlowsTable } from "@/components/past-flows-table";
import { PerformanceView } from "@/components/performance-view";
import { PortfolioAccounts } from "@/components/portfolio-accounts";
import { PortfolioAllocation } from "@/components/portfolio-allocation";
import { type PortfolioAsset, PortfolioAssets } from "@/components/portfolio-assets";
import { PortfolioChecklist } from "@/components/portfolio-checklist";
import { TagModalProvider } from "@/components/portfolio-tags";
import { RangePicker } from "@/components/range-picker";
import { SpendingCategoriesList } from "@/components/spending-categories-list";
import { SpendingChart } from "@/components/spending-chart";
import { SpendingCta } from "@/components/spending-cta";
import { SpendingList } from "@/components/spending-list";
import { planSourceCombine, planSpendingCombine } from "@/lib/combine";
import {
  ASSET_SOURCE_COLORS,
  CATEGORY_COLORS,
  FALLBACK_COLOR,
  INCOME_SOURCE_COLORS,
  SPENDING_CATEGORY_COLORS,
} from "@/lib/constants";
import { INSIGHTS_RANGES, type InsightsRange, buildInsights } from "@/lib/insights";
import { monthConverter } from "@/lib/month-rates";
import { AREAS, AREA_SUBS, resolveNav } from "@/lib/nav";
import { buildPerformance, pastFlowsTable } from "@/lib/performance";
import { type PortfolioSnapshot, buildPortfolio } from "@/lib/portfolio";
import { type Splits, splitsOf } from "@/lib/portfolio-lists";
import {
  type AssetEntryRow,
  type AssetRow,
  type AssetSourceRow,
  type IncomeEntryRow,
  type IncomeRow,
  type IncomeSourceRow,
  type MonthlyTotals,
  type SpendingCategoryRow,
  type SpendingEntryRow,
  type SpendingRow,
  getAssetEntriesForMonth,
  getAssetSources,
  getAssetsForMonth,
  getHoldingHistory,
  getHomeCurrency,
  getIncomeEntriesForMonth,
  getIncomeForMonth,
  getIncomeSources,
  getInsightsInput,
  getMonthlyTotals,
  getPerformanceInput,
  getPortfolioAccounts,
  getPortfolioSnapshot,
  getSpendingCategories,
  getSpendingEntriesForMonth,
  getSpendingForMonth,
} from "@/lib/queries";
import { requireUserId } from "@jf/auth";
import { getTimeZone } from "@jf/auth/settings";
import { getMonthExchangeRates } from "@jf/db";
import { ViewToggle } from "@jf/ui";
import { addMonths, currentMonth } from "@jf/ui/dates";
import { redirect } from "next/navigation";

function convertSpendingRows(
  data: SpendingRow[],
  rates: Record<string, number>,
  homeCurrency: string
): SpendingRow[] {
  const rateTo = rates[homeCurrency];
  const merged = new Map<string, number>();
  for (const row of data) {
    const rateFrom = rates[row.currency];
    const converted = rateFrom && rateTo ? row.total * (rateTo / rateFrom) : row.total;
    merged.set(row.category, (merged.get(row.category) ?? 0) + converted);
  }
  return Array.from(merged.entries())
    .sort(([a], [b]) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true }))
    .map(([category, total]) => ({
      category,
      currency: homeCurrency,
      total,
    }));
}

function convertAssetRows(
  data: AssetRow[],
  rates: Record<string, number>,
  homeCurrency: string
): AssetRow[] {
  const rateTo = rates[homeCurrency];
  const merged = new Map<string, { sourceId: string; kind: AssetRow["kind"]; total: number }>();
  for (const row of data) {
    const rateFrom = rates[row.currency];
    const converted = rateFrom && rateTo ? row.total * (rateTo / rateFrom) : row.total;
    const existing = merged.get(row.name);
    if (existing) {
      existing.total += converted;
    } else {
      merged.set(row.name, { sourceId: row.sourceId, kind: row.kind, total: converted });
    }
  }
  return Array.from(merged.entries())
    .sort(([a], [b]) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true }))
    .map(([name, { sourceId, kind, total }]) => ({
      name,
      sourceId,
      kind,
      currency: homeCurrency,
      total,
    }));
}

function convertIncomeRows(
  data: IncomeRow[],
  rates: Record<string, number>,
  homeCurrency: string
): IncomeRow[] {
  const rateTo = rates[homeCurrency];
  const merged = new Map<string, { sourceId: string; total: number }>();
  for (const row of data) {
    const rateFrom = rates[row.currency];
    const converted = rateFrom && rateTo ? row.total * (rateTo / rateFrom) : row.total;
    const existing = merged.get(row.name);
    if (existing) {
      existing.total += converted;
    } else {
      merged.set(row.name, { sourceId: row.sourceId, total: converted });
    }
  }
  return Array.from(merged.entries())
    .sort(([a], [b]) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true }))
    .map(([name, { sourceId, total }]) => ({
      name,
      sourceId,
      currency: homeCurrency,
      total,
    }));
}

// Combine previews: the groups the button would merge, from the grouping the actions use.
// Entry values come from numeric(12, 2) columns, so toFixed(2) gives back their exact text.
function spendingCombinePreview(entries: SpendingEntryRow[]): CombinePreview[] {
  return planSpendingCombine(entries.map((e) => ({ ...e, value: e.value.toFixed(2) }))).map(
    (g) => ({
      key: `${g.category}::${g.currency}`,
      label: g.category,
      currency: g.currency,
      count: g.ids.length,
      total: Number(g.total),
    })
  );
}

function sourceCombinePreview(
  entries: (AssetEntryRow | IncomeEntryRow)[],
  sources: (AssetSourceRow | IncomeSourceRow)[]
): CombinePreview[] {
  return planSourceCombine(entries.map((e) => ({ ...e, value: e.value.toFixed(2) }))).map((g) => {
    const source = sources.find((s) => s.id === g.sourceId);
    // A debt is stored negative; the preview shows what's owed, never a minus.
    const owed = source && "kind" in source && source.kind === "debt";
    return {
      key: g.sourceId,
      label: owed ? `${source.name} (owed)` : (source?.name ?? "Unknown source"),
      currency: source?.currency ?? "",
      count: g.ids.length,
      total: owed ? Math.abs(Number(g.total)) : Number(g.total),
    };
  });
}

// Each category's colour: its own, else the built-in one for its name, else one by position.
function colorsForCategories(categories: SpendingCategoryRow[]): Record<string, string> {
  return {
    ...CATEGORY_COLORS,
    ...Object.fromEntries(
      categories.map((c, i) => [
        c.name,
        c.color ?? SPENDING_CATEGORY_COLORS[i % SPENDING_CATEGORY_COLORS.length] ?? FALLBACK_COLOR,
      ])
    ),
  };
}

// The rates the viewed month converts at: its month rates, or the live rates for the
// current month.
async function getRatesForMonth(month: string): Promise<Record<string, number>> {
  const rates = await getMonthExchangeRates([month]);
  return rates[month] ?? {};
}

// The Portfolio tab's splits per holding, and its single-value assets, from the month snapshot.
function holdingSplits(snapshot: PortfolioSnapshot): Record<string, Splits> {
  return Object.fromEntries(snapshot.holdings.map((h) => [h.id, splitsOf(h.splits)]));
}

function portfolioAssets(snapshot: PortfolioSnapshot): PortfolioAsset[] {
  const toHome = monthConverter({ [snapshot.month]: snapshot.rates }, snapshot.homeCurrency);
  return snapshot.sources
    .filter((s) => s.kind === "asset")
    .map((s) => ({
      id: s.id,
      name: s.name,
      currency: s.currency,
      value: s.value,
      homeValue: s.value === null ? null : toHome(s.value, s.currency, snapshot.month),
      investable: s.investable,
      flow: s.flow,
      splits: splitsOf(s.splits),
    }));
}

/** The 12 months up to and including `month`, oldest first. */
function last12Months(month: string): string[] {
  return Array.from({ length: 12 }, (_, i) => addMonths(month, i - 11));
}

function isValidMonth(s?: string): s is string {
  return !!s && /^\d{4}-\d{2}$/.test(s);
}

export default async function FinancerPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; month?: string; sub?: string; range?: string }>;
}) {
  const {
    view: viewParam,
    month: monthParam,
    sub: subParam,
    range: rangeParam,
  } = await searchParams;
  const nav = resolveNav(viewParam, subParam);
  // A link from before the three areas: rewrite it to its new place, keeping month and range.
  if (nav.moved) {
    const params = new URLSearchParams({ view: nav.area, sub: nav.sub });
    if (monthParam) params.set("month", monthParam);
    if (rangeParam) params.set("range", rangeParam);
    redirect(`/?${params.toString()}`);
  }
  // What the page shows: one view per area and sub-view.
  const show = {
    spending: nav.area === "month" && nav.sub === "spending",
    income: nav.area === "month" && nav.sub === "income",
    assets: nav.area === "month" && nav.sub === "assets",
    overview: nav.area === "trends" && nav.sub !== "insights",
    insights: nav.area === "trends" && nav.sub === "insights",
    portfolio: nav.area === "portfolio" && nav.sub === "allocation",
    performance: nav.area === "portfolio" && nav.sub === "performance",
  };
  const range: InsightsRange = INSIGHTS_RANGES.includes(rangeParam as InsightsRange)
    ? (rangeParam as InsightsRange)
    : "12m";
  const thisMonth = currentMonth(await getTimeZone());
  const month = isValidMonth(monthParam) ? monthParam : thisMonth;

  const userId = await requireUserId("financer");

  const [spendingData, spendingHomeCurrency, spendingRates, spendingEntries, spendingCategories] =
    show.spending
      ? await Promise.all([
          getSpendingForMonth(userId, month),
          getHomeCurrency(userId),
          getRatesForMonth(month),
          getSpendingEntriesForMonth(userId, month),
          getSpendingCategories(userId),
        ])
      : [[], "USD", {}, [], []];

  const [assetsData, assetSources, assetsHomeCurrency, assetsRates, assetEntries] = show.assets
    ? await Promise.all([
        getAssetsForMonth(userId, month),
        getAssetSources(userId),
        getHomeCurrency(userId),
        getRatesForMonth(month),
        getAssetEntriesForMonth(userId, month),
      ])
    : [[], [], "USD", {}, []];

  const [incomeData, incomeSources, incomeHomeCurrency, incomeRates, incomeEntries] = show.income
    ? await Promise.all([
        getIncomeForMonth(userId, month),
        getIncomeSources(userId),
        getHomeCurrency(userId),
        getRatesForMonth(month),
        getIncomeEntriesForMonth(userId, month),
      ])
    : [[], [], "USD", {}, []];

  const [monthlyTotals, overviewAssetSources, overviewIncomeSources, overviewSpendingCategories] =
    show.overview
      ? await Promise.all([
          getMonthlyTotals(userId, last12Months(thisMonth)),
          getAssetSources(userId),
          getIncomeSources(userId),
          getSpendingCategories(userId),
        ])
      : [[], [], [], []];

  const [insightsInput, insightsCategories, insightsIncomeSources] = show.insights
    ? await Promise.all([
        getInsightsInput(userId, range, thisMonth),
        getSpendingCategories(userId),
        getIncomeSources(userId),
      ])
    : [null, [], []];
  const insights = insightsInput ? buildInsights(insightsInput) : null;

  const [portfolioRates, portfolioHomeCurrency] = show.portfolio
    ? await Promise.all([getRatesForMonth(month), getHomeCurrency(userId)])
    : [{}, "USD"];
  const [portfolioAccounts, portfolioSnapshot, holdingHistory] = show.portfolio
    ? await Promise.all([
        getPortfolioAccounts(userId, month, portfolioRates, portfolioHomeCurrency),
        getPortfolioSnapshot(userId, month, portfolioRates, portfolioHomeCurrency),
        getHoldingHistory(userId, portfolioHomeCurrency),
      ])
    : [[], null, {}];
  const portfolio = portfolioSnapshot ? buildPortfolio(portfolioSnapshot) : null;

  const performanceInput = show.performance
    ? await getPerformanceInput(userId, range, thisMonth, month)
    : null;
  const performance = performanceInput ? buildPerformance(performanceInput) : null;
  const pastFlows = performanceInput ? pastFlowsTable(performanceInput) : null;

  const typedSpendingCategories = spendingCategories as SpendingCategoryRow[];
  const categoryColors = colorsForCategories(typedSpendingCategories);

  // Overview detail sub-tabs: pivot the 12-month totals into one series per item.
  const overviewMonths = (monthlyTotals as MonthlyTotals[]).map((m) => m.month);
  const overviewCategoryColors = colorsForCategories(
    overviewSpendingCategories as SpendingCategoryRow[]
  );

  // `pick` gives each month's totals by key (a source id, or a category name); `nameFor`
  // turns a key into the name the series shows.
  function buildDetailSeries(
    pick: (m: MonthlyTotals) => Record<string, number>,
    colorFor: (key: string, index: number) => string,
    nameFor: (key: string) => string = (key) => key
  ): DetailSeries[] {
    const totals = monthlyTotals as MonthlyTotals[];
    const keys = Array.from(new Set(totals.flatMap((m) => Object.keys(pick(m))))).sort((a, b) =>
      nameFor(a).localeCompare(nameFor(b), undefined, { sensitivity: "base", numeric: true })
    );
    return keys.map((key, i) => ({
      name: nameFor(key),
      color: colorFor(key, i),
      values: totals.map((m) => pick(m)[key] ?? null),
    }));
  }

  const spendingDetailSeries = buildDetailSeries(
    (m) => m.spendingByCategory,
    (name) => overviewCategoryColors[name] ?? FALLBACK_COLOR
  );
  const assetDetailSeries = buildDetailSeries(
    (m) => m.assets,
    (id, i) =>
      overviewAssetSources.find((s) => s.id === id)?.color ??
      ASSET_SOURCE_COLORS[i % ASSET_SOURCE_COLORS.length] ??
      FALLBACK_COLOR,
    (id) => overviewAssetSources.find((s) => s.id === id)?.name ?? id
  );
  const incomeDetailSeries = buildDetailSeries(
    (m) => m.income,
    (id, i) =>
      overviewIncomeSources.find((s) => s.id === id)?.color ??
      INCOME_SOURCE_COLORS[i % INCOME_SOURCE_COLORS.length] ??
      FALLBACK_COLOR,
    (id) => overviewIncomeSources.find((s) => s.id === id)?.name ?? id
  );

  return (
    <main className="w-full px-4 pt-6 pb-24 flex flex-col gap-10 sm:gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* The areas, then the area's sub-views (under them on a phone, beside them on desktop). */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <ViewToggle views={AREAS} view={nav.area} />
          <ViewToggle
            views={AREA_SUBS[nav.area] as readonly string[]}
            view={nav.sub as string}
            param="sub"
          />
        </div>
        {nav.area !== "trends" && (
          <div className="flex justify-center sm:justify-end">
            <MonthNav month={month} />
          </div>
        )}
        {(show.insights || show.performance) && (
          <div className="flex justify-center sm:justify-end">
            <RangePicker range={range} />
          </div>
        )}
      </div>
      {show.spending && (
        <>
          <SpendingChart
            data={convertSpendingRows(spendingData, spendingRates, spendingHomeCurrency)}
            categoryColors={categoryColors}
          />
          <SpendingCategoriesList categories={typedSpendingCategories} />
          <SpendingList
            homeCurrency={spendingHomeCurrency}
            rates={spendingRates}
            entries={spendingEntries}
            categoryColors={categoryColors}
            customCategories={typedSpendingCategories}
          />
          <CombineButton
            kind="spending"
            month={month}
            groups={spendingCombinePreview(spendingEntries)}
          />
          <SpendingCta
            viewedMonth={month}
            homeCurrency={spendingHomeCurrency}
            customCategories={typedSpendingCategories}
          />
        </>
      )}
      {show.assets && (
        <>
          <AssetsChart
            data={convertAssetRows(
              assetsData.filter((row) => row.kind !== "debt"),
              assetsRates,
              assetsHomeCurrency
            )}
            sources={assetSources}
          />
          <AssetSourcesList sources={assetSources} month={month} entries={assetEntries} />
          <AssetsList data={assetsData} homeCurrency={assetsHomeCurrency} rates={assetsRates} />
          <CombineButton
            kind="assets"
            month={month}
            groups={sourceCombinePreview(assetEntries, assetSources)}
          />
          <AssetsCta viewedMonth={month} sources={assetSources} />
        </>
      )}
      {show.income && (
        <>
          <IncomeChart
            data={convertIncomeRows(incomeData, incomeRates, incomeHomeCurrency)}
            sources={incomeSources}
          />
          <IncomeSourcesList sources={incomeSources} month={month} entries={incomeEntries} />
          <IncomeList data={incomeData} homeCurrency={incomeHomeCurrency} rates={incomeRates} />
          <CombineButton
            kind="income"
            month={month}
            groups={sourceCombinePreview(incomeEntries, incomeSources)}
          />
          <IncomeCta viewedMonth={month} sources={incomeSources} />
        </>
      )}
      {nav.area === "trends" && nav.sub === "all" && (
        <OverviewChart
          data={monthlyTotals}
          assetSources={overviewAssetSources}
          incomeSources={overviewIncomeSources}
        />
      )}
      {nav.area === "trends" && nav.sub === "spending" && (
        <DetailChart
          title="Spending by category"
          months={overviewMonths}
          series={spendingDetailSeries}
        />
      )}
      {nav.area === "trends" && nav.sub === "assets" && (
        <DetailChart title="Assets by source" months={overviewMonths} series={assetDetailSeries} />
      )}
      {show.insights && insights && insightsInput && (
        <InsightsView
          insights={insights}
          homeCurrency={insightsInput.homeCurrency}
          categoryColors={colorsForCategories(insightsCategories)}
          incomeColors={Object.fromEntries(
            insightsIncomeSources.map((source, i) => [
              source.name,
              source.color ??
                INCOME_SOURCE_COLORS[i % INCOME_SOURCE_COLORS.length] ??
                FALLBACK_COLOR,
            ])
          )}
        />
      )}
      {show.portfolio && portfolio && portfolioSnapshot && (
        <TagModalProvider>
          <PortfolioChecklist
            items={portfolio.checklist}
            month={month}
            splitsById={{
              ...holdingSplits(portfolioSnapshot),
              ...Object.fromEntries(
                portfolioAssets(portfolioSnapshot).map((a) => [a.id, a.splits])
              ),
            }}
          />
          <PortfolioAllocation portfolio={portfolio} homeCurrency={portfolioHomeCurrency} />
          <PortfolioAccounts
            accounts={portfolioAccounts}
            month={month}
            homeCurrency={portfolioHomeCurrency}
            holdingSplits={holdingSplits(portfolioSnapshot)}
            holdingHistory={holdingHistory}
          />
          <PortfolioAssets
            assets={portfolioAssets(portfolioSnapshot)}
            month={month}
            homeCurrency={portfolioHomeCurrency}
          />
        </TagModalProvider>
      )}
      {show.performance && performance && performanceInput && (
        <>
          <PerformanceView
            performance={performance}
            month={month}
            range={range}
            homeCurrency={performanceInput.homeCurrency}
          />
          {pastFlows && <PastFlowsTable table={pastFlows} />}
        </>
      )}
      {nav.area === "trends" && nav.sub === "income" && (
        <DetailChart title="Income by source" months={overviewMonths} series={incomeDetailSeries} />
      )}
    </main>
  );
}
