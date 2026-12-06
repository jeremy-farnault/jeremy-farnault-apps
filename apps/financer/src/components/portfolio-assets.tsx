"use client";

import type { Splits } from "@/lib/portfolio-lists";
import { CaretRightIcon } from "@phosphor-icons/react";
import { FlowField } from "./portfolio-flow";
import { TagChips, useTagModal } from "./portfolio-tags";

/** A single-value asset as the Portfolio tab lists it. */
export type PortfolioAsset = {
  id: string;
  name: string;
  currency: string;
  /** Its value for the month in its currency; null when none is logged. */
  value: number | null;
  /** That value in the home currency at the month's rates. */
  homeValue: number | null;
  /** Counts in the investable picture (and takes a net flow); the others sit in a collapsed group. */
  investable: boolean;
  /** Its net flow for the month in its currency; null when none is recorded. */
  flow: number | null;
  splits: Splits;
};

/** The id of an asset's card, so the checklist can scroll to it. */
export function assetAnchor(sourceId: string): string {
  return `portfolio-asset-${sourceId}`;
}

function formatAmount(value: number): string {
  return value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * The single-value assets, each with its month's value and its tags: investable ones first,
 * then the others in a collapsed "Not investable" group, still open to tagging.
 */
export function PortfolioAssets({
  assets,
  month,
  homeCurrency,
}: {
  assets: PortfolioAsset[];
  month: string;
  homeCurrency: string;
}) {
  if (assets.length === 0) return null;
  const investable = assets.filter((a) => a.investable);
  const others = assets.filter((a) => !a.investable);

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-medium text-(--text)">Assets</h2>
      {investable.length > 0 && (
        <AssetGrid assets={investable} month={month} homeCurrency={homeCurrency} />
      )}
      {others.length > 0 && (
        <details className="group flex flex-col gap-2">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm text-(--text-secondary) hover:text-(--text)">
            <CaretRightIcon
              size={14}
              className="shrink-0 transition-transform group-open:rotate-90"
            />
            Not investable ({others.length})
          </summary>
          <div className="pt-2">
            <AssetGrid assets={others} month={month} homeCurrency={homeCurrency} />
          </div>
        </details>
      )}
    </section>
  );
}

function AssetGrid({
  assets,
  month,
  homeCurrency,
}: {
  assets: PortfolioAsset[];
  month: string;
  homeCurrency: string;
}) {
  const openTags = useTagModal();
  return (
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {assets.map((asset) => (
        <li
          key={asset.id}
          id={assetAnchor(asset.id)}
          className="flex flex-col gap-1.5 rounded-[12px] bg-(--surface-100) surface-blur p-3 scroll-mt-4"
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
          {asset.investable && (
            <FlowField
              // Reset the input when the month or the recorded flow changes.
              key={`${asset.id}:${month}:${asset.flow}`}
              sourceId={asset.id}
              name={asset.name}
              currency={asset.currency}
              month={month}
              flow={asset.flow}
            />
          )}
          <TagChips
            name={asset.name}
            splits={asset.splits}
            onEdit={() =>
              openTags({
                owner: { sourceId: asset.id },
                name: asset.name,
                splits: asset.splits,
              })
            }
          />
        </li>
      ))}
    </ul>
  );
}
