"use client";

import type { MoneyFlow } from "@/lib/insights";
import { formatMoney } from "@jf/ui/numbers";
import {
  Layer,
  Rectangle,
  ResponsiveContainer,
  Sankey,
  type SankeyNodeProps,
  Tooltip,
} from "recharts";

type ReadyFlow = Extract<MoneyFlow, { status: "ready" }>;

const POOL_COLOR = "var(--text-subtle)";
const SAVED_COLOR = "var(--primary)";
const FROM_SAVINGS_COLOR = "var(--text-muted)";
const POOL_NAME = "Money in";

interface FlowItem {
  name: string;
  amount: number;
  color: string;
}

/** The two sides of the flow, coloured: income in (and savings drawn), spending out (and saved). */
function sides(
  flow: ReadyFlow,
  incomeColors: Record<string, string>,
  categoryColors: Record<string, string>
): { into: FlowItem[]; out: FlowItem[] } {
  const into: FlowItem[] = flow.sources.map((s) => ({
    ...s,
    color: incomeColors[s.name] ?? POOL_COLOR,
  }));
  if (flow.fromSavings > 0) {
    into.push({ name: "From savings", amount: flow.fromSavings, color: FROM_SAVINGS_COLOR });
  }
  const out: FlowItem[] = flow.categories.map((c) => ({
    ...c,
    color: categoryColors[c.name] ?? POOL_COLOR,
  }));
  if (flow.saved > 0) out.push({ name: "Saved", amount: flow.saved, color: SAVED_COLOR });
  return { into, out };
}

/** What each node carries: Recharts types it loosely, so the chart reads it as this. */
interface FlowNodePayload {
  name: string;
  value: number;
  color: string;
  column: "in" | "pool" | "out";
}

interface NodeProps {
  x: number;
  y: number;
  width: number;
  height: number;
  payload: FlowNodePayload;
}

function FlowNode({ x, y, width, height, payload, currency }: NodeProps & { currency: string }) {
  const labelLeft = payload.column === "out";
  const textX = labelLeft ? x - 8 : x + width + 8;
  return (
    <Layer>
      <Rectangle x={x} y={y} width={width} height={height} fill={payload.color} radius={3} />
      {payload.column !== "pool" && height > 10 && (
        <text
          x={textX}
          y={y + height / 2}
          textAnchor={labelLeft ? "end" : "start"}
          dominantBaseline="middle"
          fontSize={11}
          fill="var(--text-secondary)"
        >
          {payload.name} · {formatMoney(payload.value, currency)}
        </text>
      )}
    </Layer>
  );
}

type TooltipItem = {
  payload?: {
    payload?: { name?: string; source?: { name: string }; target?: { name: string } };
    value?: number;
  };
};

function FlowTooltip({
  active,
  payload,
  currency,
}: {
  active?: boolean;
  payload?: TooltipItem[];
  currency: string;
}) {
  const item = payload?.[0]?.payload;
  if (!active || !item) return null;
  const link = item.payload;
  const label =
    link?.source && link.target ? `${link.source.name} → ${link.target.name}` : link?.name;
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
      {label}: {formatMoney(item.value ?? 0, currency)}
    </div>
  );
}

/** One side of the phone version: a bar split by item, then the items listed. */
function StackedSide({
  title,
  items,
  total,
  currency,
}: {
  title: string;
  items: FlowItem[];
  total: number;
  currency: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs font-medium text-(--text-secondary)">{title}</p>
      <div className="flex h-4 w-full overflow-hidden rounded-full">
        {items.map((item) => (
          <div
            key={item.name}
            style={{ width: `${(item.amount / total) * 100}%`, backgroundColor: item.color }}
          />
        ))}
      </div>
      <ul className="flex flex-col gap-1 text-xs text-(--text-secondary)">
        {items.map((item) => (
          <li key={item.name} className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              {item.name}
            </span>
            <span>
              {formatMoney(item.amount, currency)} · {Math.round((item.amount / total) * 100)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Where the range's money went: income sources into one pool, out to spending categories and
 * savings. A Sankey from the side on wider screens; on phones, top to bottom as two split bars.
 */
export function MoneyFlowChart({
  flow,
  currency,
  incomeColors,
  categoryColors,
}: {
  flow: ReadyFlow;
  currency: string;
  incomeColors: Record<string, string>;
  categoryColors: Record<string, string>;
}) {
  const { into, out } = sides(flow, incomeColors, categoryColors);
  const pool = into.length;
  const nodes = [
    ...into.map((i) => ({ name: i.name, color: i.color, column: "in" })),
    { name: POOL_NAME, color: POOL_COLOR, column: "pool" },
    ...out.map((o) => ({ name: o.name, color: o.color, column: "out" })),
  ];
  const links = [
    ...into.map((i, index) => ({ source: index, target: pool, value: i.amount })),
    ...out.map((o, index) => ({ source: pool, target: pool + 1 + index, value: o.amount })),
  ];
  const height = Math.max(260, Math.max(into.length, out.length) * 34);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-(--text-secondary)">
        {formatMoney(flow.total, currency)} came in over this range
        {flow.saved > 0
          ? `, and ${Math.round((flow.saved / flow.total) * 100)}% of it was saved.`
          : flow.fromSavings > 0
            ? `, ${formatMoney(flow.fromSavings, currency)} of it drawn from savings.`
            : "."}
      </p>
      <div className="hidden md:block">
        <ResponsiveContainer width="100%" height={height}>
          <Sankey
            data={{ nodes, links }}
            nodeWidth={10}
            nodePadding={14}
            margin={{ top: 8, right: 170, bottom: 8, left: 170 }}
            node={(props: SankeyNodeProps) => (
              <FlowNode
                x={props.x}
                y={props.y}
                width={props.width}
                height={props.height}
                payload={props.payload as unknown as FlowNodePayload}
                currency={currency}
              />
            )}
            link={{ stroke: "var(--text-subtle)", strokeOpacity: 0.25 }}
            sort={false}
          >
            <Tooltip content={<FlowTooltip currency={currency} />} isAnimationActive={false} />
          </Sankey>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-col gap-4 md:hidden">
        <StackedSide title="Came in" items={into} total={flow.total} currency={currency} />
        <p className="text-center text-(--text-subtle)" aria-hidden>
          ↓
        </p>
        <StackedSide title="Went out" items={out} total={flow.total} currency={currency} />
      </div>
    </div>
  );
}
