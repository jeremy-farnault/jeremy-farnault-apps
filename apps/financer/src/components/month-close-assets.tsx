"use client";

import { addAssetEntries, updateAssetEntry } from "@/lib/actions";
import { assetValueError } from "@/lib/log-values";
import type { MonthClose } from "@/lib/month-close";
import { MonthCloseValues } from "./month-close-values";

/**
 * The wizard's assets step: single-value assets and debts without a value this month, the
 * rest done. Debts are typed positive, as on the Assets tab: the kind gives the sign.
 */
export function MonthCloseAssets({
  month,
  close,
  nextHref,
}: {
  month: string;
  close: MonthClose;
  nextHref: string;
}) {
  const step = close.steps.find((s) => s.id === "assets");
  if (!step) return null;

  return (
    <MonthCloseValues
      missing={step.missing.map((item) => ({
        id: item.id,
        name: item.name,
        ...(item.currency ? { currency: item.currency } : {}),
        ...(close.lastMonth.assets[item.id] !== undefined
          ? { lastMonth: close.lastMonth.assets[item.id] }
          : {}),
      }))}
      done={step.done.map((item) => ({
        id: item.id,
        name: item.name,
        ...(item.currency ? { currency: item.currency } : {}),
        entries: item.entries ?? [],
      }))}
      nextHref={nextHref}
      valueError={assetValueError}
      save={(rows) => addAssetEntries(month, rows)}
      updateEntry={updateAssetEntry}
      allDoneText="Every asset and debt has its value this month."
    />
  );
}
