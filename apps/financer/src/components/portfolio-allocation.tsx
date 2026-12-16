"use client";

import { setHomeBiasThreshold } from "@/lib/actions";
import {
  ASSET_CLASS_COLORS,
  CURRENCY_COLORS,
  FALLBACK_COLOR,
  REGION_COLORS,
} from "@/lib/constants";
import { unwrap } from "@jf/auth/action";
import {
  type AllocationBucket,
  type HomeBias,
  PORTFOLIO_PICTURES,
  type Portfolio,
  type PortfolioPictureName,
} from "@jf/financer-portfolio";
import { Button, TextInput, chartTooltipStyles, cn } from "@jf/ui";
import { formatAmount, formatShare } from "@jf/ui/numbers";
import { WarningIcon } from "@phosphor-icons/react";
import { useId, useState, useTransition } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { toast } from "sonner";
import { assetClassLabel, regionLabel } from "./portfolio-tags";
import { PortfolioTarget } from "./portfolio-target";

function toPercentText(fraction: number): string {
  return String(Number((fraction * 100).toFixed(2)));
}

const PICTURE_LABELS: Record<PortfolioPictureName, string> = {
  total: "Total",
  investable: "Investable",
};

/** How each dimension's buckets are named and coloured. */
type Dimension = {
  title: string;
  key: "assetClass" | "region" | "currency";
  label: (bucket: string) => string;
  color: (bucket: string) => string;
};

const DIMENSIONS: Dimension[] = [
  {
    title: "By asset class",
    key: "assetClass",
    label: assetClassLabel,
    color: (b) => ASSET_CLASS_COLORS[b as keyof typeof ASSET_CLASS_COLORS] ?? FALLBACK_COLOR,
  },
  {
    title: "By region",
    key: "region",
    label: regionLabel,
    color: (b) => REGION_COLORS[b as keyof typeof REGION_COLORS] ?? FALLBACK_COLOR,
  },
  {
    title: "By currency",
    key: "currency",
    label: (b) => b,
    color: (b) => CURRENCY_COLORS[b as keyof typeof CURRENCY_COLORS] ?? FALLBACK_COLOR,
  },
];

/**
 * The month's allocation by asset class, region and currency, for the total picture
 * (everything owned) or the investable one (what can be steered), switched with a toggle,
 * Total by default. Then home bias, always from the investable picture, and the target, shown
 * on the investable picture only.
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
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {DIMENSIONS.map((d) => (
            <AllocationChart
              key={d.key}
              dimension={d}
              buckets={shown[d.key]}
              homeCurrency={homeCurrency}
            />
          ))}
        </div>
      )}
      {shown.labels.length > 0 && (
        <LabelTotals
          labels={shown.labels}
          unlabelled={shown.unlabelled}
          homeCurrency={homeCurrency}
        />
      )}
      <HomeBiasLine homeBias={portfolio.homeBias} />
      {picture === "investable" ? (
        <PortfolioTarget comparison={portfolio.target} homeCurrency={homeCurrency} />
      ) : (
        <p className="text-sm text-(--text-muted)">
          Targets apply to your investable wealth.{" "}
          <button
            type="button"
            onClick={() => setPicture("investable")}
            className="font-medium text-(--text-secondary) underline-offset-4 hover:underline"
          >
            See the Investable view
          </button>
        </p>
      )}
    </div>
  );
}

/** One dimension's allocation: a donut, then each bucket's amount and share. */
function AllocationChart({
  dimension,
  buckets,
  homeCurrency,
}: {
  dimension: Dimension;
  buckets: AllocationBucket[];
  homeCurrency: string;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-medium text-(--text)">{dimension.title}</h2>
      <div className="h-[180px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={buckets}
              dataKey="amount"
              nameKey="bucket"
              cx="50%"
              cy="50%"
              innerRadius={50}
              outerRadius={82}
              strokeWidth={0}
            >
              {buckets.map((b) => (
                <Cell key={b.bucket} fill={dimension.color(b.bucket)} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value, name) => [
                `${homeCurrency} ${formatAmount(Number(value), 0)}`,
                dimension.label(String(name)),
              ]}
              {...chartTooltipStyles}
              isAnimationActive={false}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="flex w-full flex-col gap-1.5">
        {buckets.map((b) => (
          <li key={b.bucket} className="flex items-center gap-2 text-sm">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: dimension.color(b.bucket) }}
            />
            <span className="min-w-0 flex-1 truncate text-(--text)">
              {dimension.label(b.bucket)}
            </span>
            <span className="shrink-0 text-(--text-secondary)">
              {homeCurrency} {formatAmount(b.amount, 0)}
            </span>
            <span className="w-14 shrink-0 text-right font-medium text-(--text)">
              {formatShare(b.share)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Each free label's total and share of the picture, largest first, then what carries no
 * label. Labels overlap, so the shares can add up past 100%.
 */
function LabelTotals({
  labels,
  unlabelled,
  homeCurrency,
}: {
  labels: AllocationBucket[];
  unlabelled: number;
  homeCurrency: string;
}) {
  const largest = Math.max(...labels.map((l) => l.share), 0);
  const rows = [
    ...labels.map((l) => ({ key: l.bucket, name: l.bucket, amount: l.amount, share: l.share })),
    ...(unlabelled > 0 ? [{ key: "", name: "Unlabelled", amount: unlabelled, share: 0 }] : []),
  ];
  return (
    <section className="flex flex-col gap-2 rounded-[12px] bg-(--surface-100) surface-blur p-3">
      <h2 className="text-sm font-medium text-(--text)">By label</h2>
      <ul className="flex flex-col gap-2">
        {rows.map((row) => (
          <li key={row.key} className="flex flex-col gap-1 text-sm">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "min-w-0 flex-1 truncate",
                  row.key ? "text-(--text)" : "text-(--text-muted)"
                )}
              >
                {row.name}
              </span>
              <span className="shrink-0 text-(--text-secondary)">
                {homeCurrency} {formatAmount(row.amount, 0)}
              </span>
              {row.key && (
                <span className="w-14 shrink-0 text-right font-medium text-(--text)">
                  {formatShare(row.share)}
                </span>
              )}
            </div>
            {row.key && (
              <div className="h-1.5 rounded-full bg-(--surface-200)">
                <div
                  className="h-1.5 rounded-full bg-(--primary)"
                  style={{ width: `${largest === 0 ? 0 : (row.share / largest) * 100}%` }}
                />
              </div>
            )}
          </li>
        ))}
      </ul>
      <p className="text-xs text-(--text-muted)">
        Shares of the picture. Something with several labels counts in each, so they can add up past
        100%.
      </p>
    </section>
  );
}

/**
 * The Nordic share of investable equity against the threshold, with a warning when it's over,
 * and the threshold editable beside it.
 */
function HomeBiasLine({ homeBias }: { homeBias: HomeBias }) {
  const saved = toPercentText(homeBias.threshold);
  const [threshold, setThreshold] = useState(saved);
  const [isPending, startTransition] = useTransition();
  const inputId = useId();
  const changed = threshold.trim() !== saved;

  function save() {
    const fraction = Number(threshold.replace(",", ".")) / 100;
    startTransition(async () => {
      try {
        await unwrap(setHomeBiasThreshold(fraction));
        toast.success("Threshold saved");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  return (
    <section className="flex flex-col gap-2 rounded-[12px] bg-(--surface-100) surface-blur p-3">
      <h2 className="text-sm font-medium text-(--text)">Home bias</h2>
      {homeBias.share === null ? (
        <p className="text-sm text-(--text-muted)">
          No investable equity this month, so no home bias to measure.
        </p>
      ) : (
        <p
          className={cn(
            "flex items-center gap-1.5 text-sm",
            homeBias.over ? "text-(--error)" : "text-(--text-secondary)"
          )}
        >
          {homeBias.over && <WarningIcon size={16} className="shrink-0" />}
          <span>
            <span className="font-semibold">{formatShare(homeBias.share)}</span> of your investable
            equity is in the Nordics
            {homeBias.over
              ? `, above your ${formatShare(homeBias.threshold)} threshold.`
              : `, within your ${formatShare(homeBias.threshold)} threshold.`}
          </span>
        </p>
      )}
      <div className="flex flex-wrap items-end gap-3 text-sm text-(--text-secondary)">
        <div className="flex flex-col gap-1">
          <label htmlFor={inputId}>Warn above (%)</label>
          <TextInput id={inputId} value={threshold} onChange={setThreshold} className="w-24" />
        </div>
        {changed && (
          <Button type="button" size="sm" onClick={save} disabled={isPending}>
            Save
          </Button>
        )}
      </div>
    </section>
  );
}
