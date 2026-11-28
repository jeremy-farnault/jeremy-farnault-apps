"use client";

import type { SavingsRatePoint } from "@/lib/insights";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

function formatMonthLabel(month: string): string {
  return new Date(`${month}-01`).toLocaleDateString("en-US", { month: "short", year: "2-digit" });
}

function formatPercent(value: number | null | undefined): string {
  return value == null ? "—" : `${Math.round(value * 100)}%`;
}

type TooltipItem = { dataKey?: string; value?: number | null };

function RateTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipItem[];
  label?: string;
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
      <p style={{ margin: 0 }}>Kept: {formatPercent(value("rate"))}</p>
      <p style={{ margin: 0 }}>12-month average: {formatPercent(value("average"))}</p>
    </div>
  );
}

/** Each month's savings rate as a bar, its 12-month average as a line. */
export function SavingsRateChart({ points }: { points: SavingsRatePoint[] }) {
  const latest = [...points].reverse().find((p) => p.average !== null);
  const axisTickProps = { fontSize: 10, fill: "var(--text-subtle)" };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-(--text-secondary)">
        <span className="text-2xl font-semibold text-(--text)">
          {formatPercent(latest?.average)}
        </span>{" "}
        of your income kept, on average over the last 12 months.
      </p>
      <ResponsiveContainer width="100%" height={240}>
        <ComposedChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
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
            tickFormatter={(v: number) => formatPercent(v)}
          />
          <Tooltip
            content={<RateTooltip />}
            isAnimationActive={false}
            wrapperStyle={{ zIndex: 100 }}
          />
          <Bar dataKey="rate" fill="var(--primary)" fillOpacity={0.55} radius={[6, 6, 0, 0]} />
          <Line
            dataKey="average"
            stroke="var(--primary)"
            strokeWidth={2}
            dot={false}
            connectNulls
            type="monotone"
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
