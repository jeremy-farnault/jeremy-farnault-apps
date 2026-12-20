import type { MonthClose } from "@/lib/month-close";
import { STEP_TITLES } from "@/lib/month-close";
import type { MonthReport } from "@/lib/month-report";
import { cn } from "@jf/ui";
import { formatMonth } from "@jf/ui/dates";
import { formatMoney, formatShare } from "@jf/ui/numbers";
import { ArrowLeftIcon, CaretRightIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { monthCloseHref } from "./month-close";

const CARD = "flex flex-col gap-2 rounded-[16px] bg-(--surface-150) px-4 py-3";
const LABEL = "text-xs font-medium text-(--text-muted)";

/**
 * The end of every sitting: the month in numbers (home currency), then everything still
 * missing, each linking back to its step. Numbers only, from the same maths as Insights.
 */
export function MonthCloseReport({ report, close }: { report: MonthReport; close: MonthClose }) {
  const money = (value: number | null, signed = false) =>
    formatMoney(value, report.homeCurrency, { signed });

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 pt-6 pb-24">
      <Link
        href={monthCloseHref(report.month, null)}
        className="flex items-center gap-1.5 self-start text-sm text-(--text-secondary) transition-colors hover:text-(--text)"
      >
        <ArrowLeftIcon size={16} /> {formatMonth(report.month)}
      </Link>
      <h1 className="text-2xl font-semibold text-(--text)">{formatMonth(report.month)}</h1>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <section className={CARD}>
          <h2 className={LABEL}>Net worth</h2>
          <p className="text-xl font-semibold tabular-nums text-(--text)">
            {money(report.netWorth?.value ?? null)}
          </p>
          {report.netWorth?.change != null && (
            <p className="text-sm tabular-nums text-(--text-secondary)">
              {money(report.netWorth.change, true)} on last month
              {report.netWorth.saved !== null && `, ${money(report.netWorth.saved, true)} saved`}
            </p>
          )}
        </section>
        <section className={CARD}>
          <h2 className={LABEL}>Savings rate</h2>
          <p className="text-xl font-semibold tabular-nums text-(--text)">
            {report.savingsRate === null ? "—" : formatShare(report.savingsRate)}
          </p>
          {report.savingsRate === null && (
            <p className="text-sm text-(--text-secondary)">Needs income and spending.</p>
          )}
        </section>
      </div>

      {report.categories.length > 0 && (
        <section className={CARD}>
          <h2 className={LABEL}>Spending against the 12 months before</h2>
          <ul className="flex flex-col gap-1">
            {report.categories.map((c) => (
              <li key={c.category} className="flex items-baseline gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate text-(--text)">{c.category}</span>
                <span
                  className={cn(
                    "tabular-nums",
                    c.flagged ? "font-medium text-(--red-500)" : "text-(--text)"
                  )}
                >
                  {money(c.amount)}
                </span>
                <span className="w-28 shrink-0 text-right text-xs tabular-nums text-(--text-muted)">
                  {c.average === null ? "no average yet" : `avg ${money(c.average)}`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {report.movers.length > 0 && (
        <section className={CARD}>
          <h2 className={LABEL}>Top movers since last month</h2>
          <ul className="flex flex-col gap-1">
            {report.movers.map((m) => (
              <li key={`${m.kind}:${m.name}`} className="flex items-baseline gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate text-(--text)">
                  {m.name}
                  <span className="text-(--text-muted)">
                    {m.kind === "spending" ? " · spending" : ""}
                  </span>
                </span>
                <span className="tabular-nums text-(--text)">{money(m.change, true)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={CARD}>
        <h2 className={LABEL}>Still missing</h2>
        {close.gaps.length === 0 ? (
          <p className="text-sm text-(--text-secondary)">
            Nothing: {formatMonth(report.month)} is complete.
          </p>
        ) : (
          <ul className="flex flex-col">
            {close.gaps.map((gap) => (
              <li key={`${gap.step}:${gap.id}:${gap.detail ?? ""}`}>
                <Link
                  href={monthCloseHref(report.month, gap.step)}
                  className="flex items-center gap-2 rounded-[8px] px-2 py-1.5 text-sm hover:bg-(--surface-200)"
                >
                  <span className="min-w-0 flex-1">
                    <span className="font-medium text-(--text)">{gap.name}</span>
                    <span className="text-(--text-secondary)">
                      {" · "}
                      {gap.detail ?? STEP_TITLES[gap.step]}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-(--text-muted)">
                    {STEP_TITLES[gap.step]}
                  </span>
                  <CaretRightIcon size={14} className="shrink-0 text-(--text-muted)" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
