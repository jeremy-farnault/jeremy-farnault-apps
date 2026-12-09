import { ASSET_SOURCE_COLORS, FALLBACK_COLOR } from "@/lib/constants";
import type { InsightsRange } from "@/lib/insights";
import type { MonthReturn, Performance, PeriodReturn } from "@/lib/performance";
import { InsightCard, WaitingFor } from "./insights-view";
import {
  AllocationChart,
  ContributionsChart,
  CurrencyMarketChart,
  DrawdownChart,
  RiskReturnChart,
} from "./performance-charts";

const RANGE_LABELS: Record<InsightsRange, string> = {
  "12m": "12 months",
  ytd: "This year",
  all: "All time",
};

function formatMonth(month: string): string {
  return new Date(`${month}-01`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

/** A return as a signed percentage, or a dash when there's none. */
function Pct({ value, className = "" }: { value: number | null; className?: string }) {
  if (value === null) return <span className={`text-(--text-subtle) ${className}`}>—</span>;
  const pct = value * 100;
  const color =
    Math.abs(pct) < 0.05 ? "text-(--text)" : pct > 0 ? "text-(--green-400)" : "text-(--red-500)";
  return (
    <span className={`${color} ${className}`}>
      {pct > 0 ? "+" : pct < 0 ? "−" : ""}
      {Math.abs(pct).toFixed(1)}%
    </span>
  );
}

/** "Incomplete (n months missing)" under a period return that skipped months. */
function Missing({ period }: { period: PeriodReturn }) {
  if (period.missing === 0) return null;
  return (
    <span className="text-xs text-(--text-subtle)">
      Incomplete ({period.missing} {period.missing === 1 ? "month" : "months"} missing)
    </span>
  );
}

/** The home-currency return, with the source-currency one beside it when they differ. */
function Both({
  result,
  showLocal,
}: { result: Pick<MonthReturn, "local" | "home">; showLocal: boolean }) {
  return (
    <span className="flex flex-col items-end">
      <Pct value={result.home} className="text-sm font-semibold" />
      {showLocal && result.local !== null && (
        <span className="text-xs text-(--text-muted)">
          <Pct value={result.local} /> local
        </span>
      )}
    </span>
  );
}

/**
 * Portfolio › Performance: the investable portfolio's return for the viewed month and over the
 * range, then each investable source's, in the home currency with its own currency beside it.
 */
export function PerformanceView({
  performance,
  month,
  range,
  homeCurrency,
}: {
  performance: Performance;
  month: string;
  range: InsightsRange;
  homeCurrency: string;
}) {
  if (performance.status === "waiting") {
    return (
      <InsightCard title="Returns">
        <WaitingFor waiting={performance} />
        <p className="text-xs text-(--text-subtle)">
          Record each investable source's net flow on Allocation, every month, and fill past months
          in Past flows below.
        </p>
      </InsightCard>
    );
  }

  const { portfolio, sources } = performance;
  const rangeLabel = RANGE_LABELS[range];

  return (
    <div className="flex flex-col gap-4">
      <InsightCard title="Portfolio return">
        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-xs text-(--text-secondary)">{formatMonth(month)}</span>
            <Pct value={portfolio.month.home} className="text-3xl font-semibold" />
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs text-(--text-secondary)">{rangeLabel}</span>
            <Pct value={portfolio.period.home} className="text-3xl font-semibold" />
            <Missing period={portfolio.period} />
          </div>
        </div>
        <p className="text-xs text-(--text-subtle)">
          In {homeCurrency}, with your own money in and out taken out. A month counts only when
          every investable source with a value has its return.
        </p>
      </InsightCard>

      <InsightCard title="By source">
        <div className="grid grid-cols-[1fr_auto_auto] items-start gap-x-4 gap-y-3">
          <span />
          <span className="text-right text-xs text-(--text-secondary)">{formatMonth(month)}</span>
          <span className="text-right text-xs text-(--text-secondary)">{rangeLabel}</span>
          {sources.map((source, index) => {
            const color =
              source.color ??
              ASSET_SOURCE_COLORS[index % ASSET_SOURCE_COLORS.length] ??
              FALLBACK_COLOR;
            const showLocal = source.currency !== homeCurrency;
            return (
              <div key={source.id} className="contents">
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  <span className="truncate text-sm text-(--text)">{source.name}</span>
                  <span className="shrink-0 text-xs text-(--text-muted)">{source.currency}</span>
                </span>
                <Both result={source.month} showLocal={showLocal} />
                <span className="flex flex-col items-end">
                  <Both result={source.period} showLocal={showLocal} />
                  <Missing period={source.period} />
                </span>
              </div>
            );
          })}
        </div>
      </InsightCard>

      <InsightCard title="Contributions vs growth">
        {performance.contributions.status === "waiting" ? (
          <WaitingFor waiting={performance.contributions} />
        ) : (
          <ContributionsChart contributions={performance.contributions} currency={homeCurrency} />
        )}
      </InsightCard>

      <InsightCard title="Currency vs market">
        {performance.currencyVsMarket.status === "waiting" ? (
          <WaitingFor waiting={performance.currencyVsMarket} />
        ) : (
          <CurrencyMarketChart split={performance.currencyVsMarket} homeCurrency={homeCurrency} />
        )}
      </InsightCard>

      <InsightCard title="Drawdown">
        {performance.drawdown.status === "waiting" ? (
          <WaitingFor waiting={performance.drawdown} />
        ) : (
          <DrawdownChart drawdown={performance.drawdown} />
        )}
      </InsightCard>

      <InsightCard title="Risk vs return">
        {performance.riskVsReturn.status === "waiting" ? (
          <WaitingFor waiting={performance.riskVsReturn} />
        ) : (
          <RiskReturnChart risk={performance.riskVsReturn} />
        )}
      </InsightCard>

      <InsightCard title="Allocation over time">
        {performance.allocation.status === "waiting" ? (
          <WaitingFor waiting={performance.allocation} />
        ) : (
          <AllocationChart allocation={performance.allocation} currency={homeCurrency} />
        )}
      </InsightCard>
    </div>
  );
}
