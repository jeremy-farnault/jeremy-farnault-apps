"use client";

import { monthCloseHref } from "@/components/month-close";
import type { MonthClose } from "@/lib/month-close";
import { Button } from "@jf/ui";
import { formatAmount } from "@jf/ui/numbers";
import { useRouter } from "next/navigation";
import { SpendingLogFields, useSpendingLogForm } from "./spending-log-form";

/**
 * The wizard's spending step: the Log spending form on a page, with what's already logged
 * this month beside it, so a second sitting adds to the first without entering it twice.
 * Next saves (nothing filled in just moves on); Skip moves on without saving.
 */
export function MonthCloseSpending({
  month,
  homeCurrency,
  categories,
  logged,
  lastMonth,
}: {
  month: string;
  homeCurrency: string;
  categories: string[];
  logged: MonthClose["spending"];
  lastMonth: MonthClose["lastMonth"]["spending"];
}) {
  const router = useRouter();
  const next = monthCloseHref(month, "spending", "next");
  const form = useSpendingLogForm({
    month,
    homeCurrency,
    categories,
    onDone: () => {
      form.reset();
      router.push(next);
    },
  });

  return (
    <>
      <section className="flex flex-col gap-2 rounded-[16px] bg-(--surface-150) px-4 py-3">
        <h2 className="text-xs font-medium text-(--text-muted)">
          Already logged this month
          {logged.rows > 0 && ` · ${logged.rows} ${logged.rows === 1 ? "row" : "rows"}`}
        </h2>
        {logged.totals.length === 0 ? (
          <p className="text-sm text-(--text-secondary)">Nothing yet.</p>
        ) : (
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {logged.totals.map((t) => (
              <li key={`${t.category}-${t.currency}`}>
                <span className="text-(--text-secondary)">{t.category}</span>{" "}
                <span className="tabular-nums">
                  {formatAmount(t.total)} {t.currency}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {lastMonth.length > 0 && (
        <section className="flex flex-col gap-2 rounded-[16px] bg-(--surface-100) px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-medium text-(--text-muted)">Last month</h2>
            {/* Spending adds up, so copying last month into a month that already has some
                would count it twice: offered only while nothing is logged yet. */}
            {logged.rows === 0 && (
              <button
                type="button"
                onClick={() =>
                  form.addRows(
                    lastMonth.map((t) => ({
                      category: t.category,
                      currency: t.currency,
                      value: String(Math.round(t.total * 100) / 100),
                    }))
                  )
                }
                className="text-sm text-(--text-secondary) hover:text-(--text)"
              >
                Same as last month for all
              </button>
            )}
          </div>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {lastMonth.map((t) => (
              <li key={`${t.category}-${t.currency}`}>
                <span className="text-(--text-secondary)">{t.category}</span>{" "}
                <span className="tabular-nums text-(--text-secondary)">
                  {formatAmount(t.total)} {t.currency}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <SpendingLogFields form={form} showMonth={false} lastMonth={lastMonth} />

      <div className="flex items-center justify-end gap-2">
        <Button variant="ghost" onClick={() => router.push(next)} disabled={form.isPending}>
          Skip
        </Button>
        <Button onClick={form.submit} disabled={form.isPending}>
          {form.isPending ? "Saving…" : "Next"}
        </Button>
      </div>
    </>
  );
}
