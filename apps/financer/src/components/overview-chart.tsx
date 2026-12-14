"use client";

import {
  ASSET_SOURCE_COLORS,
  CATEGORY_COLORS,
  FALLBACK_COLOR,
  INCOME_SOURCE_COLORS,
} from "@/lib/constants";
import type { AssetSourceRow, IncomeSourceRow, MonthlyTotals } from "@/lib/queries";
import { formatMonth } from "@jf/ui/dates";
import { formatAmount } from "@jf/ui/numbers";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

// The same colour as the net worth line on Insights.
const NET_WORTH_COLOR = "var(--primary)";
const NET_WORTH_KEY = "netWorth";

type TooltipItem = { name: string; value: number; color: string; dataKey: string };

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipItem[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const items = payload.filter((p) => p.name && p.value !== 0);
  if (!items.length) return null;

  return (
    <div
      style={{
        fontSize: 11,
        borderRadius: 12,
        backgroundColor: "var(--text-secondary)",
        padding: "8px 12px",
      }}
    >
      <p style={{ color: "var(--text-inverse)", margin: "0 0 4px 0" }}>
        {formatMonth(label ?? "", "compact")}
      </p>
      {items.map((item) => (
        <div
          key={item.dataKey}
          style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--text-inverse)" }}
        >
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: "50%",
              backgroundColor: item.color,
              flexShrink: 0,
              display: "inline-block",
            }}
          />
          <span>
            {item.dataKey.startsWith("debts_")
              ? `${item.name}: ${formatAmount(Math.abs(item.value))} owed`
              : `${item.name}: ${formatAmount(item.value)}`}
          </span>
        </div>
      ))}
    </div>
  );
}

const STACK_LABELS: Record<string, string> = {
  spending: "Spending",
  income: "Income",
  assets: "Assets",
  debts: "Debts owed",
  netWorth: "Net worth",
};
const STACK_ORDER = ["spending", "assets", "debts", "netWorth", "income"];

function AllChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipItem[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;

  const groups: Record<string, { total: number; color: string }> = {};
  for (const item of payload) {
    const prefix = item.dataKey.split("_")[0];
    if (!prefix || item.value === 0) continue;
    if (!groups[prefix]) groups[prefix] = { total: 0, color: item.color };
    groups[prefix].total += item.value;
  }

  const entries = STACK_ORDER.flatMap((k) => {
    const g = groups[k];
    return g?.total ? [[k, g] as const] : [];
  });
  if (!entries.length) return null;

  return (
    <div
      style={{
        fontSize: 11,
        borderRadius: 12,
        backgroundColor: "var(--text-secondary)",
        padding: "8px 12px",
      }}
    >
      <p style={{ color: "var(--text-inverse)", margin: "0 0 4px 0" }}>
        {formatMonth(label ?? "", "compact")}
      </p>
      {entries.map(([prefix, { total, color }]) => (
        <div
          key={prefix}
          style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--text-inverse)" }}
        >
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: "50%",
              backgroundColor: color,
              flexShrink: 0,
              display: "inline-block",
            }}
          />
          <span>
            {STACK_LABELS[prefix] ?? prefix}:{" "}
            {formatAmount(prefix === "debts" ? Math.abs(total) : total)}
          </span>
        </div>
      ))}
    </div>
  );
}

export function OverviewChart({
  data,
  assetSources,
  incomeSources,
}: {
  data: MonthlyTotals[];
  assetSources: AssetSourceRow[];
  incomeSources: IncomeSourceRow[];
}) {
  const hasAnyData = data.some(
    (d) =>
      d.spending > 0 ||
      Object.values(d.assets).some((v) => v !== 0) ||
      Object.values(d.debts).some((v) => v !== 0) ||
      Object.values(d.income).some((v) => v > 0)
  );
  if (!hasAnyData) return null;

  const allAssetSources = Array.from(new Set(data.flatMap((d) => Object.keys(d.assets))));
  const allDebtSources = Array.from(new Set(data.flatMap((d) => Object.keys(d.debts))));
  const hasDebts = allDebtSources.length > 0;
  const allIncomeSources = Array.from(new Set(data.flatMap((d) => Object.keys(d.income))));
  const allCategories = Array.from(new Set(data.flatMap((d) => Object.keys(d.spendingByCategory))));

  const chartData = data.map((d) => ({
    month: d.month,
    spending: d.spending,
    totalAssets: Object.values(d.assets).reduce((a, b) => a + b, 0),
    // Owned plus owed (debts are negative); null for a month with nothing logged, so the
    // line skips it instead of dropping to zero.
    [NET_WORTH_KEY]:
      Object.keys(d.assets).length + Object.keys(d.debts).length > 0
        ? [...Object.values(d.assets), ...Object.values(d.debts)].reduce((a, b) => a + b, 0)
        : null,
    totalIncome: Object.values(d.income).reduce((a, b) => a + b, 0),
    ...Object.fromEntries(allAssetSources.map((s) => [`assets_${s}`, d.assets[s] ?? 0])),
    ...Object.fromEntries(allDebtSources.map((s) => [`debts_${s}`, d.debts[s] ?? 0])),
    ...Object.fromEntries(allIncomeSources.map((s) => [`income_${s}`, d.income[s] ?? 0])),
    ...Object.fromEntries(
      allCategories.map((c) => [`spending_${c}`, d.spendingByCategory[c] ?? 0])
    ),
  }));

  const axisTickProps = { fontSize: 10, fill: "var(--text-subtle)" };

  // Totals are keyed by source id, so two sources can never merge; the bars show their names.
  const assetName = (sourceId: string) =>
    assetSources.find((s) => s.id === sourceId)?.name ?? sourceId;
  const incomeName = (sourceId: string) =>
    incomeSources.find((s) => s.id === sourceId)?.name ?? sourceId;

  const assetColor = (sourceId: string, i: number) =>
    assetSources.find((s) => s.id === sourceId)?.color ??
    ASSET_SOURCE_COLORS[i % ASSET_SOURCE_COLORS.length] ??
    FALLBACK_COLOR;

  // Debts stack below the axis (stackOffset "sign"), the last one rounded at the bottom.
  const debtBars = (keyPrefix: string) =>
    allDebtSources.map((sourceId, i) => (
      <Bar
        key={`${keyPrefix}debts_${sourceId}`}
        dataKey={`debts_${sourceId}`}
        stackId="assets"
        fill={assetColor(sourceId, allAssetSources.length + i)}
        name={assetName(sourceId)}
        radius={i === allDebtSources.length - 1 ? [0, 0, 4, 4] : [0, 0, 0, 0]}
      />
    ));

  const netWorthLine = (
    <Line
      dataKey={NET_WORTH_KEY}
      name="Net worth"
      stroke={NET_WORTH_COLOR}
      strokeWidth={2}
      dot={{ r: 2, fill: NET_WORTH_COLOR }}
      connectNulls
      isAnimationActive={false}
    />
  );

  return (
    <div className="flex flex-col gap-8">
      {/* Spending by category */}
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium text-(--text-secondary)">Spending</h3>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={chartData} barGap={4} barCategoryGap="30%">
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="month"
              tickFormatter={(month: string) => formatMonth(month, "compact")}
              tickLine={false}
              axisLine={false}
              tick={axisTickProps}
            />
            <YAxis tickLine={false} axisLine={false} tick={axisTickProps} width={40} />
            <Tooltip
              content={<ChartTooltip />}
              isAnimationActive={false}
              wrapperStyle={{ zIndex: 100 }}
            />
            {allCategories.map((category, i) => (
              <Bar
                key={category}
                dataKey={`spending_${category}`}
                stackId="spending"
                fill={CATEGORY_COLORS[category] ?? FALLBACK_COLOR}
                name={category}
                radius={i === allCategories.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Assets by source: owned above the axis, owed below, net worth across */}
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium text-(--text-secondary)">Assets</h3>
        <ResponsiveContainer width="100%" height={220}>
          <ComposedChart data={chartData} barGap={4} barCategoryGap="30%" stackOffset="sign">
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="month"
              tickFormatter={(month: string) => formatMonth(month, "compact")}
              tickLine={false}
              axisLine={false}
              tick={axisTickProps}
            />
            <YAxis tickLine={false} axisLine={false} tick={axisTickProps} width={40} />
            <Tooltip
              content={<ChartTooltip />}
              isAnimationActive={false}
              wrapperStyle={{ zIndex: 100 }}
            />
            {hasDebts && <ReferenceLine y={0} stroke="var(--border-strong)" />}
            {allAssetSources.map((sourceId, i) => (
              <Bar
                key={sourceId}
                dataKey={`assets_${sourceId}`}
                stackId="assets"
                fill={assetColor(sourceId, i)}
                name={assetName(sourceId)}
                radius={i === allAssetSources.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
              />
            ))}
            {debtBars("")}
            {netWorthLine}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Income by source */}
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium text-(--text-secondary)">Income</h3>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={chartData} barGap={4} barCategoryGap="30%">
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="month"
              tickFormatter={(month: string) => formatMonth(month, "compact")}
              tickLine={false}
              axisLine={false}
              tick={axisTickProps}
            />
            <YAxis tickLine={false} axisLine={false} tick={axisTickProps} width={40} />
            <Tooltip
              content={<ChartTooltip />}
              isAnimationActive={false}
              wrapperStyle={{ zIndex: 100 }}
            />
            {allIncomeSources.map((sourceId, i) => {
              const color =
                incomeSources.find((s) => s.id === sourceId)?.color ??
                INCOME_SOURCE_COLORS[i % INCOME_SOURCE_COLORS.length] ??
                FALLBACK_COLOR;
              return (
                <Bar
                  key={sourceId}
                  dataKey={`income_${sourceId}`}
                  stackId="income"
                  fill={color}
                  name={incomeName(sourceId)}
                  radius={i === allIncomeSources.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                />
              );
            })}
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* All: spending + income + assets */}
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium text-(--text-secondary)">All</h3>
        <ResponsiveContainer width="100%" height={220}>
          <ComposedChart data={chartData} barGap={4} barCategoryGap="30%" stackOffset="sign">
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="month"
              tickFormatter={(month: string) => formatMonth(month, "compact")}
              tickLine={false}
              axisLine={false}
              tick={axisTickProps}
            />
            <YAxis tickLine={false} axisLine={false} tick={axisTickProps} width={40} />
            <Tooltip
              content={<AllChartTooltip />}
              isAnimationActive={false}
              wrapperStyle={{ zIndex: 100 }}
            />
            {allCategories.map((category, i) => (
              <Bar
                key={`all_spending_${category}`}
                dataKey={`spending_${category}`}
                stackId="spending"
                fill={CATEGORY_COLORS[category] ?? FALLBACK_COLOR}
                name={category}
                radius={i === allCategories.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
              />
            ))}
            {allIncomeSources.map((sourceId, i) => {
              const color =
                incomeSources.find((s) => s.id === sourceId)?.color ??
                INCOME_SOURCE_COLORS[i % INCOME_SOURCE_COLORS.length] ??
                FALLBACK_COLOR;
              return (
                <Bar
                  key={`all_income_${sourceId}`}
                  dataKey={`income_${sourceId}`}
                  stackId="income"
                  fill={color}
                  name={incomeName(sourceId)}
                  radius={i === allIncomeSources.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                />
              );
            })}
            {allAssetSources.map((sourceId, i) => {
              const color =
                assetSources.find((s) => s.id === sourceId)?.color ??
                ASSET_SOURCE_COLORS[i % ASSET_SOURCE_COLORS.length] ??
                FALLBACK_COLOR;
              return (
                <Bar
                  key={`all_assets_${sourceId}`}
                  dataKey={`assets_${sourceId}`}
                  stackId="assets"
                  fill={color}
                  name={assetName(sourceId)}
                  radius={i === allAssetSources.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                />
              );
            })}
            {debtBars("all_")}
            {hasDebts && <ReferenceLine y={0} stroke="var(--border-strong)" />}
            {netWorthLine}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
