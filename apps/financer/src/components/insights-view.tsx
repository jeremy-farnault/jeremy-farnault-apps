import type { Insights, Runway, Waiting } from "@/lib/insights";
import type { ReactNode } from "react";
import { CategoryTrendsChart } from "./category-trends-chart";
import { CurrencyExposureChart } from "./currency-exposure-chart";
import { FiProgressCard } from "./fi-progress-card";
import { InflationChart } from "./inflation-chart";
import { MoneyFlowChart } from "./money-flow-chart";
import { NetWorthChart } from "./net-worth-chart";
import { SavingsRateChart } from "./savings-rate-chart";
import { SpendingHeatmap } from "./spending-heatmap";
import { YearOverYearChart } from "./year-over-year-chart";

function formatMoney(value: number, currency: string): string {
  return `${currency} ${Math.round(value).toLocaleString("en-US")}`;
}

function formatMonth(month: string): string {
  return new Date(`${month}-01`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

/** A section of the tab. `split`: a wide chart beside a narrow card, stacked on phones. */
function Section({
  title,
  split = false,
  children,
}: {
  title: string;
  split?: boolean;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold text-(--text)">{title}</h2>
      <div className={split ? "grid gap-4 md:grid-cols-[2fr_1fr]" : "flex flex-col gap-4"}>
        {children}
      </div>
    </section>
  );
}

export function InsightCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-[22px] bg-(--surface-150) surface-blur p-5">
      <h3 className="text-sm font-medium text-(--text-secondary)">{title}</h3>
      {children}
    </div>
  );
}

/** What a chart without enough data shows instead of drawing. */
export function WaitingFor({ waiting }: { waiting: Waiting }) {
  return <p className="text-sm text-(--text-subtle)">{waiting.reason}</p>;
}

function RunwayCard({ runway, homeCurrency }: { runway: Runway; homeCurrency: string }) {
  return (
    <InsightCard title="Runway">
      {runway.status === "waiting" ? (
        <WaitingFor waiting={runway} />
      ) : (
        <>
          <p className="text-4xl font-semibold text-(--text)">
            {runway.months.toFixed(1)}
            <span className="ml-2 text-base font-medium text-(--text-secondary)">months</span>
          </p>
          <p className="text-sm text-(--text-secondary)">
            {formatMoney(runway.usableAssets, homeCurrency)} you can use (
            {formatMonth(runway.assetsMonth)}), at{" "}
            {formatMoney(runway.monthlySpending, homeCurrency)} a month: your average spending over
            the last 12 months.
          </p>
          <p className="text-xs text-(--text-subtle)">
            Sources locked until retirement are left out.
          </p>
        </>
      )}
    </InsightCard>
  );
}

export function InsightsView({
  insights,
  homeCurrency,
  categoryColors,
  incomeColors,
}: {
  insights: Insights;
  homeCurrency: string;
  categoryColors: Record<string, string>;
  incomeColors: Record<string, string>;
}) {
  return (
    <div className="flex flex-col gap-10">
      <Section title="Saving" split>
        <InsightCard title="Savings rate">
          {insights.savingsRate.status === "waiting" ? (
            <WaitingFor waiting={insights.savingsRate} />
          ) : (
            <SavingsRateChart points={insights.savingsRate.points} />
          )}
        </InsightCard>
        <RunwayCard runway={insights.runway} homeCurrency={homeCurrency} />
        <div className="md:col-span-2">
          <InsightCard title="Financial independence">
            {insights.fiProgress.status === "waiting" ? (
              <WaitingFor waiting={insights.fiProgress} />
            ) : (
              <FiProgressCard fi={insights.fiProgress} currency={homeCurrency} />
            )}
          </InsightCard>
        </div>
      </Section>
      <Section title="Wealth">
        <InsightCard title="Net worth over time">
          {insights.netWorth.status === "waiting" ? (
            <WaitingFor waiting={insights.netWorth} />
          ) : (
            <NetWorthChart points={insights.netWorth.points} currency={homeCurrency} />
          )}
        </InsightCard>
        <InsightCard title="Currency exposure">
          {insights.currencyExposure.status === "waiting" ? (
            <WaitingFor waiting={insights.currencyExposure} />
          ) : (
            <CurrencyExposureChart
              exposure={insights.currencyExposure}
              homeCurrency={homeCurrency}
            />
          )}
        </InsightCard>
        <InsightCard title="Inflation-adjusted">
          {insights.inflation.status === "waiting" ? (
            <WaitingFor waiting={insights.inflation} />
          ) : (
            <InflationChart inflation={insights.inflation} currency={homeCurrency} />
          )}
        </InsightCard>
      </Section>
      <Section title="Spending">
        <InsightCard title="Money flow">
          {insights.moneyFlow.status === "waiting" ? (
            <WaitingFor waiting={insights.moneyFlow} />
          ) : (
            <MoneyFlowChart
              flow={insights.moneyFlow}
              currency={homeCurrency}
              incomeColors={incomeColors}
              categoryColors={categoryColors}
            />
          )}
        </InsightCard>
        <InsightCard title="Category trends">
          {insights.categoryTrends.status === "waiting" ? (
            <WaitingFor waiting={insights.categoryTrends} />
          ) : (
            <CategoryTrendsChart
              categories={insights.categoryTrends.categories}
              colors={categoryColors}
              currency={homeCurrency}
            />
          )}
        </InsightCard>
        <InsightCard title="Heatmap">
          {insights.heatmap.status === "waiting" ? (
            <WaitingFor waiting={insights.heatmap} />
          ) : (
            <SpendingHeatmap
              rows={insights.heatmap.rows}
              colors={categoryColors}
              currency={homeCurrency}
            />
          )}
        </InsightCard>
        <InsightCard title="Year over year">
          {insights.yearOverYear.status === "waiting" ? (
            <WaitingFor waiting={insights.yearOverYear} />
          ) : (
            <YearOverYearChart yoy={insights.yearOverYear} currency={homeCurrency} />
          )}
        </InsightCard>
      </Section>
    </div>
  );
}
