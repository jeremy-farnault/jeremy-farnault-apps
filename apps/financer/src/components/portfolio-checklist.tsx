"use client";

import { type ChecklistItem, checklistHeading } from "@jf/financer-portfolio";
import { NO_SPLITS, type Splits, splitSum } from "@jf/financer-portfolio";
import { formatMonth } from "@jf/ui/dates";
import { CaretRightIcon, CheckCircleIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { accountAnchor } from "./portfolio-accounts";
import { assetAnchor } from "./portfolio-assets";
import { useTagModal } from "./portfolio-tags";

const DIMENSION_NAMES = { assetClass: "asset class", region: "region" } as const;

/** What an item says is missing. */
function itemText(item: ChecklistItem, month: string, splits: Splits): string {
  const dimension = item.dimension ? DIMENSION_NAMES[item.dimension] : "";
  switch (item.kind) {
    case "accountWithoutValues":
      return `No holding values for ${formatMonth(month)}`;
    case "sourceWithoutValue":
      return `No value for ${formatMonth(month)}`;
    case "flowMissing":
      return `No net flow for ${formatMonth(month)}`;
    case "untagged":
      return `No ${dimension}`;
    case "splitNotComplete": {
      const sum = item.dimension ? splitSum(splits[item.dimension]) : 0;
      return `${dimension[0]?.toUpperCase()}${dimension.slice(1)} split adds up to ${Number(sum.toFixed(3))}%`;
    }
    case "regionUnsplit":
      return "Region left global (unsplit)";
  }
}

/**
 * The "this month" checklist at the top of the Portfolio tab: what's missing for the month,
 * each item taking the user to its fix: the account's card, the Assets tab, or the tag modal.
 */
/** The checklist's element id, so other sections can scroll to it. */
export const CHECKLIST_ANCHOR = "portfolio-checklist";

export function PortfolioChecklist({
  items,
  month,
  splitsById,
  labelsById,
  title,
}: {
  items: ChecklistItem[];
  /** Replaces the "This month: …" heading (the Month Wizard's tags step). */
  title?: string;
  month: string;
  /** Each holding's and single-value asset's splits, by id, for the tag modal. */
  splitsById: Record<string, Splits>;
  /** Each holding's and single-value asset's free labels, by id. */
  labelsById: Record<string, string[]>;
}) {
  const openTags = useTagModal();

  if (items.length === 0) {
    return (
      <p
        id={CHECKLIST_ANCHOR}
        className="flex items-center gap-2 rounded-[12px] bg-(--surface-100) surface-blur p-3 text-sm text-(--text-secondary)"
      >
        <CheckCircleIcon size={18} className="shrink-0 text-(--green-400)" />
        Everything's in for {formatMonth(month)}.
      </p>
    );
  }

  const rowClass =
    "flex w-full items-center gap-2 rounded-[8px] px-2 py-1.5 text-left text-sm hover:bg-(--surface-200)";

  function content(item: ChecklistItem, splits: Splits) {
    return (
      <>
        <span className="min-w-0 flex-1">
          <span className="font-medium text-(--text)">{item.about.name}</span>
          <span className="text-(--text-secondary)"> · {itemText(item, month, splits)}</span>
        </span>
        <CaretRightIcon size={14} className="shrink-0 text-(--text-muted)" />
      </>
    );
  }

  return (
    <section
      id={CHECKLIST_ANCHOR}
      className="flex flex-col gap-2 rounded-[12px] bg-(--surface-100) surface-blur p-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-sm font-medium text-(--text)">
          {title ?? `This month: ${checklistHeading(items)}`}
        </h2>
        {/* Inside the wizard (a title given) the link would point at the page itself. */}
        {!title && (
          <Link
            href={`/month/${month}`}
            className="text-xs text-(--text-secondary) hover:text-(--text)"
          >
            Close {formatMonth(month)} step by step
          </Link>
        )}
      </div>
      <ul className="flex flex-col">
        {items.map((item) => {
          const key = `${item.kind}:${item.about.id}:${item.dimension ?? ""}`;
          const splits = splitsById[item.about.id] ?? NO_SPLITS;
          if (item.kind === "sourceWithoutValue") {
            return (
              <li key={key}>
                <Link
                  href={{ query: { view: "month", sub: "assets", month } }}
                  className={rowClass}
                >
                  {content(item, splits)}
                </Link>
              </li>
            );
          }
          // A missing value or flow is fixed on the source's card: an account's, or an asset's.
          // The first anchor on the page wins, looked up on click (never while rendering).
          const scrollTo =
            (...anchors: string[]) =>
            () =>
              anchors
                .map((anchor) => document.getElementById(anchor))
                .find((el) => el !== null)
                ?.scrollIntoView({ behavior: "smooth", block: "start" });
          const onClick =
            item.kind === "accountWithoutValues"
              ? scrollTo(accountAnchor(item.about.id))
              : item.kind === "flowMissing"
                ? scrollTo(accountAnchor(item.about.id), assetAnchor(item.about.id))
                : () =>
                    openTags({
                      owner:
                        item.about.type === "holding"
                          ? { holdingId: item.about.id }
                          : { sourceId: item.about.id },
                      name: item.about.name,
                      splits,
                      labels: labelsById[item.about.id] ?? [],
                    });
          return (
            <li key={key}>
              <button type="button" onClick={onClick} className={rowClass}>
                {content(item, splits)}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
