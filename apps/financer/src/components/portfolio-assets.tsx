"use client";

import type { Splits } from "@/lib/portfolio-lists";
import { useState } from "react";
import { TagChips, TagModal, type TagTarget } from "./portfolio-tags";

/** A single-value asset as the Portfolio tab lists it. */
export type PortfolioAsset = {
  id: string;
  name: string;
  currency: string;
  /** Its value for the month in its currency; null when none is logged. */
  value: number | null;
  /** That value in the home currency at the month's rates. */
  homeValue: number | null;
  splits: Splits;
};

function formatAmount(value: number): string {
  return value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** The single-value assets, each with its month's value and its tags. */
export function PortfolioAssets({
  assets,
  homeCurrency,
}: {
  assets: PortfolioAsset[];
  homeCurrency: string;
}) {
  const [tagging, setTagging] = useState<TagTarget | null>(null);
  if (assets.length === 0) return null;

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-medium text-(--text)">Assets</h2>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {assets.map((asset) => (
          <li
            key={asset.id}
            className="flex flex-col gap-1.5 rounded-[12px] bg-(--surface-100) surface-blur p-3"
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate text-sm font-medium text-(--text)">{asset.name}</span>
              <span className="shrink-0 text-sm font-semibold text-(--text)">
                {asset.value === null
                  ? `${asset.currency} —`
                  : `${asset.currency} ${formatAmount(asset.value)}`}
              </span>
            </div>
            {asset.homeValue !== null && asset.currency !== homeCurrency && (
              <span className="self-end text-xs text-(--text-muted)">
                ≈ {homeCurrency} {formatAmount(asset.homeValue)}
              </span>
            )}
            <TagChips
              name={asset.name}
              splits={asset.splits}
              onEdit={() =>
                setTagging({
                  owner: { sourceId: asset.id },
                  name: asset.name,
                  splits: asset.splits,
                })
              }
            />
          </li>
        ))}
      </ul>
      <TagModal target={tagging} onClose={() => setTagging(null)} />
    </section>
  );
}
