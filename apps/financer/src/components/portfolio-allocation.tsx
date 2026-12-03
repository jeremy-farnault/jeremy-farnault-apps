"use client";

import { ASSET_CLASS_COLORS, FALLBACK_COLOR } from "@/lib/constants";
import {
  type AllocationBucket,
  PORTFOLIO_PICTURES,
  type Portfolio,
  type PortfolioPictureName,
} from "@/lib/portfolio";
import type { AssetClass } from "@/lib/portfolio-lists";
import { cn } from "@jf/ui";
import { useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { assetClassLabel } from "./portfolio-tags";

function formatAmount(value: number): string {
  return value.toLocaleString("en-US", { maximumFractionDigits: 0 });
}

function formatShare(share: number): string {
  return `${(share * 100).toFixed(1)}%`;
}

const PICTURE_LABELS: Record<PortfolioPictureName, string> = {
  total: "Total",
  investable: "Investable",
};

/**
 * The month's allocation, for the total picture (everything owned) or the investable one
 * (what can be steered), switched with a toggle. Total by default.
 */
export function PortfolioAllocation({
  portfolio,
  homeCurrency,
}: {
  portfolio: Portfolio;
  homeCurrency: string;
}) {
  const [picture, setPicture] = useState<PortfolioPictureName>("total");
  const shown = portfolio[picture];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-1 self-start rounded-[12px] bg-(--surface-150) p-1">
        {PORTFOLIO_PICTURES.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPicture(p)}
            aria-pressed={picture === p}
            className={cn(
              "h-9 rounded-[10px] px-4 text-sm font-medium transition-colors",
              picture === p
                ? "bg-(--primary) text-(--text-on-strong-hue)"
                : "text-(--text-secondary) hover:bg-(--surface-200)"
            )}
          >
            {PICTURE_LABELS[p]}
          </button>
        ))}
      </div>
      {shown.amount === 0 ? (
        <p className="text-sm text-(--text-muted)">
          {picture === "total"
            ? "Nothing to allocate this month yet: enter holding values or log assets."
            : "Nothing investable this month: every valued source is marked not investable."}
        </p>
      ) : (
        <AssetClassChart buckets={shown.assetClass} homeCurrency={homeCurrency} />
      )}
    </div>
  );
}

/** Allocation by asset class: a donut, then each bucket's amount and share. */
function AssetClassChart({
  buckets,
  homeCurrency,
}: {
  buckets: AllocationBucket[];
  homeCurrency: string;
}) {
  const colorOf = (bucket: string) => ASSET_CLASS_COLORS[bucket as AssetClass] ?? FALLBACK_COLOR;
  const tooltipStyle = {
    fontSize: 11,
    borderRadius: 12,
    backgroundColor: "var(--text-secondary)",
    border: "none",
  };
  const tooltipTextStyle = { color: "var(--text-inverse)" };

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-medium text-(--text)">By asset class</h2>
      <div className="flex flex-col items-center gap-4 sm:flex-row">
        <div className="h-[200px] w-full sm:w-1/2">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={buckets}
                dataKey="amount"
                nameKey="bucket"
                cx="50%"
                cy="50%"
                innerRadius={55}
                outerRadius={90}
                strokeWidth={0}
              >
                {buckets.map((b) => (
                  <Cell key={b.bucket} fill={colorOf(b.bucket)} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value: number, name: string) => [
                  `${homeCurrency} ${formatAmount(value)}`,
                  assetClassLabel(name),
                ]}
                contentStyle={tooltipStyle}
                labelStyle={tooltipTextStyle}
                itemStyle={tooltipTextStyle}
                isAnimationActive={false}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <ul className="flex w-full flex-col gap-1.5 sm:w-1/2">
          {buckets.map((b) => (
            <li key={b.bucket} className="flex items-center gap-2 text-sm">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: colorOf(b.bucket) }}
              />
              <span className="min-w-0 flex-1 truncate text-(--text)">
                {assetClassLabel(b.bucket)}
              </span>
              <span className="shrink-0 text-(--text-secondary)">
                {homeCurrency} {formatAmount(b.amount)}
              </span>
              <span className="w-14 shrink-0 text-right font-medium text-(--text)">
                {formatShare(b.share)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
