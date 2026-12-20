import { MonthCloseStart, MonthCloseStepFrame, monthCloseHref } from "@/components/month-close";
import { MonthCloseAssets } from "@/components/month-close-assets";
import { MonthCloseIncome } from "@/components/month-close-income";
import { MonthCloseSpending } from "@/components/month-close-spending";
import { SPENDING_CATEGORIES } from "@/lib/constants";
import { STEP_TITLES, isStepId } from "@/lib/month-close";
import { getMonthClose } from "@/lib/month-close-data";
import { getHomeCurrency, getSpendingCategories } from "@/lib/queries";
import { requireUserId } from "@jf/auth";
import Link from "next/link";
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

  // The other steps come in later tickets: their status shows, the step itself can be skipped.
  return (
    <MonthCloseStepFrame month={month} step={step}>
      <p className="text-sm text-(--text-secondary)">
        {STEP_TITLES[step]} in the wizard is coming soon. Use its tab for now.
      </p>
      <Link
        href={monthCloseHref(month, step, "next")}
        className="self-end text-sm font-medium text-(--text-secondary) hover:text-(--text)"
      >
        Skip
      </Link>
    </MonthCloseStepFrame>
  );
}
