"use client";

import type { CategoryTrend } from "@/lib/insights";
import { cn } from "@jf/ui";
import { useState } from "react";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const FLAG_COLOR = "var(--red-500)";

function formatMonthLabel(month: string): string {
  return new Date(`${month}-01`).toLocaleDateString("en-US", { month: "short", year: "2-digit" });
}

function formatAxisTick(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000) return `${(value / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
  return `${Math.round(value)}`;
}

function formatMoney(value: number | null | undefined, currency: string): string {
  return value == null ? "—" : `${currency} ${Math.round(value).toLocaleString("en-US")}`;
}

type TooltipItem = { dataKey?: string; value?: number | null; payload?: { flagged?: boolean } };

function TrendTooltip({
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
  const flagged = payload[0]?.payload?.flagged;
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
      <p style={{ margin: 0 }}>Spent: {formatMoney(value("amount"), currency)}</p>
      <p style={{ margin: 0 }}>12-month average: {formatMoney(value("average"), currency)}</p>
      {flagged && <p style={{ margin: "4px 0 0 0" }}>Well above its average</p>}
    </div>
  );
}

/**
 * One spending category at a time against its own 12-month average, months well above it in
 * red. Chips switch category; drifting categories come first, with their count of flags.
 */
export function CategoryTrendsChart({
  categories,
  colors,
  currency,
}: {
  categories: CategoryTrend[];
  colors: Record<string, string>;
  currency: string;
}) {
  const [selected, setSelected] = useState(categories[0]?.category);
  const trend = categories.find((c) => c.category === selected) ?? categories[0];
  const drifting = categories.filter((c) => c.flaggedMonths > 0);
  const axisTickProps = { fontSize: 10, fill: "var(--text-subtle)" };

  if (!trend) return null;
  const color = colors[trend.category] ?? "var(--primary)";

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-(--text-secondary)">
        {drifting.length === 0
          ? "No category ran well above its usual level in this range."
          : `${drifting.length} ${drifting.length === 1 ? "category" : "categories"} ran well above ${drifting.length === 1 ? "its" : "their"} usual level in this range.`}
      </p>
      <div className="flex flex-wrap gap-2">
        {categories.map((c) => {
          const active = c.category === trend.category;
          return (
            <button
              key={c.category}
              type="button"
              onClick={() => setSelected(c.category)}
              className={cn(
                "flex items-center gap-2 h-8 px-3 rounded-full text-xs font-medium border transition-colors",
                active
                  ? "border-(--border-strong) bg-(--surface-200) text-(--text)"
                  : "border-transparent bg-(--surface-150) text-(--text-subtle) hover:text-(--text-secondary)"
              )}
            >
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: colors[c.category] ?? "var(--primary)" }}
              />
              {c.category}
              {c.flaggedMonths > 0 && (
                <span className="rounded-full px-1.5 text-[10px] font-semibold text-(--text-inverse) bg-(--red-500)">
                  {c.flaggedMonths}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <ResponsiveContainer width="100%" height={240}>
        <ComposedChart data={trend.points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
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
            content={<TrendTooltip currency={currency} />}
            isAnimationActive={false}
            wrapperStyle={{ zIndex: 100 }}
          />
          <Bar dataKey="amount" radius={[6, 6, 0, 0]}>
            {trend.points.map((point) => (
              <Cell key={point.month} fill={point.flagged ? FLAG_COLOR : color} />
            ))}
          </Bar>
          <Line
            dataKey="average"
            stroke="var(--text-secondary)"
            strokeDasharray="4 4"
            strokeWidth={1.5}
            dot={false}
            connectNulls
            type="monotone"
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
