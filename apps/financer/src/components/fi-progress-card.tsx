"use client";

import { setFiAssumptions } from "@/lib/actions";
import type { FiProgress } from "@/lib/insights";
import { unwrap } from "@jf/auth/action";
import { Button, TextInput } from "@jf/ui";
import { useId, useState, useTransition } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";

type ReadyFi = Extract<FiProgress, { status: "ready" }>;

function formatMoney(value: number, currency: string): string {
  return `${currency} ${Math.round(value).toLocaleString("en-US")}`;
}

function formatAxisTick(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(0)}k`;
  return `${Math.round(value)}`;
}

/** A fraction as an editable percentage: 0.04 → "4". */
function toPercentText(fraction: number): string {
  return String(Number((fraction * 100).toFixed(2)));
}

function yearsText(fi: ReadyFi): string {
  if (fi.yearsToFi === 0) return "Reached";
  if (fi.yearsToFi === null) return `More than ${fi.maxYears} years`;
  return `About ${fi.yearsToFi} ${fi.yearsToFi === 1 ? "year" : "years"}`;
}

type TooltipItem = { value?: number; payload?: { year?: number } };

function PathTooltip({
  active,
  payload,
  currency,
}: {
  active?: boolean;
  payload?: TooltipItem[];
  currency: string;
}) {
  const point = payload?.[0];
  if (!active || !point) return null;
  return (
    <div
      style={{
        fontSize: 11,
        borderRadius: 12,
        backgroundColor: "var(--text-secondary)",
        padding: "8px 12px",
        color: "var(--text-inverse)",
      }}
    >
      <p style={{ margin: 0 }}>
        In {point.payload?.year} {point.payload?.year === 1 ? "year" : "years"}:{" "}
        {formatMoney(point.value ?? 0, currency)}
      </p>
    </div>
  );
}

/** The assumptions, editable and saved to the user's settings. */
function Assumptions({ fi }: { fi: ReadyFi }) {
  const [withdrawal, setWithdrawal] = useState(toPercentText(fi.withdrawalRate));
  const [realReturn, setRealReturn] = useState(toPercentText(fi.realReturn));
  const [isPending, startTransition] = useTransition();
  const withdrawalId = useId();
  const returnId = useId();
  const changed =
    withdrawal !== toPercentText(fi.withdrawalRate) || realReturn !== toPercentText(fi.realReturn);

  function save() {
    const withdrawalRate = Number(withdrawal.replace(",", ".")) / 100;
    const returnRate = Number(realReturn.replace(",", ".")) / 100;
    startTransition(async () => {
      try {
        await unwrap(setFiAssumptions({ withdrawalRate, realReturn: returnRate }));
        toast.success("Assumptions saved");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  return (
    <div className="flex flex-wrap items-end gap-3 text-sm text-(--text-secondary)">
      <div className="flex flex-col gap-1">
        <label htmlFor={withdrawalId}>Withdrawal rate (%)</label>
        <TextInput id={withdrawalId} value={withdrawal} onChange={setWithdrawal} className="w-24" />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={returnId}>Real return a year (%)</label>
        <TextInput id={returnId} value={realReturn} onChange={setRealReturn} className="w-24" />
      </div>
      {changed && (
        <Button type="button" size="sm" onClick={save} disabled={isPending}>
          Save
        </Button>
      )}
    </div>
  );
}

/**
 * FI progress: the FI number, the share of it reached, about how many years are left and the
 * projected path, with its assumptions on screen and editable.
 */
export function FiProgressCard({ fi, currency }: { fi: ReadyFi; currency: string }) {
  const axisTickProps = { fontSize: 10, fill: "var(--text-subtle)" };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-x-10 gap-y-3">
        <div>
          <p className="text-2xl font-semibold text-(--text)">{Math.round(fi.progress * 100)}%</p>
          <p className="text-sm text-(--text-secondary)">
            of your FI number, {formatMoney(fi.fiNumber, currency)}
          </p>
        </div>
        <div>
          <p className="text-2xl font-semibold text-(--text)">{yearsText(fi)}</p>
          <p className="text-sm text-(--text-secondary)">to get there, at today's pace</p>
        </div>
      </div>
      {fi.path.length > 1 && (
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={fi.path} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="year"
              tickFormatter={(year: number) => `${year}y`}
              tickLine={false}
              axisLine={false}
              tick={axisTickProps}
            />
            <YAxis
              domain={[0, "auto"]}
              tickLine={false}
              axisLine={false}
              tick={axisTickProps}
              width={52}
              tickFormatter={formatAxisTick}
            />
            <Tooltip
              content={<PathTooltip currency={currency} />}
              isAnimationActive={false}
              wrapperStyle={{ zIndex: 100 }}
            />
            <ReferenceLine
              y={fi.fiNumber}
              stroke="var(--text-secondary)"
              strokeDasharray="4 4"
              label={{
                value: "FI number",
                position: "insideTopLeft",
                fontSize: 10,
                fill: "var(--text-secondary)",
              }}
            />
            <Line
              dataKey="value"
              stroke="var(--primary)"
              strokeWidth={2}
              dot={false}
              type="monotone"
            />
          </LineChart>
        </ResponsiveContainer>
      )}
      <p className="text-xs text-(--text-subtle)">
        A projection, not a forecast. FI number: a year of spending (
        {formatMoney(fi.monthlySpending * 12, currency)}, your last 12 months) ÷ the withdrawal
        rate. From {formatMoney(fi.netWorth, currency)} today, pension included, adding{" "}
        {formatMoney(fi.yearlySavings, currency)} a year (your average savings) and growing at the
        real return.
      </p>
      <Assumptions fi={fi} />
    </div>
  );
}
