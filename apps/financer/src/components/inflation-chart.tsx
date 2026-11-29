"use client";

import type { Inflation } from "@/lib/insights";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type ReadyInflation = Extract<Inflation, { status: "ready" }>;

const NOMINAL_COLOR = "var(--text-subtle)";
const REAL_COLOR = "var(--primary)";

function formatMonthLabel(month: string): string {
  return new Date(`${month}-01`).toLocaleDateString("en-US", { month: "short", year: "2-digit" });
}

function formatLongMonth(month: string): string {
  return new Date(`${month}-01`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

function formatAxisTick(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(0)}k`;
  return `${Math.round(value)}`;
}

function formatMoney(value: number | null | undefined, currency: string): string {
  return value == null ? "—" : `${currency} ${Math.round(value).toLocaleString("en-US")}`;
}

type TooltipItem = { dataKey?: string; name?: string; value?: number | null };

function InflationTooltip({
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
      {payload.map((item) => (
        <p key={item.dataKey} style={{ margin: 0 }}>
          {item.name}: {formatMoney(item.value, currency)}
        </p>
      ))}
    </div>
  );
}

function Pair({
  title,
  points,
  nominalKey,
  realKey,
  currency,
  baseLabel,
}: {
  title: string;
  points: ReadyInflation["points"];
  nominalKey: "netWorth" | "spending";
  realKey: "realNetWorth" | "realSpending";
  currency: string;
  baseLabel: string;
}) {
  const axisTickProps = { fontSize: 10, fill: "var(--text-subtle)" };
  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs font-medium text-(--text-secondary)">{title}</p>
      <ResponsiveContainer width="100%" height={180}>
        <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="month"
            tickFormatter={formatMonthLabel}
            tickLine={false}
            axisLine={false}
            tick={axisTickProps}
          />
          <YAxis
            domain={["auto", "auto"]}
            tickLine={false}
            axisLine={false}
            tick={axisTickProps}
            width={52}
            tickFormatter={formatAxisTick}
          />
          <Tooltip
            content={<InflationTooltip currency={currency} />}
            isAnimationActive={false}
            wrapperStyle={{ zIndex: 100 }}
          />
          <Line
            dataKey={nominalKey}
            name="As logged"
            stroke={NOMINAL_COLOR}
            strokeDasharray="4 4"
            strokeWidth={1.5}
            dot={false}
            connectNulls
            type="monotone"
          />
          <Line
            dataKey={realKey}
            name={baseLabel}
            stroke={REAL_COLOR}
            strokeWidth={2}
            dot={false}
            connectNulls
            type="monotone"
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Net worth and spending as logged, and in the money of the range's latest indexed month. */
export function InflationChart({
  inflation,
  currency,
}: {
  inflation: ReadyInflation;
  currency: string;
}) {
  const baseLabel = `In ${formatLongMonth(inflation.baseMonth)} money`;
  const worth = inflation.points.filter((p) => p.realNetWorth !== null);
  const first = worth[0];
  const last = worth.at(-1);
  const realGrowth =
    first?.realNetWorth && last?.realNetWorth ? last.realNetWorth / first.realNetWorth - 1 : null;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-(--text-secondary)">
        Prices rose{" "}
        <span className="text-2xl font-semibold text-(--text)">
          {(inflation.priceChange * 100).toFixed(1)}%
        </span>{" "}
        over this range.
        {realGrowth !== null &&
          ` Once that's counted, your net worth ${realGrowth >= 0 ? "grew" : "shrank"} ${Math.abs(Math.round(realGrowth * 100))}%.`}
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <Pair
          title="Net worth"
          points={inflation.points}
          nominalKey="netWorth"
          realKey="realNetWorth"
          currency={currency}
          baseLabel={baseLabel}
        />
        <Pair
          title="Spending"
          points={inflation.points}
          nominalKey="spending"
          realKey="realSpending"
          currency={currency}
          baseLabel={baseLabel}
        />
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-(--text-secondary)">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-3" style={{ backgroundColor: NOMINAL_COLOR }} />
          As logged
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-3" style={{ backgroundColor: REAL_COLOR }} />
          {baseLabel}
        </span>
      </div>
    </div>
  );
}
