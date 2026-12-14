"use client";

import { type HabitType, minutesToTime, prepareChartData } from "@/lib/chart-data";
import type { HabitLog } from "@/lib/queries";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface HabitChartProps {
  logs: HabitLog[];
  type: HabitType;
  color: string;
  from: string;
  to: string;
}

function formatXTick(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function HabitChart({ logs, type, color, from, to }: HabitChartProps) {
  const data = prepareChartData(logs, type, from, to);
  // A time habit plots a time of day (minutes after midnight), labelled as a clock time.
  const formatValue = (v: unknown) => (type === "time" ? minutesToTime(Number(v)) : String(v));

  if (data.length === 0) {
    return (
      <div className="flex h-[120px] items-center justify-center text-sm text-(--text-subtle)">
        No data for this period
      </div>
    );
  }

  const interval = Math.max(0, Math.ceil(data.length / 6) - 1);

  const commonAxisProps = {
    tickLine: false as const,
    axisLine: false as const,
    tick: { fontSize: 10, fill: "var(--text-subtle)" },
  };

  const commonMargin = { top: 4, right: 8, left: -28, bottom: 0 };

  const tooltipStyle = {
    fontSize: 11,
    zIndex: 50,
    borderRadius: 12,
    // grey-700 in light, so the tooltip looks the same; a light chip in dark.
    backgroundColor: "var(--text-secondary)",
  };
  const tooltipTextStyle = { color: "var(--text-inverse)" };

  if (type === "boolean") {
    const rangeDays = (new Date(to).getTime() - new Date(from).getTime()) / 86_400_000;
    const barSize = rangeDays > 180 ? 2 : rangeDays > 60 ? 4 : 8;

    return (
      <div style={{ color }}>
        <ResponsiveContainer width="100%" height={120}>
          <BarChart data={data} margin={commonMargin}>
            <CartesianGrid vertical={false} stroke="var(--border-strong)" />
            <XAxis
              dataKey="date"
              interval={interval}
              tickFormatter={formatXTick}
              {...commonAxisProps}
            />
            <YAxis
              domain={[0, 1]}
              ticks={[0, 1]}
              tickFormatter={(v) => (v === 1 ? "Done" : "")}
              {...commonAxisProps}
            />
            <Tooltip
              formatter={(value) => [value === 1 ? "Done" : "Not done", ""]}
              labelFormatter={(label) => formatXTick(label as string)}
              contentStyle={tooltipStyle}
              labelStyle={tooltipTextStyle}
              itemStyle={tooltipTextStyle}
              isAnimationActive={false}
            />
            <Bar dataKey="value" fill="currentColor" radius={[3, 3, 0, 0]} barSize={barSize} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  return (
    <div style={{ color }}>
      <ResponsiveContainer width="100%" height={120}>
        <LineChart data={data} margin={commonMargin}>
          <CartesianGrid vertical={false} stroke="var(--border-strong)" />
          <XAxis
            dataKey="date"
            interval={interval}
            tickFormatter={formatXTick}
            {...commonAxisProps}
          />
          <YAxis
            tickFormatter={formatValue}
            // Times sit within half an hour of the earliest and latest, not from midnight.
            {...(type === "time" ? { domain: ["dataMin - 30", "dataMax + 30"] } : {})}
            {...commonAxisProps}
          />
          <Tooltip
            formatter={(value) => [formatValue(value), type === "time" ? "Time" : "Value"]}
            labelFormatter={(label) => formatXTick(label as string)}
            contentStyle={tooltipStyle}
            labelStyle={tooltipTextStyle}
            itemStyle={tooltipTextStyle}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={2}
            dot={data.length <= 60 ? { fill: color, stroke: color } : false}
            activeDot={{ r: 4, fill: color, stroke: color }}
            connectNulls={false}
            // @ts-expect-error — recharts types don't accept boolean but false works at runtime
            clip={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
