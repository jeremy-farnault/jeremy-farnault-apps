"use client";

import { formatAgo, formatPrice, formatShortDate, storeLabel } from "@/lib/format";
import type { ItemDetail } from "@/lib/queries";
import { type LinkSummary, convert } from "@/lib/summary";
import { cn } from "@jf/ui";
import { ArrowSquareOutIcon } from "@phosphor-icons/react";

type DetailLink = ItemDetail["links"][number];

export function LinkCard({
  link,
  summary,
  lowest,
  rates,
  homeCurrency,
  onRemove,
}: {
  link: DetailLink;
  summary: LinkSummary;
  /** This link is the item's current lowest price. */
  lowest: boolean;
  rates: Record<string, number>;
  homeCurrency: string;
  onRemove: () => void;
}) {
  const check = link.latest;
  const current = summary.current;
  const muted = summary.stale || check?.inStock === false;
  const status = summary.stale
    ? "Check failed"
    : check?.inStock === false
      ? "Out of stock"
      : check
        ? null
        : "No price yet";
  const seenConverted =
    link.lowestSeen &&
    convert(link.lowestSeen.price, link.lowestSeen.currency, homeCurrency, rates);

  return (
    <div
      className={cn(
        "card-raised flex flex-col gap-3 rounded-2xl bg-(--surface-100) p-4 surface-blur",
        lowest && "ring-2 ring-(--primary)"
      )}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-(--text)">
            {storeLabel(link.store, link.url)}
            {link.region ? ` · ${link.region}` : ""}
            {lowest && <span className="ml-2 text-xs font-semibold text-(--primary)">Lowest</span>}
          </p>
          {link.editionName && (
            <p className="truncate text-xs text-(--text-muted)">{link.editionName}</p>
          )}
        </div>
        {current && (
          <div className={cn("shrink-0 text-right", muted && "opacity-50")}>
            <p className="text-lg font-semibold text-(--text)">
              {formatPrice(current.price, current.currency)}
              {check?.salePrice !== null && check && (
                <span className="ml-2 text-xs font-normal text-(--text-muted) line-through">
                  {formatPrice(check.normalPrice, check.currency)}
                </span>
              )}
            </p>
            {current.currency !== homeCurrency && current.converted !== null && (
              <p className="text-xs text-(--text-muted)">
                ≈ {formatPrice(current.converted, homeCurrency, { round: true })}
              </p>
            )}
          </div>
        )}
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs text-(--text-secondary)">
        {check?.discountPercent ? (
          <>
            <dt className="text-(--text-muted)">Sale</dt>
            <dd>
              −{check.discountPercent}%
              {check.saleEndsAt && `, ends ${formatShortDate(check.saleEndsAt)}`}
            </dd>
          </>
        ) : null}
        {link.lowestSeen && (
          <>
            <dt className="text-(--text-muted)">Lowest seen</dt>
            <dd>
              {formatPrice(link.lowestSeen.price, link.lowestSeen.currency)}
              {link.lowestSeen.currency !== homeCurrency && seenConverted !== null && (
                <span className="text-(--text-muted)">
                  {" "}
                  (≈ {formatPrice(seenConverted, homeCurrency, { round: true })})
                </span>
              )}{" "}
              <span className="text-(--text-muted)">since {formatShortDate(link.createdAt)}</span>
            </dd>
          </>
        )}
        <dt className="text-(--text-muted)">Checked</dt>
        <dd>
          {formatAgo(link.lastCheckedAt)}
          {summary.stale && `, last worked ${formatAgo(link.lastSuccessAt)}`}
        </dd>
        {status && (
          <>
            <dt className="text-(--text-muted)">Status</dt>
            <dd className={cn(summary.stale && "text-(--red-500)")}>{status}</dd>
          </>
        )}
      </dl>

      <div className="flex items-center justify-between">
        <a
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 text-sm font-medium text-(--text) hover:underline"
        >
          Open in store <ArrowSquareOutIcon size={14} />
        </a>
        <button
          type="button"
          onClick={onRemove}
          className="text-xs text-(--text-muted) transition-colors hover:text-(--red-500)"
        >
          Remove
        </button>
      </div>
    </div>
  );
}
