import { MonthCloseStart, MonthCloseStepFrame, monthCloseHref } from "@/components/month-close";
import { MonthCloseAssets } from "@/components/month-close-assets";
import { MonthCloseHoldings } from "@/components/month-close-holdings";
import { MonthCloseIncome } from "@/components/month-close-income";
import { MonthCloseReport } from "@/components/month-close-report";
import { MonthCloseSpending } from "@/components/month-close-spending";
import { MonthCloseTags } from "@/components/month-close-tags";
import { SPENDING_CATEGORIES } from "@/lib/constants";
import { isStepId } from "@/lib/month-close";
import { getMonthClose } from "@/lib/month-close-data";
import { buildMonthReport } from "@/lib/month-report";
import {
  getAssetSources,
  getHomeCurrency,
  getInsightsInput,
  getPortfolioAccounts,
  getPortfolioSnapshot,
  getRatesForMonth,
  getSpendingCategories,
} from "@/lib/queries";
import { holdingLabels, holdingSplits, portfolioAssets } from "@/lib/view-data";
import { requireUserId } from "@jf/auth";
import { buildPortfolio } from "@jf/financer-portfolio";
import { addMonths } from "@jf/ui/dates";
import { notFound } from "next/navigation";

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * The Month Wizard for one month. With no `?step=` it shows the start screen; with one it
 * shows that step. Every step reads its status from the data, so leaving and coming back
 * (or a second sitting) picks up where things stand.
 */
export default async function MonthClosePage({
  params,
  searchParams,
}: {
  params: Promise<{ month: string }>;
  searchParams: Promise<{ step?: string }>;
}) {
  const [{ month }, { step }] = await Promise.all([params, searchParams]);
  if (!MONTH_RE.test(month)) notFound();

  const userId = await requireUserId("financer");
  const close = await getMonthClose(userId, month);

  if (step === "report") {
    const [input, sources] = await Promise.all([
      getInsightsInput(userId, "12m", month),
      getAssetSources(userId),
    ]);
    const report = buildMonthReport(
      input,
      month,
      Object.fromEntries(sources.map((s) => [s.id, s.name]))
    );
    return <MonthCloseReport report={report} close={close} />;
  }

  if (!isStepId(step)) return <MonthCloseStart close={close} />;

  if (step === "spending") {
    const [homeCurrency, custom] = await Promise.all([
      getHomeCurrency(userId),
      getSpendingCategories(userId),
    ]);
    const categories = [...SPENDING_CATEGORIES, ...custom.map((c) => c.name)].sort((a, b) =>
      a.localeCompare(b)
    );
    return (
      <MonthCloseStepFrame month={month} step={step}>
        <MonthCloseSpending
          month={month}
          homeCurrency={homeCurrency}
          categories={categories}
          logged={close.spending}
          lastMonth={close.lastMonth.spending}
        />
      </MonthCloseStepFrame>
    );
  }

  if (step === "income" || step === "assets") {
    const Step = step === "income" ? MonthCloseIncome : MonthCloseAssets;
    return (
      <MonthCloseStepFrame month={month} step={step}>
        <Step month={month} close={close} nextHref={monthCloseHref(month, step, "next")} />
      </MonthCloseStepFrame>
    );
  }

  if (step === "holdings") {
    const lastMonth = addMonths(month, -1);
    const [home, rates, lastRates, sources] = await Promise.all([
      getHomeCurrency(userId),
      getRatesForMonth(month),
      getRatesForMonth(lastMonth),
      getAssetSources(userId),
    ]);
    const [accounts, lastAccounts, snapshot] = await Promise.all([
      getPortfolioAccounts(userId, month, rates, home),
      getPortfolioAccounts(userId, lastMonth, lastRates, home),
      getPortfolioSnapshot(userId, month, rates, home),
    ]);
    const missingIds = new Set(
      close.steps.find((s) => s.id === "holdings")?.missing.map((i) => i.id) ?? []
    );
    const accountIds = new Set(accounts.map((a) => a.id));
    const lastMonthValues: Record<string, number> = {};
    for (const holding of lastAccounts.flatMap((a) => a.holdings)) {
      if (holding.value !== null) lastMonthValues[holding.id] = holding.value;
    }
    return (
      <MonthCloseStepFrame month={month} step={step}>
        <MonthCloseHoldings
          month={month}
          homeCurrency={home}
          missingAccounts={accounts.filter((a) => missingIds.has(a.id))}
          doneAccounts={accounts.filter((a) => !missingIds.has(a.id))}
          flowSources={sources
            .filter((s) => missingIds.has(s.id) && !accountIds.has(s.id))
            .map((s) => ({ id: s.id, name: s.name, currency: s.currency }))}
          holdingSplits={holdingSplits(snapshot)}
          holdingLabels={holdingLabels(snapshot)}
          lastMonthValues={lastMonthValues}
          nextHref={monthCloseHref(month, step, "next")}
        />
      </MonthCloseStepFrame>
    );
  }

  // Tags: the checklist's tag items only, with each one's splits and labels for the modal.
  const [home, rates] = await Promise.all([getHomeCurrency(userId), getRatesForMonth(month)]);
  const snapshot = await getPortfolioSnapshot(userId, month, rates, home);
  const assets = portfolioAssets(snapshot);
  const tagKinds = ["untagged", "splitNotComplete", "regionUnsplit"];
  return (
    <MonthCloseStepFrame month={month} step={step}>
      <MonthCloseTags
        month={month}
        items={buildPortfolio(snapshot).checklist.filter((i) => tagKinds.includes(i.kind))}
        splitsById={{
          ...holdingSplits(snapshot),
          ...Object.fromEntries(assets.map((a) => [a.id, a.splits])),
        }}
        labelsById={{
          ...holdingLabels(snapshot),
          ...Object.fromEntries(assets.map((a) => [a.id, a.labels])),
        }}
        nextHref={monthCloseHref(month, step, "next")}
      />
    </MonthCloseStepFrame>
  );
}
