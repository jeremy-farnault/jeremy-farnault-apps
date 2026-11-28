"use client";

import type { NetWorthPoint } from "@/lib/insights";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const SAVED_COLOR = "var(--primary)";
const OTHER_COLOR = "var(--teal-400)";
const OTHER_LABEL = "Markets, currency and anything unlogged";

function formatMonthLabel(month: string): string {
  return new Date(`${month}-01`).toLocaleDateString("en-US", { month: "short", year: "2-digit" });
}

function formatAxisTick(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(0)}k`;
  return `${Math.round(value)}`;
}

function formatMoney(value: number | null | undefined, currency: string): string {
  if (value == null) return "—";
  const sign = value < 0 ? "−" : "";
  return `${sign}${currency} ${Math.round(Math.abs(value)).toLocaleString("en-US")}`;
}

type TooltipItem = { dataKey?: string; value?: number | null };

function NetWorthTooltip({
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
  const lines: [string, number | null | undefined][] = [
    ["Net worth", value("netWorth")],
    ["Saved", value("saved")],
    [OTHER_LABEL, value("other")],
  ];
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
      {lines
        .filter(([, v]) => v !== undefined)
        .map(([name, v]) => (
          <p key={name} style={{ margin: 0 }}>
            {name}: {formatMoney(v, currency)}
          </p>
        ))}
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

/**
 * Net worth as a line, and under it each month's change split into what was saved and
 * everything else, as bars stacked either side of zero.
 */
export function NetWorthChart({ points, currency }: { points: NetWorthPoint[]; currency: string }) {
  const latest = [...points].reverse().find((p) => p.netWorth !== null);
  const axisTickProps = { fontSize: 10, fill: "var(--text-subtle)" };
  const xAxis = (
    <XAxis
      dataKey="month"
      tickFormatter={formatMonthLabel}
      tickLine={false}
      axisLine={false}
      tick={axisTickProps}
    />
  );
  const tooltip = (
    <Tooltip
      content={<NetWorthTooltip currency={currency} />}
      isAnimationActive={false}
      wrapperStyle={{ zIndex: 100 }}
    />
  );

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-(--text-secondary)">
        <span className="text-2xl font-semibold text-(--text)">
          {formatMoney(latest?.netWorth, currency)}
        </span>{" "}
        everything you own, pension included.
      </p>
      <ResponsiveContainer width="100%" height={200}>
        <LineChart
          data={points}
          syncId="net-worth"
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
        >
          <CartesianGrid vertical={false} stroke="var(--border)" />
          {xAxis}
          <YAxis
            domain={["auto", "auto"]}
            tickLine={false}
            axisLine={false}
            tick={axisTickProps}
            width={52}
            tickFormatter={formatAxisTick}
          />
          {tooltip}
          <Line
            dataKey="netWorth"
            stroke="var(--primary)"
            strokeWidth={2}
            dot={false}
            connectNulls
            type="monotone"
          />
        </LineChart>
      </ResponsiveContainer>
      <ResponsiveContainer width="100%" height={160}>
        <BarChart
          data={points}
          syncId="net-worth"
          stackOffset="sign"
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
        >
          <CartesianGrid vertical={false} stroke="var(--border)" />
          {xAxis}
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={axisTickProps}
            width={52}
            tickFormatter={formatAxisTick}
          />
          {tooltip}
          <ReferenceLine y={0} stroke="var(--border-strong)" />
          <Bar dataKey="saved" stackId="change" fill={SAVED_COLOR} />
          <Bar dataKey="other" stackId="change" fill={OTHER_COLOR} />
        </BarChart>
      </ResponsiveContainer>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-(--text-secondary)">
        <Swatch color={SAVED_COLOR} label="Saved (income − spending)" />
        <Swatch color={OTHER_COLOR} label={OTHER_LABEL} />
      </div>
    </div>
  );
}
