"use client";

import type { YearOverYear } from "@/lib/insights";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type ReadyYoy = Extract<YearOverYear, { status: "ready" }>;

const LAST_YEAR_COLOR = "var(--text-subtle)";
const THIS_YEAR_COLOR = "var(--primary)";

function formatMonthLabel(month: string): string {
  return new Date(`${month}-01`).toLocaleDateString("en-US", { month: "short", year: "2-digit" });
}

function formatAxisTick(value: number): string {
  return Math.abs(value) >= 1_000 ? `${(value / 1_000).toFixed(0)}k` : `${Math.round(value)}`;
}

function formatMoney(value: number | null | undefined, currency: string): string {
  return value == null ? "—" : `${currency} ${Math.round(value).toLocaleString("en-US")}`;
}

type TooltipItem = { dataKey?: string; value?: number | null };

function YoyTooltip({
  active,
  payload,
  label,
  currency,
}: {
  active?: boolean;
  payload?: TooltipItem[];
  label?: string;
  currency: string;
}) {
  if (!active || !payload?.length) return null;
  const value = (key: string) => payload.find((p) => p.dataKey === key)?.value;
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
      <p style={{ margin: "0 0 4px 0" }}>{formatMonthLabel(label ?? "")}</p>
      <p style={{ margin: 0 }}>This year: {formatMoney(value("thisYear"), currency)}</p>
      <p style={{ margin: 0 }}>A year earlier: {formatMoney(value("lastYear"), currency)}</p>
    </div>
  );
}

function Swatch({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
      {label}
    </span>
  );
}

/** Each month's spending beside the same month a year earlier, and the like-for-like change. */
export function YearOverYearChart({ yoy, currency }: { yoy: ReadyYoy; currency: string }) {
  const { thisYear, lastYear, months } = yoy.totals;
  const change = lastYear > 0 ? (thisYear - lastYear) / lastYear : 0;
  const axisTickProps = { fontSize: 10, fill: "var(--text-subtle)" };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-(--text-secondary)">
        <span className="text-2xl font-semibold text-(--text)">
          {change >= 0 ? "+" : "−"}
          {Math.abs(Math.round(change * 100))}%
        </span>{" "}
        spent compared with the same {months === 1 ? "month" : `${months} months`} a year earlier (
        {formatMoney(thisYear, currency)} against {formatMoney(lastYear, currency)}).
      </p>
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={yoy.points} barGap={2} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="month"
            tickFormatter={formatMonthLabel}
            tickLine={false}
            axisLine={false}
            tick={axisTickProps}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={axisTickProps}
            width={44}
            tickFormatter={formatAxisTick}
          />
          <Tooltip
            content={<YoyTooltip currency={currency} />}
            isAnimationActive={false}
            wrapperStyle={{ zIndex: 100 }}
          />
          <Bar dataKey="lastYear" fill={LAST_YEAR_COLOR} radius={[4, 4, 0, 0]} />
          <Bar dataKey="thisYear" fill={THIS_YEAR_COLOR} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-(--text-secondary)">
        <Swatch color={LAST_YEAR_COLOR} label="A year earlier" />
        <Swatch color={THIS_YEAR_COLOR} label="This year" />
      </div>
    </div>
  );
}
