"use client";

import { CURRENCY_COLORS, FALLBACK_COLOR } from "@/lib/constants";
import type { CurrencyExposure } from "@/lib/insights";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type ReadyExposure = Extract<CurrencyExposure, { status: "ready" }>;

const FX_COLOR = "var(--teal-400)";

function colorOf(currency: string): string {
  return CURRENCY_COLORS[currency as keyof typeof CURRENCY_COLORS] ?? FALLBACK_COLOR;
}

function formatMonthLabel(month: string): string {
  return new Date(`${month}-01`).toLocaleDateString("en-US", { month: "short", year: "2-digit" });
}

function formatAxisTick(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(0)}k`;
  return `${Math.round(value)}`;
}

function formatMoney(value: number, currency: string): string {
  const sign = value < 0 ? "−" : value > 0 ? "+" : "";
  return `${sign}${currency} ${Math.round(Math.abs(value)).toLocaleString("en-US")}`;
}

type TooltipItem = { dataKey?: string; name?: string; value?: number | null; color?: string };

function ExposureTooltip({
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
  const items = payload.filter((p) => p.value != null);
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
      {items.map((item) => (
        <p key={item.dataKey} style={{ margin: 0 }}>
          {item.name}: {currency} {Math.round(item.value ?? 0).toLocaleString("en-US")}
        </p>
      ))}
    </div>
  );
}

/**
 * Assets by currency over time, and under it how much exchange rates moved them each month.
 */
export function CurrencyExposureChart({
  exposure,
  homeCurrency,
}: {
  exposure: ReadyExposure;
  homeCurrency: string;
}) {
  const rows = exposure.points.map((p) => ({ month: p.month, ...p.byCurrency, fx: p.fxEffect }));
  const latest = [...exposure.points].reverse().find((p) => p.byCurrency)?.byCurrency ?? {};
  const total = Object.values(latest).reduce((sum, v) => sum + v, 0);
  const foreign = total > 0 ? 1 - (latest[homeCurrency] ?? 0) / total : 0;
  const fxTotal = exposure.points.reduce((sum, p) => sum + (p.fxEffect ?? 0), 0);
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
  const yAxis = (
    <YAxis
      tickLine={false}
      axisLine={false}
      tick={axisTickProps}
      width={52}
      tickFormatter={formatAxisTick}
    />
  );
  const tooltip = (
    <Tooltip
      content={<ExposureTooltip currency={homeCurrency} />}
      isAnimationActive={false}
      wrapperStyle={{ zIndex: 100 }}
    />
  );

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-(--text-secondary)">
        <span className="text-2xl font-semibold text-(--text)">{Math.round(foreign * 100)}%</span>{" "}
        of your assets are held outside {homeCurrency}. Over this range, exchange rates moved them
        by {formatMoney(fxTotal, homeCurrency)}.
      </p>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={rows} syncId="currency" margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          {xAxis}
          {yAxis}
          {tooltip}
          {exposure.currencies.map((currency) => (
            <Bar
              key={currency}
              dataKey={currency}
              name={currency}
              stackId="assets"
              fill={colorOf(currency)}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
      <ResponsiveContainer width="100%" height={140}>
        <BarChart data={rows} syncId="currency" margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          {xAxis}
          {yAxis}
          {tooltip}
          <ReferenceLine y={0} stroke="var(--border-strong)" />
          <Bar dataKey="fx" name="Exchange-rate effect" fill={FX_COLOR} radius={[4, 4, 4, 4]} />
        </BarChart>
      </ResponsiveContainer>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-(--text-secondary)">
        {exposure.currencies.map((currency) => (
          <span key={currency} className="flex items-center gap-1.5">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: colorOf(currency) }}
            />
            {currency}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: FX_COLOR }}
          />
          Exchange-rate effect (bottom chart)
        </span>
      </div>
    </div>
  );
}
