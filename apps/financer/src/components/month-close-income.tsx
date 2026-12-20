"use client";

import { addIncomeEntries, updateIncomeEntry } from "@/lib/actions";
import { incomeValueError } from "@/lib/log-values";
import type { MonthClose } from "@/lib/month-close";
import { MonthCloseValues } from "./month-close-values";

/** The wizard's income step: the income sources still missing this month, the rest done. */
export function MonthCloseIncome({
  month,
  close,
  nextHref,
}: {
  month: string;
  close: MonthClose;
  nextHref: string;
}) {
  const step = close.steps.find((s) => s.id === "income");
  if (!step) return null;

  return (
    <MonthCloseValues
      missing={step.missing.map((item) => ({
        id: item.id,
        name: item.name,
        ...(item.currency ? { currency: item.currency } : {}),
        ...(close.lastMonth.income[item.id] !== undefined
          ? { lastMonth: close.lastMonth.income[item.id] }
          : {}),
      }))}
      done={step.done.map((item) => ({
        id: item.id,
        name: item.name,
        ...(item.currency ? { currency: item.currency } : {}),
        entries: item.entries ?? [],
      }))}
      nextHref={nextHref}
      valueError={incomeValueError}
      save={(rows) => addIncomeEntries(month, rows)}
      updateEntry={updateIncomeEntry}
      allDoneText="Every expected income source has its entry this month."
    />
  );
}
