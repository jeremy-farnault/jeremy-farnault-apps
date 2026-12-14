import { MonthNav } from "@/components/month-nav";
import { RangePicker } from "@/components/range-picker";
import { INSIGHTS_RANGES, type InsightsRange } from "@/lib/insights";
import { AREAS, AREA_SUBS, resolveNav } from "@/lib/nav";
import { getTimeZone } from "@jf/auth/settings";
import { ViewToggle } from "@jf/ui";
import { currentMonth } from "@jf/ui/dates";
import { redirect } from "next/navigation";
import { AssetsTab } from "./views/assets-tab";
import { IncomeTab } from "./views/income-tab";
import { InsightsTab } from "./views/insights-tab";
import { PerformanceTab } from "./views/performance-tab";
import { PortfolioTab } from "./views/portfolio-tab";
import { SpendingTab } from "./views/spending-tab";
import { TrendsTab } from "./views/trends-tab";

function isValidMonth(s?: string): s is string {
  return !!s && /^\d{4}-\d{2}$/.test(s);
}

function isRange(s?: string): s is InsightsRange {
  return INSIGHTS_RANGES.includes(s as InsightsRange);
}

/** The navigation, then the one view the URL points at; each view fetches what it shows. */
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
  const range = isRange(rangeParam) ? rangeParam : "12m";
  const thisMonth = currentMonth(await getTimeZone());
  const month = isValidMonth(monthParam) ? monthParam : thisMonth;
  const showsRange =
    (nav.area === "trends" && nav.sub === "insights") ||
    (nav.area === "portfolio" && nav.sub === "performance");

  return (
    <main className="w-full px-4 pt-6 pb-24 flex flex-col gap-10 sm:gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* The areas, then the area's sub-views (under them on a phone, beside them on desktop). */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <ViewToggle views={AREAS} view={nav.area} />
          <ViewToggle views={AREA_SUBS[nav.area]} view={nav.sub} param="sub" />
        </div>
        {nav.area !== "trends" && (
          <div className="flex justify-center sm:justify-end">
            <MonthNav month={month} />
          </div>
        )}
        {showsRange && (
          <div className="flex justify-center sm:justify-end">
            <RangePicker range={range} />
          </div>
        )}
      </div>
      {nav.area === "month" && nav.sub === "spending" && <SpendingTab month={month} />}
      {nav.area === "month" && nav.sub === "income" && <IncomeTab month={month} />}
      {nav.area === "month" && nav.sub === "assets" && <AssetsTab month={month} />}
      {nav.area === "trends" &&
        (nav.sub === "insights" ? (
          <InsightsTab range={range} thisMonth={thisMonth} />
        ) : (
          <TrendsTab sub={nav.sub} thisMonth={thisMonth} />
        ))}
      {nav.area === "portfolio" &&
        (nav.sub === "allocation" ? (
          <PortfolioTab month={month} />
        ) : (
          <PerformanceTab month={month} range={range} thisMonth={thisMonth} />
        ))}
    </main>
  );
}
