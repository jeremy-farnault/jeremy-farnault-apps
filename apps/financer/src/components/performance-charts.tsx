"use client";

import { ASSET_CLASS_COLORS, ASSET_SOURCE_COLORS, FALLBACK_COLOR } from "@/lib/constants";
import type {
  AllocationOverTime,
  Contributions,
  CurrencyVsMarket,
  Drawdown,
  HoldingPoint,
  RiskVsReturn,
} from "@/lib/performance";
import { ASSET_CLASSES, UNTAGGED } from "@/lib/portfolio-lists";
import { Select, SelectItem } from "@jf/ui";
import { formatMonth } from "@jf/ui/dates";
import { useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import { assetClassLabel } from "./portfolio-tags";

const VALUE_COLOR = "var(--primary)";
const CONTRIBUTIONS_COLOR = "var(--text-subtle)";
const MARKET_COLOR = "var(--primary)";
const CURRENCY_COLOR = "var(--teal-400)";

const axisTick = { fontSize: 10, fill: "var(--text-subtle)" };

function formatAxisMoney(value: number): string {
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

function formatPct(value: number | null | undefined): string {
  if (value == null) return "—";
  const pct = value * 100;
  return `${pct > 0 ? "+" : pct < 0 ? "−" : ""}${Math.abs(pct).toFixed(1)}%`;
}

type TooltipItem = {
  dataKey?: string;
  value?: number | null;
  payload?: Record<string, unknown>;
};

function ChartTooltip({
  active,
  payload,
  label,
  lines,
}: {
  active?: boolean;
  payload?: TooltipItem[];
  label?: string;
  lines: (
    value: (key: string) => number | null | undefined,
    point: Record<string, unknown>
  ) => [string, string][];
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
      <p style={{ margin: "0 0 4px 0" }}>{formatMonth(label ?? "", "compact")}</p>
      {lines(value, payload[0]?.payload ?? {}).map(([name, text]) => (
        <p key={name} style={{ margin: 0 }}>
          {name}: {text}
        </p>
      ))}
    </div>
  );
}

function Swatch({
  color,
  label,
  dashed = false,
}: { color: string; label: string; dashed?: boolean }) {
  return (
    <span className="flex items-center gap-1.5">
      <span
        className="inline-block h-0.5 w-3"
        style={
          dashed ? { borderTop: `2px dashed ${color}` } : { backgroundColor: color, height: 2 }
        }
      />
      {label}
    </span>
  );
}

function SourcePicker({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (id: string) => void;
  options: { id: string; name: string }[];
}) {
  return (
    <div className="w-48 max-w-full">
      <Select value={value} onValueChange={onChange} placeholder="Source">
        {options.map((o) => (
          <SelectItem key={o.id} value={o.id}>
            {o.name}
          </SelectItem>
        ))}
      </Select>
    </div>
  );
}

/**
 * The money put in (the first value, then each month's net flow) against what it's worth, for
 * the total or one source, in the home currency: the gap between the two lines is growth.
 */
export function ContributionsChart({
  contributions,
  currency,
}: {
  contributions: Extract<Contributions, { status: "ready" }>;
  currency: string;
}) {
  const [selected, setSelected] = useState("total");
  const options = [contributions.total, ...contributions.sources];
  const series = options.find((s) => s.id === selected) ?? contributions.total;
  const latest = [...series.points]
    .reverse()
    .find((p) => p.value !== null && p.contributions !== null);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-(--text-secondary)">
          {latest ? (
            <>
              <span className="text-2xl font-semibold text-(--text)">
                {formatMoney((latest.value ?? 0) - (latest.contributions ?? 0), currency)}
              </span>{" "}
              of growth on {formatMoney(latest.contributions, currency)} put in
            </>
          ) : (
            "No month with its flow yet."
          )}
        </p>
        <SourcePicker value={series.id} onChange={setSelected} options={options} />
      </div>
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={series.points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="month"
            tickFormatter={(month: string) => formatMonth(month, "compact")}
            tickLine={false}
            axisLine={false}
            tick={axisTick}
          />
          <YAxis
            domain={["auto", "auto"]}
            tickLine={false}
            axisLine={false}
            tick={axisTick}
            width={52}
            tickFormatter={formatAxisMoney}
          />
          <Tooltip
            content={
              <ChartTooltip
                lines={(value) => {
                  const v = value("value");
                  const c = value("contributions");
                  return [
                    ["Value", formatMoney(v, currency)],
                    ["Put in", formatMoney(c, currency)],
                    ["Growth", v != null && c != null ? formatMoney(v - c, currency) : "—"],
                  ];
                }}
              />
            }
            isAnimationActive={false}
            wrapperStyle={{ zIndex: 100 }}
          />
          <Line dataKey="value" stroke={VALUE_COLOR} strokeWidth={2} dot={false} type="monotone" />
          <Line
            dataKey="contributions"
            stroke={CONTRIBUTIONS_COLOR}
            strokeWidth={2}
            strokeDasharray="4 3"
            dot={false}
            type="stepAfter"
          />
        </LineChart>
      </ResponsiveContainer>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-(--text-secondary)">
        <Swatch color={VALUE_COLOR} label="Value" />
        <Swatch color={CONTRIBUTIONS_COLOR} label="Put in (first value + net flows)" dashed />
      </div>
      <p className="text-xs text-(--text-subtle)">
        The line breaks from the first month with a value but no net flow.
      </p>
    </div>
  );
}

/**
 * One foreign-currency source's monthly return in the home currency, as bars stacked from its
 * market part (the return in its own currency) and its currency part (what the rate added).
 */
export function CurrencyMarketChart({
  split,
  homeCurrency,
}: {
  split: Extract<CurrencyVsMarket, { status: "ready" }>;
  homeCurrency: string;
}) {
  const [selected, setSelected] = useState(split.sources[0]?.id ?? "");
  const source = split.sources.find((s) => s.id === selected) ?? split.sources[0];
  if (!source) return null;
  const points = source.points.map((p) => ({
    month: p.month,
    market: p.market === null ? null : p.market * 100,
    currency: p.currency === null ? null : p.currency * 100,
  }));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-(--text-secondary)">
          Over the range:{" "}
          <span className="font-semibold text-(--text)">{formatPct(source.period.market)}</span>{" "}
          from the market,{" "}
          <span className="font-semibold text-(--text)">{formatPct(source.period.currency)}</span>{" "}
          from {source.currency} against {homeCurrency}.
        </p>
        <SourcePicker
          value={source.id}
          onChange={setSelected}
          options={split.sources.map((s) => ({ id: s.id, name: `${s.name} (${s.currency})` }))}
        />
      </div>
      <ResponsiveContainer width="100%" height={200}>
        <BarChart
          data={points}
          stackOffset="sign"
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
        >
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="month"
            tickFormatter={(month: string) => formatMonth(month, "compact")}
            tickLine={false}
            axisLine={false}
            tick={axisTick}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={axisTick}
            width={44}
            tickFormatter={(v: number) => `${v.toFixed(0)}%`}
          />
          <Tooltip
            content={
              <ChartTooltip
                lines={(value) => {
                  const m = value("market");
                  const c = value("currency");
                  return [
                    ["Market", formatPct(m == null ? null : m / 100)],
                    ["Currency", formatPct(c == null ? null : c / 100)],
                    [
                      `In ${homeCurrency}`,
                      formatPct(m != null && c != null ? (m + c) / 100 : null),
                    ],
                  ];
                }}
              />
            }
            isAnimationActive={false}
            wrapperStyle={{ zIndex: 100 }}
          />
          <ReferenceLine y={0} stroke="var(--border-strong)" />
          <Bar dataKey="market" stackId="return" fill={MARKET_COLOR} />
          <Bar dataKey="currency" stackId="return" fill={CURRENCY_COLOR} />
        </BarChart>
      </ResponsiveContainer>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-(--text-secondary)">
        <span className="flex items-center gap-1.5">
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: MARKET_COLOR }}
          />
          Market (in {source.currency})
        </span>
        <span className="flex items-center gap-1.5">
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: CURRENCY_COLOR }}
          />
          Currency ({source.currency} vs {homeCurrency})
        </span>
      </div>
    </div>
  );
}

const DRAWDOWN_COLOR = "var(--red-500)";

/**
 * How far the investable portfolio sits below its last peak each month, measured on its chained
 * return (growth of 1), so money taken out never reads as a fall.
 */
export function DrawdownChart({ drawdown }: { drawdown: Extract<Drawdown, { status: "ready" }> }) {
  const points = drawdown.points.map((p) => ({ month: p.month, drawdown: p.drawdown * 100 }));
  const latest = drawdown.points.at(-1)?.drawdown ?? 0;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-(--text-secondary)">
        <span className="text-2xl font-semibold text-(--text)">
          {latest > -0.0005 ? "At its peak" : formatPct(latest)}
        </span>{" "}
        {latest > -0.0005 ? "" : "below the last peak"} · worst in the range{" "}
        <span className="font-semibold text-(--text)">{formatPct(drawdown.worst)}</span>
      </p>
      <ResponsiveContainer width="100%" height={180}>
        <AreaChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="month"
            tickFormatter={(month: string) => formatMonth(month, "compact")}
            tickLine={false}
            axisLine={false}
            tick={axisTick}
          />
          <YAxis
            domain={["auto", 0]}
            tickLine={false}
            axisLine={false}
            tick={axisTick}
            width={44}
            tickFormatter={(v: number) => `${v.toFixed(0)}%`}
          />
          <Tooltip
            content={
              <ChartTooltip
                lines={(value) => {
                  const d = value("drawdown");
                  return [["Below the peak", formatPct(d == null ? null : d / 100)]];
                }}
              />
            }
            isAnimationActive={false}
            wrapperStyle={{ zIndex: 100 }}
          />
          <ReferenceLine y={0} stroke="var(--border-strong)" />
          <Area
            dataKey="drawdown"
            stroke={DRAWDOWN_COLOR}
            fill={DRAWDOWN_COLOR}
            fillOpacity={0.2}
            type="monotone"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

type RiskDot = { name: string; volatility: number; return: number; months: number; color: string };

function RiskTooltip({ active, payload }: { active?: boolean; payload?: { payload?: RiskDot }[] }) {
  const dot = payload?.[0]?.payload;
  if (!active || !dot) return null;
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
      <p style={{ margin: "0 0 4px 0" }}>{dot.name}</p>
      <p style={{ margin: 0 }}>Return: {formatPct(dot.return / 100)}</p>
      <p style={{ margin: 0 }}>Volatility: {dot.volatility.toFixed(1)}% a year</p>
      <p style={{ margin: 0 }}>{dot.months} monthly returns</p>
    </div>
  );
}

/**
 * Each source's volatility (how bumpy its monthly returns are, annualised) against its return
 * over the range. A source shows once it has 12 monthly returns; the others are listed.
 */
export function RiskReturnChart({ risk }: { risk: Extract<RiskVsReturn, { status: "ready" }> }) {
  const dots: RiskDot[] = risk.points.map((p, i) => ({
    name: p.name,
    volatility: p.volatility * 100,
    return: p.return * 100,
    months: p.months,
    color: p.color ?? ASSET_SOURCE_COLORS[i % ASSET_SOURCE_COLORS.length] ?? FALLBACK_COLOR,
  }));
  return (
    <div className="flex flex-col gap-3">
      <ResponsiveContainer width="100%" height={220}>
        <ScatterChart margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
          <CartesianGrid stroke="var(--border)" />
          <XAxis
            type="number"
            dataKey="volatility"
            name="Volatility"
            tickLine={false}
            axisLine={false}
            tick={axisTick}
            tickFormatter={(v: number) => `${v.toFixed(0)}%`}
            label={{
              value: "Volatility (a year)",
              position: "insideBottom",
              offset: -4,
              fontSize: 10,
              fill: "var(--text-subtle)",
            }}
          />
          <YAxis
            type="number"
            dataKey="return"
            name="Return"
            tickLine={false}
            axisLine={false}
            tick={axisTick}
            width={44}
            tickFormatter={(v: number) => `${v.toFixed(0)}%`}
          />
          <ZAxis range={[80, 80]} />
          <ReferenceLine y={0} stroke="var(--border-strong)" />
          <Tooltip
            content={<RiskTooltip />}
            isAnimationActive={false}
            wrapperStyle={{ zIndex: 100 }}
          />
          {dots.map((dot) => (
            <Scatter key={dot.name} data={[dot]} fill={dot.color} />
          ))}
        </ScatterChart>
      </ResponsiveContainer>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-(--text-secondary)">
        {dots.map((dot) => (
          <span key={dot.name} className="flex items-center gap-1.5">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: dot.color }}
            />
            {dot.name}
          </span>
        ))}
      </div>
      {risk.short.length > 0 && (
        <p className="text-xs text-(--text-subtle)">
          Not plotted yet (12 monthly returns needed):{" "}
          {risk.short.map((s) => `${s.name} (${s.months})`).join(", ")}.
        </p>
      )}
    </div>
  );
}

const ALLOCATION_BUCKETS = [...ASSET_CLASSES, UNTAGGED] as const;

function bucketColor(bucket: string): string {
  return ASSET_CLASS_COLORS[bucket as keyof typeof ASSET_CLASS_COLORS] ?? FALLBACK_COLOR;
}

/**
 * Asset-class shares month by month, stacked to 100%, for the investable picture or the total.
 * Past months use today's tags; a broker account's months before its holdings are untagged.
 */
export function AllocationChart({
  allocation,
  currency,
}: {
  allocation: Extract<AllocationOverTime, { status: "ready" }>;
  currency: string;
}) {
  const [picture, setPicture] = useState<"investable" | "total">("investable");
  const present = ALLOCATION_BUCKETS.filter((bucket) =>
    allocation.months.some((m) => m[picture].some((b) => b.bucket === bucket && b.amount > 0))
  );
  const points = allocation.months.map((m) => ({
    month: m.month,
    ...Object.fromEntries(
      present.map((bucket) => {
        const found = m[picture].find((b) => b.bucket === bucket);
        return [bucket, m[picture].length === 0 ? null : (found?.share ?? 0) * 100];
      })
    ),
    ...Object.fromEntries(
      present.map((bucket) => [
        `${bucket}Amount`,
        m[picture].find((b) => b.bucket === bucket)?.amount ?? 0,
      ])
    ),
  }));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-1 self-start rounded-[12px] bg-(--surface-150) p-1">
        {(["investable", "total"] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={picture === v}
            onClick={() => setPicture(v)}
            className={`h-8 px-3 rounded-[10px] text-xs font-medium capitalize transition-colors ${
              picture === v
                ? "bg-(--primary) text-(--text-on-strong-hue)"
                : "text-(--text-secondary) hover:bg-(--surface-200)"
            }`}
          >
            {v}
          </button>
        ))}
      </div>
      <ResponsiveContainer width="100%" height={220}>
        <AreaChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="month"
            tickFormatter={(month: string) => formatMonth(month, "compact")}
            tickLine={false}
            axisLine={false}
            tick={axisTick}
          />
          <YAxis
            domain={[0, 100]}
            tickLine={false}
            axisLine={false}
            tick={axisTick}
            width={44}
            tickFormatter={(v: number) => `${v.toFixed(0)}%`}
          />
          <Tooltip
            content={
              <ChartTooltip
                lines={(value, point) =>
                  [...present].reverse().flatMap((bucket): [string, string][] => {
                    const share = value(bucket);
                    if (!share) return [];
                    // Untagged shows its amount too: how much is waiting to be tagged.
                    const amount = point[`${bucket}Amount`];
                    const text =
                      bucket === UNTAGGED && typeof amount === "number"
                        ? `${share.toFixed(1)}% (${formatMoney(amount, currency)})`
                        : `${share.toFixed(1)}%`;
                    return [[assetClassLabel(bucket), text]];
                  })
                }
              />
            }
            isAnimationActive={false}
            wrapperStyle={{ zIndex: 100 }}
          />
          {present.map((bucket) => (
            <Area
              key={bucket}
              dataKey={bucket}
              stackId="allocation"
              stroke={bucketColor(bucket)}
              fill={bucketColor(bucket)}
              fillOpacity={0.6}
              type="monotone"
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-(--text-secondary)">
        {present.map((bucket) => (
          <span key={bucket} className="flex items-center gap-1.5">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: bucketColor(bucket) }}
            />
            {assetClassLabel(bucket)}
          </span>
        ))}
      </div>
      <p className="text-xs text-(--text-subtle)">
        Every month uses today's tags. A broker account's months before its holdings were entered
        count as untagged.
      </p>
    </div>
  );
}

/**
 * A holding's value over time in the home currency, with its own-currency value in the tooltip,
 * so a change that comes from the exchange rate shows. Opened from the holding's row.
 */
export function HoldingValueLine({
  points,
  currency,
  homeCurrency,
}: {
  points: HoldingPoint[];
  currency: string;
  homeCurrency: string;
}) {
  const valued = points.filter((p) => p.home !== null);
  if (valued.length < 2) {
    const only = valued[0];
    return (
      <p className="px-1 text-xs text-(--text-subtle)">
        {only
          ? `${formatMoney(only.home, homeCurrency)} in ${formatMonth(only.month, "compact")}. The line fills month by month.`
          : "No value yet."}
      </p>
    );
  }
  return (
    <ResponsiveContainer width="100%" height={100}>
      <LineChart data={points} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
        <XAxis
          dataKey="month"
          tickFormatter={(month: string) => formatMonth(month, "compact")}
          tickLine={false}
          axisLine={false}
          tick={axisTick}
          minTickGap={16}
        />
        <YAxis hide domain={["auto", "auto"]} />
        <Tooltip
          content={
            <ChartTooltip
              lines={(value, point) => {
                const local = point.local;
                const lines: [string, string][] = [
                  ["Value", formatMoney(value("home"), homeCurrency)],
                ];
                if (currency !== homeCurrency && typeof local === "number") {
                  lines.push([currency, formatMoney(local, currency)]);
                }
                return lines;
              }}
            />
          }
          isAnimationActive={false}
          wrapperStyle={{ zIndex: 100 }}
        />
        <Line dataKey="home" stroke={VALUE_COLOR} strokeWidth={2} dot={{ r: 2 }} type="monotone" />
      </LineChart>
    </ResponsiveContainer>
  );
}
