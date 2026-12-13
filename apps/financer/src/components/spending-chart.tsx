"use client";

import { FALLBACK_COLOR } from "@/lib/constants";
import type { SpendingRow } from "@/lib/queries";
import { formatAmount } from "@jf/ui/numbers";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

export function SpendingChart({
  data,
  categoryColors,
}: {
  data: SpendingRow[];
  categoryColors: Record<string, string>;
}) {
  if (data.length === 0) return null;

  const tooltipStyle = {
    fontSize: 11,
    borderRadius: 12,
    backgroundColor: "var(--text-secondary)",
    border: "none",
  };
  const tooltipTextStyle = { color: "var(--text-inverse)" };

  return (
    <div>
      <ResponsiveContainer width="100%" height={220}>
        <PieChart>
          <Pie
            data={data}
            dataKey="total"
            nameKey="category"
            cx="50%"
            cy="50%"
            outerRadius={90}
            strokeWidth={0}
          >
            {data.map((entry) => (
              <Cell key={entry.category} fill={categoryColors[entry.category] ?? FALLBACK_COLOR} />
            ))}
          </Pie>
          <Tooltip
            formatter={(value: number, name: string, props: { payload?: SpendingRow }) => [
              formatAmount(value),
              `${name} · ${props.payload?.currency ?? ""}`,
            ]}
            contentStyle={tooltipStyle}
            labelStyle={tooltipTextStyle}
            itemStyle={tooltipTextStyle}
            isAnimationActive={false}
          />
        </PieChart>
      </ResponsiveContainer>
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-1.5 px-2 mt-2">
        {data.map((entry) => (
          <div key={entry.category} className="flex items-center gap-1.5">
            <div
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: categoryColors[entry.category] ?? FALLBACK_COLOR }}
            />
            <span className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
              {entry.category}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
